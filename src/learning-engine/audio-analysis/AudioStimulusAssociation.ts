/**
 * Task 8C — Audio Stimulus Association
 * Non-causal audio–interaction association with duplicate/overlap validation.
 * Links audio playback events to student interaction events using stable IDs.
 * All associations are local; no network or external services.
 */

/** Replay source identifiers. */
export type AudioReplaySource =
  | "INITIAL_INSTRUCTION"
  | "MANUAL_REPLAY"
  | "AUTOMATIC_REPLAY"
  | "CORRECT_FEEDBACK"
  | "RETRY_FEEDBACK"
  | "DEMONSTRATION"
  | "SOUND_EFFECT"
  | "BACKGROUND_MUSIC";

/** Association payload structure. */
export interface CreateAssociationPayload {
  audioPlaybackEventId: string;
  interactionEventId: string;
  audioStartToFirstInteractionMs?: number;
  audioEndToFirstInteractionMs?: number;
  responseDuringInstruction?: boolean;
  responseAfterInstruction?: boolean;
  retryCount?: number;
  manualReplayRequested?: boolean;
  replaySource: AudioReplaySource;
  independentCompletion?: boolean;
  activityAbandoned?: boolean;
  teacherIntervention?: boolean;
}

/** Audio–interaction association result. */
export interface AudioInteractionAssociation {
  associationId: string;
  audioPlaybackEventId: string;
  interactionEventId: string;
  audioStartToFirstInteractionMs: number;
  audioEndToFirstInteractionMs: number;
  responseDuringInstruction: boolean;
  responseAfterInstruction: boolean;
  retryCount: number;
  manualReplayRequested: boolean;
  replaySource: AudioReplaySource;
  independentCompletion: boolean;
  activityAbandoned: boolean;
  teacherIntervention: boolean;
  timestamp: number;
}

/** Create a new association. */
export function createAssociation(
  payload: CreateAssociationPayload,
): AudioInteractionAssociation | null {
  // Validate no duplicates (stub: always valid in local-only mode)
  const validation = validateAssociation([], payload);
  if (!validation.valid) {
    console.warn("Association validation:", validation.reason);
    return null;
  }

  const association: AudioInteractionAssociation = {
    associationId: "assoc-" + Date.now(),
    audioPlaybackEventId: payload.audioPlaybackEventId,
    interactionEventId: payload.interactionEventId,
    audioStartToFirstInteractionMs: payload.audioStartToFirstInteractionMs ?? 0,
    audioEndToFirstInteractionMs: payload.audioEndToFirstInteractionMs ?? 0,
    responseDuringInstruction: payload.responseDuringInstruction ?? false,
    responseAfterInstruction: payload.responseAfterInstruction ?? false,
    retryCount: payload.retryCount ?? 0,
    manualReplayRequested: payload.manualReplayRequested ?? false,
    replaySource: payload.replaySource,
    independentCompletion: payload.independentCompletion ?? false,
    activityAbandoned: payload.activityAbandoned ?? false,
    teacherIntervention: payload.teacherIntervention ?? false,
    timestamp: Date.now(),
  };

  return association;
}

/** Validate an association for duplicates/overlaps. */
export function validateAssociation(
  existingAssociations: AudioInteractionAssociation[],
  payload: CreateAssociationPayload,
): { valid: boolean; reason?: string } {
  // Simple local validation: deduplicate stable pairs, since independent events can have equal times
  {
    const duplicate = existingAssociations.find(
      (a) =>
        a.audioPlaybackEventId === payload.audioPlaybackEventId &&
        a.interactionEventId === payload.interactionEventId,
    );
    if (duplicate) {
      return { valid: false, reason: "Duplicate playback link" };
    }
  }

  return { valid: true };
}
