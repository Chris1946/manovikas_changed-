/**
 * Task 8A — optional automatic Malayalam instruction replay.
 *
 * Pure, deterministic policy with an injected clock and scheduler. It never
 * scores, diagnoses or persists student preferences: a quiet interval is only
 * an opportunity to re-hear an instruction, never evidence of confusion,
 * inattention or ability.
 *
 * Automatic replay is deliberately conservative:
 *  - disabled by default;
 *  - requires a teacher-only, session-local opt-in AND a verified profile
 *    preference `repeatInstructions === 'yes'`;
 *  - waits a full quiet period after the original instruction finished;
 *  - plays at most once per trial;
 *  - never re-arms after an answer, reset, stop or manual replay request.
 */
import { DEFAULT_DECISION_RULE_CONFIG } from '../decision/DecisionRuleConfig';

export const AUTO_REPLAY_SOURCE = 'AUTO_REPLAY' as const;
export type AutoReplaySource = typeof AUTO_REPLAY_SOURCE;

export type ReplayBlockReason =
  | 'TEACHER_OPT_IN_OFF'
  | 'PROFILE_NOT_VERIFIED'
  | 'TRIAL_NOT_LIVE'
  | 'PAGE_HIDDEN'
  | 'SPLASH_OPEN'
  | 'PAUSED'
  | 'TEACHER_TOOLS_OPEN'
  | 'REVIEWING'
  | 'COMPLETING'
  | 'MUTED'
  | 'VOICE_OFF'
  | 'NOT_MALAYALAM'
  | 'NO_MALAYALAM_INSTRUCTION'
  | 'STUDENT_INTERACTION'
  | 'MANUAL_REPLAY'
  | 'ORIGINAL_NOT_CONFIRMED'
  | 'NO_MALAYALAM_AUDIO'
  | 'ALREADY_PLAYED'
  | 'STOPPED';

export interface ReplayPolicyContext {
  /** Stable per-trial key (trial id). */
  readonly key: string;
  /** The trial still exists and is the current live trial. */
  readonly live: boolean;
  /** The page/document is visible. */
  readonly visible: boolean;
  /** The level splash screen is still open. */
  readonly splashOpen: boolean;
  readonly paused: boolean;
  readonly teacherOpen: boolean;
  readonly reviewing: boolean;
  readonly advancing: boolean;
  /** Session mute or a muted profile/plan. */
  readonly muted: boolean;
  /** Effective narration voice is enabled for this trial. */
  readonly voiceEnabled: boolean;
  /** Effective narration language ('ml', 'both' or 'en'). */
  readonly language: string;
  /** The activity has a non-empty Malayalam instruction. */
  readonly hasMalayalamInstruction: boolean;
  /** Local Malayalam clip or Malayalam speech (incl. roman fallback) exists. */
  readonly malayalamAudioAvailable: boolean;
  /** The original instruction narration completed and was confirmed. */
  readonly originalCompleted: boolean;
  /** Teacher-verified profile preference repeatInstructions === 'yes'. */
  readonly verifiedRepeat: boolean;
  /** The student has interacted with the activity. */
  readonly touched: boolean;
  /** The student already requested manual replay on this trial. */
  readonly manualReplay: boolean;
}

export interface ReplayTimerHandle {
  readonly id: unknown;
}

export interface ReplayPolicyOptions {
  readonly now?: () => number;
  readonly waitingPeriodMs?: number;
  readonly setTimeout?: (callback: () => void, delayMs: number) => unknown;
  readonly clearTimeout?: (handle: unknown) => void;
  /** Invoked at playback time after every guard has been re-checked. */
  readonly onPlay?: (key: string) => void;
}

/**
 * Pure eligibility check. Returns null only when automatic replay may be
 * scheduled for a trial; otherwise the first blocking reason.
 */
