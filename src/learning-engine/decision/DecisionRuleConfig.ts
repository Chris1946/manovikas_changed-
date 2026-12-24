import type { DecisionRuleId } from './DecisionTypes';
import { DECISION_RULE_IDS } from './DecisionTypes';

/**
 * Configurable thresholds and policy for the Task 4 decision engine.
 *
 * This file is intentionally named `DecisionRuleConfig.ts` (not
 * `RuleConfig.ts`) because the Task 1 foundation already owns
 * `src/learning-engine/config/RuleConfig.ts`. Values here are global
 * engineering defaults (experimental) and may be overridden globally or per
 * evaluation; they are never student-specific hardcoded assumptions.
 */

export interface TargetSizeRuleConfig {
  /** Number of most-recent eligible target interactions considered. */
  readonly windowSize: number;
  /** Minimum misses inside the window before enlarging targets. */
  readonly missThreshold: number;
}

export interface DragAccessibilityRuleConfig {
  /** Consecutive unsuccessful drag attempts before offering tap-to-select. */
  readonly consecutiveFailuresThreshold: number;
}

export interface InstructionSupportRuleConfig {
  /** Instruction replays within the current trial before simplifying support. */
  readonly replayThreshold: number;
}

export interface LearningSupportRuleConfig {
  /** Consecutive countable incorrect answers before guided practice. */
  readonly consecutiveIncorrectThreshold: number;
}

export interface ProgressionRuleConfig {
  /** Number of most-recent comparable independent trials considered. */
  readonly windowSize: number;
  /** Required independent first-response correct trials inside the window. */
  readonly requiredIndependentCorrect: number;
  /** Required distinct examples across those independent correct trials. */
  readonly minDistinctExamples: number;
  /** Approved difficulty step size (default: one level). */
  readonly difficultyStep: number;
}

export interface InactivityRuleConfig {
  /** No-interaction waiting period before offering help/time/break. */
  readonly waitingPeriodMs: number;
}

export interface SkippedActivitiesRuleConfig {
  /** Consecutive skipped activities before offering an alternative or break. */
  readonly consecutiveSkipsThreshold: number;
}

export interface HelpRuleConfig {
  /** Help requests within the current trial before preferring a demonstration. */
  readonly demonstrationAfterRequests: number;
}

export interface ResearchObservationConfig {
  /** Opt-in only: when false, sensor observations are never recorded. */
  readonly enabled: boolean;
}

export interface DecisionRuleConfig {
  readonly targetSize: TargetSizeRuleConfig;
  readonly dragAccessibility: DragAccessibilityRuleConfig;
  readonly instructionSupport: InstructionSupportRuleConfig;
  readonly learningSupport: LearningSupportRuleConfig;
  readonly progression: ProgressionRuleConfig;
  readonly inactivity: InactivityRuleConfig;
  readonly skippedActivities: SkippedActivitiesRuleConfig;
  readonly help: HelpRuleConfig;
  readonly researchObservation: ResearchObservationConfig;
  /** Default cooldown (ms) for a rule after it fires (APPLIED/PROPOSED). */
  readonly defaultCooldownMs: number;
  /** Per-rule cooldown overrides in milliseconds. */
  readonly cooldownOverridesMs: Readonly<Partial<Record<DecisionRuleId, number>>>;
  /** Rules whose configuration changes must await explicit teacher approval. */
  readonly highImpactRules: readonly DecisionRuleId[];
}

export interface DecisionRuleConfigOverrides {
  readonly targetSize?: Partial<TargetSizeRuleConfig>;
  readonly dragAccessibility?: Partial<DragAccessibilityRuleConfig>;
  readonly instructionSupport?: Partial<InstructionSupportRuleConfig>;
  readonly learningSupport?: Partial<LearningSupportRuleConfig>;
  readonly progression?: Partial<ProgressionRuleConfig>;
  readonly inactivity?: Partial<InactivityRuleConfig>;
  readonly skippedActivities?: Partial<SkippedActivitiesRuleConfig>;
  readonly help?: Partial<HelpRuleConfig>;
  readonly researchObservation?: Partial<ResearchObservationConfig>;
  readonly defaultCooldownMs?: number;
  readonly cooldownOverridesMs?: Partial<Record<DecisionRuleId, number>>;
  readonly highImpactRules?: readonly DecisionRuleId[];
}

