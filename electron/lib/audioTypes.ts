export type AudioQualityStatus =
  | "AVAILABLE"
  | "UNAVAILABLE"
  | "INSUFFICIENT_AUDIO"
  | "SILENT_AUDIO"
  | "UNSUPPORTED_FORMAT"
  | "DECODE_FAILED"
  | "LOW_CONFIDENCE";
export interface Profile {
  version: string;
  hash: string;
  status: AudioQualityStatus;
  durationMs: number;
  sampleRateHz: number;
  sourceChannels: number;
  samples: number;
  peak: number;
  meanAbs: number;
  rms: number;
  rmsDbFS: number | null;
  peakDbFS: number | null;
  crestDb: number | null;
  clippingPct: number;
  silencePct: number;
  zeroCrossingRatio: number;
  dominantHz: number | null;
  centroidHz: number | null;
  bandwidthHz: number | null;
  rolloffHz: number | null;
  bandPowerPct: number[];
  pitchHz: number | null;
  meanPitchHz: number | null;
  pitchDeviationHz: number | null;
  voicedPct: number;
  pitchStatus: AudioQualityStatus;
  pauseCount: number;
  meanPauseMs: number;
  longestPauseMs: number;
  activeMs: number;
  wordCount: number | null;
  estimatedWpm: number | null;
  activeWpm: number | null;
}
export interface AudioRow {
  assetId: string;
  profile: Profile;
}
export interface ClipEvent {
  id: string;
  studentId: string;
  sessionId: string;
  trialId: string;
  activityId: string;
  assetId: string;
  requested: number;
  started: number | null;
  ended: number;
  volume: number;
  rate: number;
  source:
    | "INITIAL_INSTRUCTION"
    | "MANUAL_REPLAY"
    | "AUTOMATIC_REPLAY"
    | "CORRECT_FEEDBACK"
    | "RETRY_FEEDBACK";
  status: "completed" | "interrupted" | "failed";
}
