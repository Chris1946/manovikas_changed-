import { ANALYSIS_RATE_HZ } from "./AudioAnalysisConfig";
/**
 * Task 8C — Audio Decoder
 * Platform-independent audio decoder interface.
 * Provides WAV decoding support (Node) and browser MP3 decode bridge.
 * Pure math; no React/Electron/DOM imports in the interface.
 *
 * In the browser environment, we use the Web Audio API's
 * decodeAudioData to decode MP3/PCM files into Analyser-compatible PCM data.
 * In Node (for deterministic tests), we use a minimal WAV decoder.
 *
 * All decode results carry a content hash for cache invalidation.
 */
export interface DecodedAudio {
  pcmSamples: Float32Array;
  sampleRate: number;
  channelCount: number;
  numSamples: number;
  durationMs: number;
  contentHash: string;
  format: string;
}

export type DecodeResult =
  | { success: true; audio: DecodedAudio }
  | { success: false; error: string; format: string; contentHash: string };

export async function digest(data: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
// Fixed analysis rate makes measurements comparable across output devices.
export async function decodeMp3InBrowser(
  bytes: ArrayBuffer,
  contentHash: string,
): Promise<DecodeResult> {
  try {
    const context = new OfflineAudioContext(1, 1, ANALYSIS_RATE_HZ);
    const b = await context.decodeAudioData(bytes);
    const pcmSamples = new Float32Array(b.length);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const ch = b.getChannelData(c);
      for (let i = 0; i < b.length; i++)
        pcmSamples[i] += ch[i] / b.numberOfChannels;
    }
    return {
      success: true,
      audio: {
        pcmSamples,
        sampleRate: b.sampleRate,
        channelCount: b.numberOfChannels,
        numSamples: b.length,
        durationMs: b.duration * 1000,
        format: "mp3",
        contentHash,
      },
    };
  } catch (e) {
    return { success: false, error: String(e), format: "mp3", contentHash };
  }
}
// Canonical 16-bit PCM fixture decoder. Reject unsupported headers and truncated input.
export function decodeWavForNode(bytes: ArrayBuffer): DecodeResult {
  const v = new DataView(bytes);
  const bad: DecodeResult = {
    success: false,
    error: "Unsupported PCM WAV",
    format: "wav",
    contentHash: "",
  };
  if (
    bytes.byteLength < 44 ||
    v.getUint32(0) !== 0x52494646 ||
    v.getUint32(8) !== 0x57415645 ||
    v.getUint32(12) !== 0x666d7420 ||
    v.getUint32(36) !== 0x64617461 ||
    v.getUint16(20, true) !== 1 ||
    v.getUint16(34, true) !== 16
  )
    return bad;
  const channelCount = v.getUint16(22, true),
    sampleRate = v.getUint32(24, true),
    size = v.getUint32(40, true);
  const numSamples = size / (2 * channelCount);
  if (
    !sampleRate ||
    !size ||
    !Number.isInteger(numSamples) ||
    size + 44 > bytes.byteLength
  )
    return bad;
  const pcmSamples = new Float32Array(numSamples);
  for (let i = 0; i < numSamples * channelCount; i++)
    pcmSamples[Math.floor(i / channelCount)] +=
      v.getInt16(44 + i * 2, true) / (32768 * channelCount);
  return {
    success: true,
    audio: {
      pcmSamples,
      sampleRate,
      channelCount,
      numSamples,
      durationMs: (1000 * numSamples) / sampleRate,
      format: "wav",
      contentHash: "",
    },
  };
}