/**
 * Mandatory high-impact rules: interaction-mode, instruction, scaffolding and
 * difficulty changes can never be auto-applied, regardless of configurable
 * policy overrides. `highImpactRules` may add more rules to this list.
 */
export const MANDATORY_HIGH_IMPACT_RULES: readonly DecisionRuleId[] = [
  'R005',
  'R006',
  'R007',
  'R008',
  'R009',
];

/** Default high-impact rules; configuration may add further rules. */
export const DEFAULT_HIGH_IMPACT_RULES: readonly DecisionRuleId[] =
  MANDATORY_HIGH_IMPACT_RULES;

export const DEFAULT_DECISION_RULE_CONFIG: DecisionRuleConfig = {
  targetSize: {
    windowSize: 5,
    missThreshold: 3,
  },
  dragAccessibility: {
    consecutiveFailuresThreshold: 2,
  },
  instructionSupport: {
    replayThreshold: 3,
  },
  learningSupport: {
    consecutiveIncorrectThreshold: 2,
  },
  progression: {
    windowSize: 5,
    requiredIndependentCorrect: 4,
    minDistinctExamples: 2,
    difficultyStep: 1,
  },
  inactivity: {
    waitingPeriodMs: 30_000,
  },
  skippedActivities: {
    consecutiveSkipsThreshold: 2,
  },
  help: {
    demonstrationAfterRequests: 2,
  },
  researchObservation: {
    enabled: false,
  },
  defaultCooldownMs: 60_000,
  cooldownOverridesMs: {
    // Immediate student controls and explicit requests are never delayed by
    // a cooldown; repeated identical evidence is still suppressed.
    R001: 0,
    R002: 0,
    R003: 0,
    R011: 0,
    R014: 0,
  },
  highImpactRules: DEFAULT_HIGH_IMPACT_RULES,
};

function assertConfig(condition: boolean, message: string): void {
  if (!condition) throw new RangeError(message);
}