export function replayEligibility(
  context: ReplayPolicyContext,
  optedIn: boolean,
): ReplayBlockReason | null {
  if (!optedIn) return 'TEACHER_OPT_IN_OFF';
  if (!context.verifiedRepeat) return 'PROFILE_NOT_VERIFIED';
  if (!context.live) return 'TRIAL_NOT_LIVE';
  if (!context.visible) return 'PAGE_HIDDEN';
  if (context.splashOpen) return 'SPLASH_OPEN';
  if (context.paused) return 'PAUSED';
  if (context.teacherOpen) return 'TEACHER_TOOLS_OPEN';
  if (context.reviewing) return 'REVIEWING';
  if (context.advancing) return 'COMPLETING';
  if (context.muted) return 'MUTED';
  if (!context.voiceEnabled) return 'VOICE_OFF';
  if (context.language !== 'ml' && context.language !== 'both')
    return 'NOT_MALAYALAM';
  if (!context.hasMalayalamInstruction) return 'NO_MALAYALAM_INSTRUCTION';
  if (context.touched) return 'STUDENT_INTERACTION';
  if (context.manualReplay) return 'MANUAL_REPLAY';
  if (!context.originalCompleted) return 'ORIGINAL_NOT_CONFIRMED';
  if (!context.malayalamAudioAvailable) return 'NO_MALAYALAM_AUDIO';
  return null;
}

interface TrialReplayState {
  context: ReplayPolicyContext;
  timer?: ReplayTimerHandle;
  token: number;
  deadline?: number;
  played: boolean;
  blocked: boolean;
  blockedReason?: ReplayBlockReason;
  scheduledCount: number;
}

export class ReplayPolicy {
  private readonly now: () => number;
  private readonly waitingPeriodMs: number;
  private readonly scheduleTimer: (
    callback: () => void,
    delayMs: number,
  ) => unknown;
  private readonly cancelTimer: (handle: unknown) => void;
  private readonly onPlay?: (key: string) => void;
  private readonly trials = new Map<string, TrialReplayState>();
  /** Trials superseded by a newer live trial; they can never become active again. */
  private readonly retired = new Set<string>();
  private optedIn = false;
  private activeKey?: string;

  constructor(options: ReplayPolicyOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.waitingPeriodMs =
      options.waitingPeriodMs ??
      DEFAULT_DECISION_RULE_CONFIG.inactivity.waitingPeriodMs;
    this.scheduleTimer =
      options.setTimeout ??
      ((callback, delayMs) => setTimeout(callback, delayMs));
    this.cancelTimer =
      options.clearTimeout ?? ((handle) => clearTimeout(handle as number));
    this.onPlay = options.onPlay;
  }

  /** Automatic replay is disabled by default. */
  isOptedIn(): boolean {
    return this.optedIn;
  }

  /**
   * Teacher-only, session-local opt-in. Turning it off cancels every pending
   * wait; turning it on takes effect on the next context sync.
   */
  setOptIn(enabled: boolean): void {
    const next = !!enabled;
    if (this.optedIn === next) return;
    this.optedIn = next;
    if (!next) this.cancelAll();
  }

  /** Cancels pending waits without changing the session opt-in. */
  cancelAll(): void {
    for (const state of this.trials.values()) this.clearTimer(state);
  }

  /** Permanently blocks automatic replay for one trial (e.g. Stop control). */
  block(key: string): void {
    const state = this.trials.get(key);
    if (!state) return;
    state.blocked = true;
    state.blockedReason = 'STOPPED';
    this.clearTimer(state);
  }

  /** Cancels a pending wait for one trial. */
  cancel(key: string): boolean {
    const state = this.trials.get(key);
    if (!state) return false;
    const hadTimer = !!state.timer;
    this.clearTimer(state);
    return hadTimer;
  }

  reset(): void {
    this.cancelAll();
    this.trials.clear();
    this.retired.clear();
    this.optedIn = false;
    this.activeKey = undefined;
  }

  dispose(): void {
    this.reset();
  }

