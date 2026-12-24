import type { InstructionLanguage } from './StudentLearningProfile';
import type {
  AdaptationDecisionId,
  ObjectiveId,
  SessionId,
  StimulusEventId,
  StudentId,
  TrialId,
} from './Identifiers';

export const STIMULUS_TYPES = [
  'INSTRUCTION_TEXT',
  'NARRATION',
  'PROMPT',
  'OPTION_SET',
  'COLOUR',
  'SOUND',
  'IMAGE',
  'DEMONSTRATION',
] as const;

export type StimulusType = (typeof STIMULUS_TYPES)[number];

export type StimulusContentValue =
  | string
  | number
  | boolean
  | null
  | readonly string[];

export type StimulusContent = Readonly<
  Record<string, StimulusContentValue>
>;

/**
 * Append-only record of an educational stimulus actually presented to a
 * student. No submission/fetch logic lives here (tracking is a later task).
 */
export interface StimulusEvent {
  readonly id: StimulusEventId;
  readonly studentId: StudentId;
  readonly sessionId: SessionId;
  readonly trialId?: TrialId;
  readonly activityId?: string;
  readonly objectiveId?: ObjectiveId;
  readonly type: StimulusType;
  readonly language: InstructionLanguage;
  readonly content: StimulusContent;
  readonly adaptationDecisionId?: AdaptationDecisionId;
  readonly presentedAt: string;
}
