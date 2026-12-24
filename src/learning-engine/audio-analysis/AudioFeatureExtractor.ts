import type { DecodedAudio } from "./AudioDecoder";
import type { Profile } from "./AudioFeatureTypes";
import { AUDIO_ANALYSIS_VERSION, FFT_SIZE } from "./AudioAnalysisConfig";

const N = FFT_SIZE;
const windowWeights = Float64Array.from(
  { length: N },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)),
);
// Hann window, 50% overlap, accumulated power over the entire recording.
function spectrum(x: Float32Array, rate: number) {
  const power = new Float64Array(N / 2 + 1),
    re = new Float64Array(N),
    im = new Float64Array(N);
  for (let start = 0; start < x.length; start += N / 2) {
    im.fill(0);
    for (let i = 0, j = 0; i < N; i++) {
      re[j] = (x[start + i] ?? 0) * windowWeights[i];
      let bit = N >> 1;
      while (j & bit) {
        j ^= bit;
        bit >>= 1;
      }
      j ^= bit;
    }
    for (let size = 2; size <= N; size *= 2) {
      const half = size / 2;
      for (let k = 0; k < half; k++) {
        const a = (-2 * Math.PI * k) / size,
          c = Math.cos(a),
          s = Math.sin(a);
        for (let i = k; i < N; i += size) {
          const j = i + half,
            r = c * re[j] - s * im[j],
            q = s * re[j] + c * im[j];
          re[j] = re[i] - r;
          im[j] = im[i] - q;
          re[i] += r;
          im[i] += q;
        }
      }
    }
    for (let i = 1; i < power.length; i++) power[i] += re[i] ** 2 + im[i] ** 2;
  }
  const total = power.reduce((a, b) => a + b, 0);
  let peak = 1,
    first = 0,
    second = 0,
    sum = 0,
    roll = 0;
  const bands = [125, 250, 500, 1000, 2000, 4000, 8000, Infinity],
    bandPowerPct = bands.map(() => 0);
  for (let i = 1; i < power.length; i++) {
    const f = (i * rate) / N,
      w = total ? power[i] / total : 0;
    if (power[i] > power[peak]) peak = i;
    first += w * f;
    second += w * f * f;
    sum += w;
    if (!roll && sum >= 0.85) roll = f;
    bandPowerPct[bands.findIndex((edge) => f < edge)] += 100 * w;
  }
  return {
    dominantHz: total ? (peak * rate) / N : null,
    centroidHz: total ? first : null,
    bandwidthHz: total ? Math.sqrt(Math.max(0, second - first ** 2)) : null,
    rolloffHz: roll || null,
    bandPowerPct,
  };
}
// Normalized autocorrelation over 40 ms, retaining the first strong local maximum.
function pitch(x: Float32Array, start: number, rate: number) {
  const n = Math.round(0.04 * rate),
    last = Math.floor(rate / 70);
  if (start + n > x.length) return;
  let prev = 0,
    prior = 0;
  for (
    let lag = Math.max(1, Math.floor(rate / 400) - 1);
    lag <= last + 1;
    lag++
  ) {
    let ab = 0,
      aa = 0,
      bb = 0;
    for (let j = start; j < start + n - lag; j += 2) {
      const a = x[j],
        b = x[j + lag];
      ab += a * b;
      aa += a * a;
      bb += b * b;
    }
    const r = ab / Math.sqrt(aa * bb || 1);
    if (prev > 0.68 && prev >= prior && prev > r && lag > 1)
      return rate / (lag - 1);
    prior = prev;
    prev = r;
  }
}
export function extractFeatures(
  d: DecodedAudio,
  transcript?: string | null,
): Profile {
  const { pcmSamples: x, sampleRate: rate } = d,
    n = x.length;
  if (
    !n ||
    !Number.isInteger(rate) ||
    rate < 1000 ||
    rate > 384000 ||
    !x.every(Number.isFinite)
  )
    throw Error("Invalid PCM");
  let peak = 0,
    sq = 0,
    abs = 0,
    clips = 0,
    cross = 0,
    quiet = 0,
    gap = 0,
    active = 0;
  const pauses: number[] = [],
    pitches: number[] = [],
    step = Math.round(rate * 0.02);
  for (let i = 0; i < n; i += step) {
    let energy = 0;
    const end = Math.min(n, i + step);
    for (let j = i; j < end; j++) {
      const a = Math.abs(x[j]);
      energy += a * a;
      abs += a;
      peak = Math.max(peak, a);
      if (a >= 0.99) clips++;
      if (j && x[j] >= 0 !== x[j - 1] >= 0) cross++;
    }
    sq += energy;
    if (energy / (end - i) < 0.0001) {
      quiet += end - i;
      gap += end - i;
      continue;
    }
    if (active && gap >= rate * 0.15) pauses.push((gap * 1000) / rate);
    gap = 0;
    active++;
    const hz = pitch(x, i, rate);
    if (hz) pitches.push(hz);
  }
  pitches.sort((a, b) => a - b);
  const rms = Math.sqrt(sq / n),
    durationMs = (n * 1000) / rate,
    activeMs = ((n - quiet) * 1000) / rate;
  const reliable = pitches.length >= 5 && pitches.length >= active * 0.15;
  const avg = pitches.reduce((a, b) => a + b, 0) / (pitches.length || 1);
  const words = transcript?.trim()
    ? transcript.trim().split(/\s+/).length
    : null;
  const status = !active
    ? "SILENT_AUDIO"
    : activeMs < 200
      ? "INSUFFICIENT_AUDIO"
      : "AVAILABLE";
  return {
    version: AUDIO_ANALYSIS_VERSION,
    hash: d.contentHash,
    status,
    durationMs,
    sampleRateHz: rate,
    sourceChannels: d.channelCount,
    samples: n,
    peak,
    meanAbs: abs / n,
    rms,
    rmsDbFS: rms ? 20 * Math.log10(rms) : null,
    peakDbFS: peak ? 20 * Math.log10(peak) : null,
    crestDb: rms ? 20 * Math.log10(peak / rms) : null,
    clippingPct: (100 * clips) / n,
    silencePct: (100 * quiet) / n,
    zeroCrossingRatio: cross / Math.max(1, n - 1),
    ...spectrum(x, rate),
    pitchHz: reliable ? pitches[Math.floor(pitches.length / 2)] : null,
    meanPitchHz: reliable ? avg : null,
    pitchDeviationHz: reliable
      ? Math.sqrt(
          pitches.reduce((a, b) => a + (b - avg) ** 2, 0) / pitches.length,
        )
      : null,
    voicedPct: (100 * pitches.length) / Math.ceil(n / step),
    pitchStatus: reliable ? "AVAILABLE" : "LOW_CONFIDENCE",
    pauseCount: pauses.length,
    meanPauseMs: pauses.reduce((a, b) => a + b, 0) / (pauses.length || 1),
    longestPauseMs: Math.max(0, ...pauses),
    activeMs,
    wordCount: words,
    estimatedWpm:
      words && status === "AVAILABLE" ? (60000 * words) / durationMs : null,
    activeWpm:
      words && status === "AVAILABLE" ? (60000 * words) / activeMs : null,
  };
}
