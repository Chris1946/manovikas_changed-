import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_ENGINE_CONFIG, type EngineConfig } from '../config/EngineConfig';
import type {
  ActivityTrial,
  CompleteTrialInput,
  StartTrialInput,
} from '../types/ActivityTrial';
import type { TrialId } from '../types/Identifiers';
import type {
  LearningSession,
  SessionConfig,
  SessionState,
} from '../types/LearningSession';

/**
 * Allowed session state transitions. Terminal states (COMPLETED, CANCELLED)
 * have no outgoing transitions. STARTING is a validated preparation state:
 * `startSession()` passes through IDLE -> STARTING -> ACTIVE synchronously
 * before returning to callers.
 */
export const SESSION_STATE_TRANSITIONS: Readonly<
  Record<SessionState, readonly SessionState[]>
> = {
  IDLE: ['STARTING'],
  STARTING: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['PAUSED', 'COMPLETED', 'CANCELLED'],
  PAUSED: ['ACTIVE', 'COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function isValidSessionTransition(
  from: SessionState,
  to: SessionState,
): boolean {
  return SESSION_STATE_TRANSITIONS[from].includes(to);
}

export type SessionLifecycleErrorCode =
  | 'SESSION_ALREADY_EXISTS'
  | 'SESSION_NOT_STARTED'
  | 'INVALID_SESSION_STATE'
  | 'INVALID_SESSION_TRANSITION'
  | 'ACTIVE_TRIAL_EXISTS'
  | 'NO_ACTIVE_TRIAL'
  | 'INVALID_TRIAL_STATE';

export class SessionLifecycleError extends Error {
  readonly code: SessionLifecycleErrorCode;

  constructor(code: SessionLifecycleErrorCode, message: string) {
    super(message);
    this.name = 'SessionLifecycleError';
    this.code = code;
  }
}

export type EngineIdKind = 'session' | 'trial';

export interface SessionManagerDependencies {
  readonly now?: () => string;
  readonly generateId?: (kind: EngineIdKind) => string;
}

type SessionTimestampPatch = Partial<
  Pick<LearningSession, 'startedAt' | 'pausedAt' | 'endedAt' | 'currentTrialId'>
>;

/**
 * Pure, platform-neutral session/trial lifecycle state machine.
 * No React, DOM, filesystem or database access lives here.
 */
export class SessionManager {
  private session: LearningSession | null = null;
  private readonly trials = new Map<TrialId, ActivityTrial>();
  private readonly config: EngineConfig;
  private readonly now: () => string;
  private readonly generateId: (kind: EngineIdKind) => string;

  constructor(
    config: EngineConfig = DEFAULT_ENGINE_CONFIG,
    dependencies: SessionManagerDependencies = {},
  ) {
    this.config = config;
    this.now = dependencies.now ?? (() => new Date().toISOString());
    this.generateId =
      dependencies.generateId ??
      ((kind) => {
        const prefix =
          kind === 'session'
            ? this.config.sessionIdPrefix
            : this.config.trialIdPrefix;
        return `${prefix}_${uuidv4()}`;
      });
  }

  startSession(config: SessionConfig): LearningSession {
    if (this.session !== null) {
      throw new SessionLifecycleError(
        'SESSION_ALREADY_EXISTS',
        'A session already exists for this engine.',
      );
    }

    const now = this.now();
    this.session = {
      id: this.generateId('session'),
      config: cloneSessionConfig(config),
      state: 'IDLE',
      currentTrialId: null,
      trialIds: [],
      createdAt: now,
      startedAt: null,
      pausedAt: null,
      endedAt: null,
    };

    // IDLE -> STARTING -> ACTIVE are both validated transitions.
    this.transitionSession('STARTING', { startedAt: now });
    this.transitionSession('ACTIVE');

    return cloneSession(this.requireSession());
  }

  startTrial(input: StartTrialInput = {}): ActivityTrial {
    const session = this.assertSessionState('start a trial', ['ACTIVE']);

    if (session.currentTrialId !== null) {
      throw new SessionLifecycleError(
        'ACTIVE_TRIAL_EXISTS',
        `Cannot start a trial while trial ${session.currentTrialId} is still open.`,
      );
    }

    const now = this.now();
    const trial: ActivityTrial = {
      id: this.generateId('trial'),
      sessionId: session.id,
      studentId: session.config.studentId,
      activityId: input.activityId ?? null,
      objectiveId: input.objectiveId ?? null,
      phase: input.phase ?? this.config.defaultPhase,
      status: 'IN_PROGRESS',
      assistanceType: 'NONE',
      outcome: null,
      startedAt: now,
      pausedAt: null,
      endedAt: null,
    };

    this.trials.set(trial.id, trial);
    this.session = {
      ...session,
      currentTrialId: trial.id,
      trialIds: [...session.trialIds, trial.id],
    };
    return cloneTrial(trial);
  }

  completeTrial(input: CompleteTrialInput = {}): ActivityTrial {
    const session = this.assertSessionState('complete a trial', ['ACTIVE']);

    if (session.currentTrialId === null) {
      throw new SessionLifecycleError(
        'NO_ACTIVE_TRIAL',
        'Cannot complete a trial because no trial is active.',
      );
    }

    const trial = this.trials.get(session.currentTrialId);
    if (!trial) {
      throw new SessionLifecycleError(
        'NO_ACTIVE_TRIAL',
        `Cannot find the active trial ${session.currentTrialId}.`,
      );
    }
    if (trial.status !== 'IN_PROGRESS') {
      throw new SessionLifecycleError(
        'INVALID_TRIAL_STATE',
        `Cannot complete a trial while it is ${trial.status}.`,
      );
    }

    const now = this.now();
    const completed: ActivityTrial = {
      ...trial,
      status: 'COMPLETED',
      assistanceType: input.assistanceType ?? trial.assistanceType,
      outcome: input.outcome ?? trial.outcome,
      pausedAt: null,
      endedAt: now,
    };
    this.trials.set(completed.id, completed);
    this.session = { ...session, currentTrialId: null };
    return cloneTrial(completed);
  }

  pauseSession(): LearningSession {
    const session = this.assertSessionState('pause the session', ['ACTIVE']);
    const now = this.now();
    this.pauseOpenTrial(session.currentTrialId, now);
    this.transitionSession('PAUSED', { pausedAt: now });
    return cloneSession(this.requireSession());
  }

  resumeSession(): LearningSession {
    const session = this.assertSessionState('resume the session', ['PAUSED']);
    this.resumePausedTrial(session.currentTrialId);
    this.transitionSession('ACTIVE', { pausedAt: null });
    return cloneSession(this.requireSession());
  }

  endSession(): LearningSession {
    const session = this.assertSessionState('end the session', [
      'ACTIVE',
      'PAUSED',
    ]);
    const now = this.now();
    this.cancelOpenTrial(session.currentTrialId, now);
    this.transitionSession('COMPLETED', {
      currentTrialId: null,
      pausedAt: null,
      endedAt: now,
    });
    return cloneSession(this.requireSession());
  }

  cancelSession(): LearningSession {
    const session = this.assertSessionState('cancel the session', [
      'STARTING',
      'ACTIVE',
      'PAUSED',
    ]);
    const now = this.now();
    this.cancelOpenTrial(session.currentTrialId, now);
    this.transitionSession('CANCELLED', {
      currentTrialId: null,
      pausedAt: null,
      endedAt: now,
    });
    return cloneSession(this.requireSession());
  }

  getSession(): LearningSession | null {
    return this.session ? cloneSession(this.session) : null;
  }

  getCurrentTrial(): ActivityTrial | null {
    const trialId = this.session?.currentTrialId ?? null;
    return trialId ? this.getTrial(trialId) : null;
  }

  getTrial(trialId: TrialId): ActivityTrial | null {
    const trial = this.trials.get(trialId);
    return trial ? cloneTrial(trial) : null;
  }

  listTrials(): readonly ActivityTrial[] {
    if (!this.session) return [];
    const result: ActivityTrial[] = [];
    for (const trialId of this.session.trialIds) {
      const trial = this.trials.get(trialId);
      if (trial) result.push(cloneTrial(trial));
    }
    return result;
  }

  private requireSession(): LearningSession {
    if (!this.session) {
      throw new SessionLifecycleError(
        'SESSION_NOT_STARTED',
        'No session has been started.',
      );
    }
    return this.session;
  }

  private assertSessionState(
    operation: string,
    allowedStates: readonly SessionState[],
  ): LearningSession {
    const session = this.requireSession();
    if (!allowedStates.includes(session.state)) {
      throw new SessionLifecycleError(
        'INVALID_SESSION_STATE',
        `Cannot ${operation} while session is ${session.state}.`,
      );
    }
    return session;
  }

  private transitionSession(
    to: SessionState,
    patch: SessionTimestampPatch = {},
  ): void {
    const session = this.requireSession();
    if (!isValidSessionTransition(session.state, to)) {
      throw new SessionLifecycleError(
        'INVALID_SESSION_TRANSITION',
        `Invalid session state transition: ${session.state} -> ${to}.`,
      );
    }
    this.session = { ...session, ...patch, state: to };
  }

  private pauseOpenTrial(trialId: TrialId | null, timestamp: string): void {
    if (trialId === null) return;
    const trial = this.trials.get(trialId);
    if (trial?.status === 'IN_PROGRESS') {
      this.trials.set(trial.id, {
        ...trial,
        status: 'PAUSED',
        pausedAt: timestamp,
      });
    }
  }

  private resumePausedTrial(trialId: TrialId | null): void {
    if (trialId === null) return;
    const trial = this.trials.get(trialId);
    if (trial?.status === 'PAUSED') {
      this.trials.set(trial.id, {
        ...trial,
        status: 'IN_PROGRESS',
        pausedAt: null,
      });
    }
  }

  private cancelOpenTrial(trialId: TrialId | null, timestamp: string): void {
    if (trialId === null) return;
    const trial = this.trials.get(trialId);
    if (trial && trial.status !== 'COMPLETED' && trial.status !== 'CANCELLED') {
      this.trials.set(trial.id, {
        ...trial,
        status: 'CANCELLED',
        pausedAt: null,
        endedAt: timestamp,
      });
    }
  }
}

function cloneSessionConfig(config: SessionConfig): SessionConfig {
  return {
    ...config,
    learningObjectiveIds: [...config.learningObjectiveIds],
    activityIds: config.activityIds ? [...config.activityIds] : undefined,
  };
}

function cloneSession(session: LearningSession): LearningSession {
  return {
    ...session,
    config: cloneSessionConfig(session.config),
    trialIds: [...session.trialIds],
  };
}

function cloneTrial(trial: ActivityTrial): ActivityTrial {
  return { ...trial };
}
