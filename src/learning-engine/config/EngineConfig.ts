import type { ActivityPhase } from '../types/ActivityTrial';
import { DEFAULT_RULE_CONFIG, type RuleConfig } from './RuleConfig';

/**
 * Top-level engine configuration. ID prefixes are used when generating unique
 * session and trial identifiers; phases default to independent practice
 * because the current application flow is assessment-oriented.
 */
export interface EngineConfig {
  readonly sessionIdPrefix: string;
  readonly trialIdPrefix: string;
  readonly defaultPhase: ActivityPhase;
  readonly ruleConfig: RuleConfig;
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  sessionIdPrefix: 'sess',
  trialIdPrefix: 'trial',
  defaultPhase: 'INDEPENDENT_PRACTICE',
  ruleConfig: DEFAULT_RULE_CONFIG,
};
