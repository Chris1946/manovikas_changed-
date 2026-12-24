import { DEFAULT_ENGINE_CONFIG, type EngineConfig } from '../config/EngineConfig';
import type { RuleConfig } from '../config/RuleConfig';
import type {
  ActivityTrial,
  CompleteTrialInput,
  StartTrialInput,
} from '../types/ActivityTrial';
import type { TrialId } from '../types/Identifiers';
import type { LearningSession, SessionConfig } from '../types/LearningSession';
import { SessionManager, type SessionManagerDependencies } from './SessionManager';

export type EngineDependencies = SessionManagerDependencies;

/**
 * Public facade for the rule-based adaptive learning engine.
 *
 * Task 1 scope: strongly typed session/trial lifecycle only. Event tracking,
 * rule evaluation, adaptation config transforms, persistence and UI wiring
 * are intentionally left for later tasks.
 */
export class LearningEngine {
  readonly config: EngineConfig;
  private readonly sessions: SessionManager;

  constructor(
    config: EngineConfig = DEFAULT_ENGINE_CONFIG,
    dependencies: EngineDependencies = {},
  ) {
    this.config = config;
    this.sessions = new SessionManager(config, dependencies);
  }

  startSession(config: SessionConfig): LearningSession {
    return this.sessions.startSession(config);
  }

  startTrial(input: StartTrialInput = {}): ActivityTrial {
    return this.sessions.startTrial(input);
  }

  completeTrial(input: CompleteTrialInput = {}): ActivityTrial {
    return this.sessions.completeTrial(input);
  }

  pauseSession(): LearningSession {
    return this.sessions.pauseSession();
  }

  resumeSession(): LearningSession {
    return this.sessions.resumeSession();
  }

  endSession(): LearningSession {
    return this.sessions.endSession();
  }

  cancelSession(): LearningSession {
    return this.sessions.cancelSession();
  }

  getSession(): LearningSession | null {
    return this.sessions.getSession();
  }

  getCurrentTrial(): ActivityTrial | null {
    return this.sessions.getCurrentTrial();
  }

  getTrial(trialId: TrialId): ActivityTrial | null {
    return this.sessions.getTrial(trialId);
  }

  listTrials(): readonly ActivityTrial[] {
    return this.sessions.listTrials();
  }

  getRuleConfig(): RuleConfig {
    return this.config.ruleConfig;
  }
}