function validateConfig(config: DecisionRuleConfig): void {
  assertConfig(
    Number.isInteger(config.targetSize.windowSize) &&
      config.targetSize.windowSize >= 1,
    'targetSize.windowSize must be a positive integer.',
  );
  assertConfig(
    Number.isInteger(config.targetSize.missThreshold) &&
      config.targetSize.missThreshold >= 1 &&
      config.targetSize.missThreshold <= config.targetSize.windowSize,
    'targetSize.missThreshold must be an integer between 1 and windowSize.',
  );
  assertConfig(
    Number.isInteger(config.dragAccessibility.consecutiveFailuresThreshold) &&
      config.dragAccessibility.consecutiveFailuresThreshold >= 1,
    'dragAccessibility.consecutiveFailuresThreshold must be a positive integer.',
  );
  assertConfig(
    Number.isInteger(config.instructionSupport.replayThreshold) &&
      config.instructionSupport.replayThreshold >= 1,
    'instructionSupport.replayThreshold must be a positive integer.',
  );
  assertConfig(
    Number.isInteger(config.learningSupport.consecutiveIncorrectThreshold) &&
      config.learningSupport.consecutiveIncorrectThreshold >= 1,
    'learningSupport.consecutiveIncorrectThreshold must be a positive integer.',
  );
  assertConfig(
    Number.isInteger(config.progression.windowSize) &&
      config.progression.windowSize >= 1,
    'progression.windowSize must be a positive integer.',
  );
  assertConfig(
    Number.isInteger(config.progression.requiredIndependentCorrect) &&
      config.progression.requiredIndependentCorrect >= 1 &&
      config.progression.requiredIndependentCorrect <=
        config.progression.windowSize,
    'progression.requiredIndependentCorrect must be between 1 and windowSize.',
  );
  assertConfig(
    Number.isInteger(config.progression.minDistinctExamples) &&
      config.progression.minDistinctExamples >= 1,
    'progression.minDistinctExamples must be a positive integer.',
  );
  assertConfig(
    Number.isInteger(config.progression.difficultyStep) &&
      config.progression.difficultyStep >= 1,
    'progression.difficultyStep must be a positive integer.',
  );
  assertConfig(
    Number.isFinite(config.inactivity.waitingPeriodMs) &&
      config.inactivity.waitingPeriodMs >= 0,
    'inactivity.waitingPeriodMs must be a non-negative number.',
  );
  assertConfig(
    Number.isInteger(config.skippedActivities.consecutiveSkipsThreshold) &&
      config.skippedActivities.consecutiveSkipsThreshold >= 1,
    'skippedActivities.consecutiveSkipsThreshold must be a positive integer.',
  );
  assertConfig(
    Number.isInteger(config.help.demonstrationAfterRequests) &&
      config.help.demonstrationAfterRequests >= 1,
    'help.demonstrationAfterRequests must be a positive integer.',
  );
  assertConfig(
    Number.isFinite(config.defaultCooldownMs) && config.defaultCooldownMs >= 0,
    'defaultCooldownMs must be a non-negative number.',
  );
  for (const ruleId of DECISION_RULE_IDS) {
    const override = config.cooldownOverridesMs[ruleId];
    if (override !== undefined) {
      assertConfig(
        Number.isFinite(override) && override >= 0,
        `cooldownOverridesMs.${ruleId} must be a non-negative number.`,
      );
    }
  }
  for (const ruleId of config.highImpactRules) {
    assertConfig(
      (DECISION_RULE_IDS as readonly string[]).includes(ruleId),
      `Unknown high-impact rule id: ${String(ruleId)}`,
    );
  }
}

/**
 * Merges partial overrides onto a base configuration (defaults unless a base
 * is supplied) and validates the result.
 */
export function resolveDecisionRuleConfig(
  overrides: DecisionRuleConfigOverrides = {},
  base: DecisionRuleConfig = DEFAULT_DECISION_RULE_CONFIG,
): DecisionRuleConfig {
  const resolved: DecisionRuleConfig = {
    targetSize: { ...base.targetSize, ...overrides.targetSize },
    dragAccessibility: {
      ...base.dragAccessibility,
      ...overrides.dragAccessibility,
    },
    instructionSupport: {
      ...base.instructionSupport,
      ...overrides.instructionSupport,
    },
    learningSupport: {
      ...base.learningSupport,
      ...overrides.learningSupport,
    },
    progression: { ...base.progression, ...overrides.progression },
    inactivity: { ...base.inactivity, ...overrides.inactivity },
    skippedActivities: {
      ...base.skippedActivities,
      ...overrides.skippedActivities,
    },
    help: { ...base.help, ...overrides.help },
    researchObservation: {
      ...base.researchObservation,
      ...overrides.researchObservation,
    },
    defaultCooldownMs:
      overrides.defaultCooldownMs ?? base.defaultCooldownMs,
    cooldownOverridesMs: {
      ...base.cooldownOverridesMs,
      ...overrides.cooldownOverridesMs,
    },
    highImpactRules: overrides.highImpactRules
      ? [...overrides.highImpactRules]
      : [...base.highImpactRules],
  };
  validateConfig(resolved);
  return resolved;
}

/** Cooldown for one rule in milliseconds (override or global default). */
export function getRuleCooldownMs(
  config: DecisionRuleConfig,
  ruleId: DecisionRuleId,
): number {
  return config.cooldownOverridesMs[ruleId] ?? config.defaultCooldownMs;
}

export function isHighImpactRule(
  config: DecisionRuleConfig,
  ruleId: DecisionRuleId,
): boolean {
  return (
    MANDATORY_HIGH_IMPACT_RULES.includes(ruleId) ||
    config.highImpactRules.includes(ruleId)
  );
}
