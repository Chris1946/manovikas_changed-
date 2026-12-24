import { registry, type Asset } from "./AudioAssetRegistry";
import { digest, decodeMp3InBrowser } from "./AudioDecoder";
import {
  AUDIO_ANALYSIS_VERSION,
  FEATURE_EXTRACTION_TIMEOUT_MS,
} from "./AudioAnalysisConfig";
import type { Reply, Request } from "./audioAnalysisWorker";
import type { Profile } from "./AudioFeatureTypes";
import * as cache from "./AudioFeatureCache";

function run(worker: Worker, request: Request, signal: AbortSignal) {
  return new Promise<Profile>((resolve, reject) => {
    const cancel = () => finish(new Error("Cancelled"));
    const timeout = setTimeout(
      () => finish(new Error("Analysis timeout")),
      FEATURE_EXTRACTION_TIMEOUT_MS,
    );
    function finish(result: Profile | Error) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", cancel);
      worker.onmessage = null;
      worker.onerror = null;
      if (result instanceof Error) reject(result);
      else resolve(result);
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onerror = (e) => finish(new Error(e.message));
    worker.onmessage = ({ data }: MessageEvent<Reply>) =>
      finish(data.ok ? data.profile : new Error(data.error));
    worker.postMessage(request, [request.audio.pcmSamples.buffer]);
  });
}
export type Results = Record<string, Profile>;
export async function analyse(
  signal: AbortSignal,
  progress: (
    profiles: Results,
    errors: Record<string, string>,
    count: number,
  ) => void,
  only?: string[],
) {
  const api = window.manovikas.adaptive;
  const previous = await api.listAudioProfiles();
  const profiles: Results = Object.fromEntries(
    previous
      .filter((r) => r.profile.version === AUDIO_ANALYSIS_VERSION)
      .map((r) => [r.assetId, r.profile]),
  );
  const errors: Record<string, string> = {};
  let worker: Worker | undefined,
    count = 0;
  const pending: { assetId: string; profile: Profile }[] = [];
  async function flush() {
    if (pending.length) {
      await api.saveAudioProfiles(pending.slice());
      pending.length = 0;
    }
  }
  async function read(asset: Asset) {
    const res = await fetch(asset.url, { signal, cache: "no-store" });
    if (!res.ok) throw Error("Missing audio");
    const bytes = await res.arrayBuffer();
    const hash = await digest(bytes);
    const key = hash + "|" + asset.transcript;
    if (
      profiles[asset.id]?.hash === hash &&
      profiles[asset.id].wordCount ===
        (asset.transcript.trim().split(/\s+/).length || null)
    )
      return;
    const hit = cache.get(key, AUDIO_ANALYSIS_VERSION);
    if (hit) return hit;
    const result = await decodeMp3InBrowser(bytes, hash);
    if (!result.success) throw Error(result.error);
    signal.throwIfAborted();
    worker ??= new Worker(
      new URL("./audioAnalysisWorker.ts", import.meta.url),
      { type: "module" },
    );
    const profile = await run(
      worker,
      { audio: result.audio, transcript: asset.transcript },
      signal,
    );
    cache.set(key, AUDIO_ANALYSIS_VERSION, profile);
    return profile;
  }
  try {
    for (const asset of registry) {
      if (signal.aborted) break;
      if (only && !only.includes(asset.id)) continue;
      try {
        const profile = await read(asset);
        if (profile) {
          profiles[asset.id] = profile;
          pending.push({ assetId: asset.id, profile });
        }
      } catch (e) {
        if (signal.aborted) break;
        worker?.terminate();
        worker = undefined;
        delete profiles[asset.id];
        errors[asset.id] = String(e);
      }
      if (pending.length >= 12) await flush();
      progress({ ...profiles }, { ...errors }, ++count);
    }
    await flush();
  } finally {
    worker?.terminate();
  }
}