  /**
   * Feeds the latest guards for a trial. Repeated calls are idempotent: an
   * active wait is preserved (not restarted), and a played, touched, manual or
   * stopped trial is never re-armed.
   */
  sync(context: ReplayPolicyContext): void {
    let state = this.trials.get(context.key);
    if (!state) {
      state = {
        context,
        token: 0,
        played: false,
        blocked: false,
        scheduledCount: 0,
      };
      this.trials.set(context.key, state);
    } else {
      state.context = context;
    }

    if (this.retired.has(context.key)) {
      state.blocked = true;
      state.blockedReason = 'TRIAL_NOT_LIVE';
      this.clearTimer(state);
      return;
    }

    if (context.live && this.activeKey !== context.key) {
      if (this.activeKey) {
        const previous = this.trials.get(this.activeKey);
        // Trial keys are unique; a replaced trial can never become live again.
        this.retired.add(this.activeKey);
        if (previous) {
          this.clearTimer(previous);
          previous.blocked = true;
          previous.blockedReason = 'TRIAL_NOT_LIVE';
        }
      }
      this.activeKey = context.key;
    }

    if (state.played) {
      this.clearTimer(state);
      return;
    }

    if (context.touched || context.manualReplay) {
      state.blocked = true;
      state.blockedReason = context.manualReplay
        ? 'MANUAL_REPLAY'
        : 'STUDENT_INTERACTION';
      this.clearTimer(state);
      return;
    }

    const reason = replayEligibility(context, this.optedIn);
    if (reason || state.blocked) {
      if (
        reason === 'STUDENT_INTERACTION' ||
        reason === 'MANUAL_REPLAY' ||
        reason === 'STOPPED'
      ) {
        state.blocked = true;
        state.blockedReason = reason;
      }
      this.clearTimer(state);
      return;
    }

    if (!state.timer) this.schedule(state);
  }

  private schedule(state: TrialReplayState): void {
    const key = state.context.key;
    const token = ++state.token;
    state.scheduledCount++;
    state.deadline = this.now() + this.waitingPeriodMs;
    state.timer = {
      id: this.scheduleTimer(() => this.fire(key, token), this.waitingPeriodMs),
    };
  }

  private fire(key: string, token: number): void {
    const state = this.trials.get(key);
    if (!state || state.token !== token || state.played) return;
    state.timer = undefined;
    state.deadline = undefined;
    if (state.blocked) return;
    if (
      state.context.live &&
      this.activeKey !== undefined &&
      this.activeKey !== key
    )
      return;
    if (replayEligibility(state.context, this.optedIn)) return;
    state.played = true;
    state.token++;
    try {
      this.onPlay?.(key);
    } catch {
      // Playback is best-effort; a failure never breaks the activity.
    }
  }

  private clearTimer(state: TrialReplayState): void {
    if (!state.timer) return;
    try {
      this.cancelTimer(state.timer.id);
    } catch {
      // ignore
    }
    state.timer = undefined;
    state.deadline = undefined;
    state.token++;
  }

  isPlayed(key: string): boolean {
    return !!this.trials.get(key)?.played;
  }

  isWaiting(key: string): boolean {
    return !!this.trials.get(key)?.timer;
  }

  remainingMs(key: string): number | null {
    const state = this.trials.get(key);
    if (!state?.timer || state.deadline === undefined) return null;
    return Math.max(0, state.deadline - this.now());
  }

  /** Number of times a wait has been scheduled (diagnostics/tests). */
  scheduledCount(key: string): number {
    return this.trials.get(key)?.scheduledCount ?? 0;
  }

  blockReasonFor(key: string): ReplayBlockReason | null {
    const state = this.trials.get(key);
    if (!state) return null;
    if (state.blocked && state.blockedReason) return state.blockedReason;
    if (state.played) return 'ALREADY_PLAYED';
    return replayEligibility(state.context, this.optedIn);
  }
}
