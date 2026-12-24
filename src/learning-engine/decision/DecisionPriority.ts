import type { DecisionRecordRuleId, DecisionRuleId } from './DecisionTypes';

/**
 * Deterministic priority bands for Task 4.
 *
 * Higher numeric priority wins. The bands encode the required precedence
 * order (highest first):
 *   1. Student stop/break controls
 *   2. Privacy and explicit sensory preferences
 *   3. Teacher overrides
 *   4. Accessibility
 *   5. Assistance
 *   6. Learning difficulty
 *   7. Progression
 *
 * Equal priorities are resolved deterministically by ascending rule id
 * (R001 before R002, ...), so the same evidence always yields the same winner.
 */
export const DECISION_PRIORITY_BANDS = {
  STUDENT_CONTROL: 700,
  PRIVACY_AND_SENSORY_PREFERENCES: 600,
  TEACHER_OVERRIDE: 500,
  ACCESSIBILITY: 400,
  ASSISTANCE: 300,
  LEARNING_DIFFICULTY: 200,
  PROGRESSION: 100,
  NONE: 0,
} as const;

export type DecisionPriorityBand = keyof typeof DECISION_PRIORITY_BANDS;

/** Required precedence order, highest first (the 1–7 ordering). */
export const DECISION_PRIORITY_ORDER: readonly DecisionPriorityBand[] = [
  'STUDENT_CONTROL',
  'PRIVACY_AND_SENSORY_PREFERENCES',
  'TEACHER_OVERRIDE',
  'ACCESSIBILITY',
  'ASSISTANCE',
  'LEARNING_DIFFICULTY',
  'PROGRESSION',
];

export interface RulePriorityDescriptor {
  readonly band: DecisionPriorityBand;
  /** 1-based position in `DECISION_PRIORITY_ORDER` (1 = highest). */
  readonly rank: number;
  readonly priority: number;
}

const RULE_BAND_BY_RULE: Readonly<
  Record<DecisionRuleId, DecisionPriorityBand>
> = {
  // 1. Student stop/break controls
  R001: 'STUDENT_CONTROL',
  R002: 'STUDENT_CONTROL',
  // 2. Privacy and explicit sensory preferences
  R011: 'PRIVACY_AND_SENSORY_PREFERENCES',
  R013: 'PRIVACY_AND_SENSORY_PREFERENCES',
  // 3. Teacher overrides
  R014: 'TEACHER_OVERRIDE',
  // 4. Accessibility
  R004: 'ACCESSIBILITY',
  R005: 'ACCESSIBILITY',
  // 5. Assistance
  R003: 'ASSISTANCE',
  R006: 'ASSISTANCE',
  R009: 'ASSISTANCE',
  R010: 'ASSISTANCE',
  R012: 'ASSISTANCE',
  // 6. Learning difficulty support
  R007: 'LEARNING_DIFFICULTY',
  // 7. Progression
  R008: 'PROGRESSION',
};

/**
 * Small deterministic within-band offsets. The band itself carries the
 * required order; offsets only fix precedence for rules in the same band
 * (e.g. STOP R002 outranks BREAK R001 when both arrive together).
 */
const RULE_SUB_PRIORITY: Readonly<Record<DecisionRuleId, number>> = {
  R001: 10,
  R002: 20,
  R011: 10,
  R013: 10,
  R014: 0,
  R004: 10,
  R005: 0,
  R003: 10,
  R006: 0,
  R009: 0,
  R010: 0,
  R012: 0,
  R007: 0,
  R008: 0,
};

function computeRulePriority(ruleId: DecisionRuleId): number {
  return (
    DECISION_PRIORITY_BANDS[RULE_BAND_BY_RULE[ruleId]] +
    RULE_SUB_PRIORITY[ruleId]
  );
}

export const RULE_PRIORITIES: Readonly<Record<DecisionRecordRuleId, number>> = {
  R001: computeRulePriority('R001'),
  R002: computeRulePriority('R002'),
  R003: computeRulePriority('R003'),
  R004: computeRulePriority('R004'),
  R005: computeRulePriority('R005'),
  R006: computeRulePriority('R006'),
  R007: computeRulePriority('R007'),
  R008: computeRulePriority('R008'),
  R009: computeRulePriority('R009'),
  R010: computeRulePriority('R010'),
  R011: computeRulePriority('R011'),
  R012: computeRulePriority('R012'),
  R013: computeRulePriority('R013'),
  R014: computeRulePriority('R014'),
  NO_ACTION: DECISION_PRIORITY_BANDS.NONE,
};

export function getRulePriority(ruleId: DecisionRecordRuleId): number {
  return RULE_PRIORITIES[ruleId];
}

export function getRulePriorityDescriptor(
  ruleId: DecisionRuleId,
): RulePriorityDescriptor {
  const band = RULE_BAND_BY_RULE[ruleId];
  return {
    band,
    rank: DECISION_PRIORITY_ORDER.indexOf(band) + 1,
    priority: RULE_PRIORITIES[ruleId],
  };
}

export function getPriorityBandOrder(): readonly DecisionPriorityBand[] {
  return DECISION_PRIORITY_ORDER;
}

export interface PriorityComparable {
  readonly priority: number;
  readonly ruleId: DecisionRecordRuleId;
}

/**
 * Comparator for deterministic conflict resolution: higher priority first,
 * then ascending rule id. Suitable for `Array.prototype.sort`.
 */
export function compareDecisionPriority(
  left: PriorityComparable,
  right: PriorityComparable,
): number {
  if (left.priority !== right.priority) return right.priority - left.priority;
  return left.ruleId.localeCompare(right.ruleId);
}

export function hasHigherPriority(
  left: PriorityComparable,
  right: PriorityComparable,
): boolean {
  return compareDecisionPriority(left, right) < 0;
}
