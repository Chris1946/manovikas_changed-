import { extractFeatures } from "./AudioFeatureExtractor";
import type { DecodedAudio } from "./AudioDecoder";
import type { Profile } from "./AudioFeatureTypes";
export type Request = { audio: DecodedAudio; transcript: string };
export type Reply =
  { ok: true; profile: Profile } | { ok: false; error: string };
self.onmessage = ({ data }: MessageEvent<Request>) => {
  let reply: Reply;
  try {
    reply = { ok: true, profile: extractFeatures(data.audio, data.transcript) };
  } catch (e) {
    reply = { ok: false, error: String(e) };
  }
  self.postMessage(reply);
};
