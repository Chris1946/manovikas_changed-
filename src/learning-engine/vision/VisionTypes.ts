// Task 8B — offline camera-based movement observation engine (types).
//
// The vision engine is intentionally framework-agnostic: Node unit tests use
// synthetic landmarks and mocked camera streams, while the browser/Electron
// adapter (CameraManager, FaceLandmarkerService, VisionPermissionManager)
// injects the DOM boundaries it needs.

/** Lifecycle states of the camera subsystem. */
export type CameraState =
  | 'DISABLED'
  | 'REQUESTING_PERMISSION'
  | 'INITIALIZING'
  | 'ACTIVE'
  | 'PAUSED'
  | 'UNAVAILABLE'
  | 'PERMISSION_DENIED'
  | 'ERROR';

/** Outcome of an aggregated observation. */
export type ObservationStatus = 'VALID' | 'UNKNOWN' | 'UNAVAILABLE';

/** Stimulus kinds that observations can be associated with. */
export type StimulusType =
  | 'INSTRUCTION_TEXT'
  | 'NARRATION'
  | 'PROMPT'
  | 'OPTION_SET'
  | 'COLOUR'
  | 'SOUND'
  | 'IMAGE'
  | 'DEMONSTRATION'
  | 'INSTRUCTION_REPLAYED'
  | 'AUTO_REPLAY'
  | 'ACTIVITY_STARTED'
  | 'ACTIVITY_COMPLETED'
  | 'ANSWER_SUBMITTED'
  | 'ASSISTANCE_REQUESTED'
  | 'UNKNOWN_STIMULUS';

/** A MediaPipe face-landmark point (image-normalised x/y, depth z). */
export interface Point {
  x: number;
  y: number;
  z: number;
  /** optional MediaPipe landmark visibility/confidence (0..1) */
  visibility?: number;
}

/** One processed camera frame: either a valid head pose sample or a
 *  non-valid sample that still carries timing/quality information. */
export interface HeadPoseSample {
  /** epoch ms timestamp of the frame */
  timestamp: number;
  yaw: number | null;
  pitch: number | null;
  roll: number | null;
  /** number of faces the landmarker reported for this frame */
  faceCount: number;
  /** mean landmark visibility/confidence of the pose anchor points */
  landmarkConfidence: number | null;
  valid: boolean;
  /** relative face size (chin-forehead extent / frame height), when computable */
  relativeFaceSize: number | null;
  /** normalised horizontal position within the frame, when computable */
  normalizedHorizontal: number | null;
  /** normalised vertical position within the frame, when computable */
  normalizedVertical: number | null;
}

/** Strongly typed aggregate observation record (Task 8B data structure). */
export interface ObservationRecord {
  observationId: string;
  sessionId: string;
  trialId: string | null;
  activityId: string | null;
  researchParticipantId: string | null;
  stimulusId: string | null;
  windowStart: number;
  windowEnd: number;
  validSampleCount: number;
  missingSampleCount: number;
  meanYaw: number | null;
  meanPitch: number | null;
  meanRoll: number | null;
  orientationChange: number | null;
  movementMagnitude: number | null;
  movementFrequency: number | null;
  relativeFaceSizeChange: number | null;
  trackingQuality: 'GOOD' | 'POOR' | 'UNKNOWN';
  observationStatus: ObservationStatus;
  configurationVersion: string;
}

/** A stimulus event (from the existing stimulus/event tracking). */
export interface StimulusEventRef {
  stimulusId: string;
  stimulusType: StimulusType;
  /** epoch ms timestamp */
  timestamp: number;
}

/** Temporal association between a stimulus and an aggregated observation. */
export interface ObservationAssociation {
  stimulusId: string;
  observationId: string;
  windowStart: number;
  windowEnd: number;
  temporalRelation: 'BEFORE' | 'AFTER' | 'OVERLAP';
  matched: boolean;
}

/** Result of a camera status check. */
export interface CameraStatusInfo {
  state: CameraState;
  reason?: string;
}

/** Consent lookup result for the camera observation feature. */
export interface CameraConsentResult {
  consentGranted: boolean;
  consentType: 'CAMERA_OBSERVATION';
  reason?: 'MISSING' | 'WITHDRAWN' | 'EXPIRED' | 'NOT_REQUIRED';
}
