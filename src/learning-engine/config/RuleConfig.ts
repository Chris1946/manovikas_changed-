/**
 * Configurable thresholds for deterministic rules (DECISION_RULES.md §4).
 * Values are global defaults; they must never be hardcoded per student.
 * Rule evaluation itself is intentionally not implemented in Task 1.
 */
export interface BaselineRuleConfig {
  readonly windowSize: number;
  readonly minSampleSize: number;
  readonly emergingBelow: number;
  readonly developingBelow: number;
}

export interface AssistanceRuleConfig {
  readonly windowLevels: number;
  readonly repeatCountThreshold: number;
}

export interface MotorRuleConfig {
  readonly windowLevels: number;
  readonly assistanceCountThreshold: number;
}

export interface ScaffoldRuleConfig {
  readonly consecutiveIncorrectThreshold: number;
  readonly triggerPercentBelow: number;
}

export interface AdaptationRuleConfig {
  readonly maxAutoPerSession: number;
  readonly maxScaffoldsPerObjectivePerSession: number;
  readonly ruleCooldownLevels: number;
}

export interface OptionsRuleConfig {
  readonly minOptions: number;
  readonly defaultMaxOptions: number;
}

export interface ChunkRuleConfig {
  readonly defaultMaxItems: number;
}

export interface EnrichmentRuleConfig {
  readonly minConsecutiveCorrect: number;
}

export interface RuleConfig {
  readonly baseline: BaselineRuleConfig;
  readonly assistance: AssistanceRuleConfig;
  readonly motor: MotorRuleConfig;
  readonly scaffold: ScaffoldRuleConfig;
  readonly adaptation: AdaptationRuleConfig;
  readonly options: OptionsRuleConfig;
  readonly chunk: ChunkRuleConfig;
  readonly enrichment: EnrichmentRuleConfig;
}

export const DEFAULT_RULE_CONFIG: RuleConfig = {
  baseline: {
    windowSize: 5,
    minSampleSize: 3,
    emergingBelow: 0.4,
    developingBelow: 0.75,
  },
  assistance: {
    windowLevels: 4,
    repeatCountThreshold: 2,
  },
  motor: {
    windowLevels: 3,
    assistanceCountThreshold: 2,
  },
  scaffold: {
    consecutiveIncorrectThreshold: 2,
    triggerPercentBelow: 0.6,
  },
  adaptation: {
    maxAutoPerSession: 2,
    maxScaffoldsPerObjectivePerSession: 1,
    ruleCooldownLevels: 2,
  },
  options: {
    minOptions: 2,
    defaultMaxOptions: 3,
  },
  chunk: {
    defaultMaxItems: 3,
  },
  enrichment: {
    minConsecutiveCorrect: 3,
  },
};
