import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_REPLAY_SOURCE,
  ReplayPolicy,
  replayEligibility,
  type ReplayPolicyContext,
  type ReplayPolicyOptions,
} from '../services/replayPolicy';
import { DEFAULT_DECISION_RULE_CONFIG } from '../decision/DecisionRuleConfig';

/** Deterministic scheduler with an injectable clock (no real timers). */
class ManualTimers {
  now = 0;
  private nextId = 1;
  private readonly timers = new Map<
    number,
    { at: number; callback: () => void }
  >();

  constructor(private readonly ignoreCancel = false) {}

  readonly schedule = (callback: () => void, delayMs: number): number => {
    const id = this.nextId++;
    this.timers.set(id, { at: this.now + delayMs, callback });
    return id;
  };

  readonly clear = (handle: unknown): void => {
    if (!this.ignoreCancel) this.timers.delete(handle as number);
  };

  get pending(): number {
    return this.timers.size;
  }

  advance(ms: number): void {
    this.now += ms;
    for (let guard = 0; guard < 1000; guard++) {
      const due = [...this.timers.entries()]
        .filter(([, timer]) => timer.at <= this.now)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
      if (due.length === 0) break;
      const [id, timer] = due[0];
      this.timers.delete(id);
      timer.callback();
    }
  }
}

function context(
  overrides: Partial<ReplayPolicyContext> = {},
): ReplayPolicyContext {
  return {
    key: 'trial-1',
    live: true,
    visible: true,
    splashOpen: false,
    paused: false,
    teacherOpen: false,
    reviewing: false,
    advancing: false,
    muted: false,
    voiceEnabled: true,
    language: 'ml',
    hasMalayalamInstruction: true,
    malayalamAudioAvailable: true,
    originalCompleted: true,
    verifiedRepeat: true,
    touched: false,
    manualReplay: false,
    ...overrides,
  };
}

function build(
  options: Partial<ReplayPolicyOptions> = {},
  ignoreCancel = false,
) {
  const timers = new ManualTimers(ignoreCancel);
  const played: string[] = [];
  const policy = new ReplayPolicy({
    now: () => timers.now,
    waitingPeriodMs: 1000,
    setTimeout: timers.schedule,
    clearTimeout: timers.clear,
    onPlay: (key) => played.push(key),
    ...options,
  });
  return { policy, timers, played };
}

test('Task 8A automatic replay is off by default and requires both opt-ins', () => {
  assert.equal(AUTO_REPLAY_SOURCE, 'AUTO_REPLAY');
  const { policy, timers, played } = build();
  assert.equal(policy.isOptedIn(), false);
  policy.sync(context());
  assert.equal(timers.pending, 0);
  timers.advance(10_000);
  assert.deepEqual(played, []);
  assert.equal(policy.blockReasonFor('trial-1'), 'TEACHER_OPT_IN_OFF');

  // Teacher opt-in alone, without a verified profile preference, never plays.
  policy.setOptIn(true);
  policy.sync(context({ verifiedRepeat: false }));
  assert.equal(timers.pending, 0);
  assert.equal(policy.blockReasonFor('trial-1'), 'PROFILE_NOT_VERIFIED');
  timers.advance(10_000);
  assert.deepEqual(played, []);

  // Verified profile preference alone, without teacher opt-in, never plays.
  const second = build();
  second.policy.sync(context({ verifiedRepeat: true }));
  assert.equal(second.timers.pending, 0);
  second.timers.advance(10_000);
  assert.deepEqual(second.played, []);

  // Both opt-ins: waits the full configured period, then plays exactly once.
  policy.sync(context({ verifiedRepeat: true }));
  assert.equal(timers.pending, 1);
  assert.equal(policy.isWaiting('trial-1'), true);
  timers.advance(999);
  assert.deepEqual(played, []);
  assert.equal(policy.remainingMs('trial-1'), 1);
  timers.advance(1);
  assert.deepEqual(played, ['trial-1']);
  assert.equal(policy.isPlayed('trial-1'), true);
});

test('default waiting period comes from the existing inactivity threshold and not a new rule engine', () => {
  const timers = new ManualTimers();
  const played: string[] = [];
  const policy = new ReplayPolicy({
    now: () => timers.now,
    setTimeout: timers.schedule,
    clearTimeout: timers.clear,
    onPlay: (key) => played.push(key),
  });
  policy.setOptIn(true);
  policy.sync(context());
  const waiting = DEFAULT_DECISION_RULE_CONFIG.inactivity.waitingPeriodMs;
  assert.equal(policy.remainingMs('trial-1'), waiting);
  timers.advance(waiting - 1);
  assert.deepEqual(played, []);
  timers.advance(1);
  assert.deepEqual(played, ['trial-1']);
});

test('language and instruction guards allow only Malayalam or bilingual narration with Malayalam audio', () => {
  assert.equal(
    replayEligibility(context({ language: 'ml' }), true),
    null,
  );
  assert.equal(
    replayEligibility(context({ language: 'both' }), true),
    null,
  );
  assert.equal(
    replayEligibility(context({ language: 'en' }), true),
    'NOT_MALAYALAM',
  );
  assert.equal(
    replayEligibility(context({ hasMalayalamInstruction: false }), true),
    'NO_MALAYALAM_INSTRUCTION',
  );
  assert.equal(
    replayEligibility(context({ malayalamAudioAvailable: false }), true),
    'NO_MALAYALAM_AUDIO',
  );

  for (const override of [
    { language: 'en' },
    { hasMalayalamInstruction: false },
    { malayalamAudioAvailable: false },
  ]) {
    const { policy, timers, played } = build();
    policy.setOptIn(true);
    policy.sync(context(override));
    timers.advance(10_000);
    assert.equal(timers.pending, 0);
    assert.deepEqual(played, []);
  }
});

test('missing voice, mute, pause, hidden page, splash, teacher tools, review and advancement fail quiet', () => {
  const blockers: [Partial<ReplayPolicyContext>, string][] = [
    [{ voiceEnabled: false }, 'VOICE_OFF'],
    [{ muted: true }, 'MUTED'],
    [{ paused: true }, 'PAUSED'],
    [{ visible: false }, 'PAGE_HIDDEN'],
    [{ splashOpen: true }, 'SPLASH_OPEN'],
    [{ teacherOpen: true }, 'TEACHER_TOOLS_OPEN'],
    [{ reviewing: true }, 'REVIEWING'],
    [{ advancing: true }, 'COMPLETING'],
    [{ live: false }, 'TRIAL_NOT_LIVE'],
    [{ originalCompleted: false }, 'ORIGINAL_NOT_CONFIRMED'],
    [{ touched: true }, 'STUDENT_INTERACTION'],
    [{ manualReplay: true }, 'MANUAL_REPLAY'],
  ];
  for (const [override, reason] of blockers) {
    const { policy, timers, played } = build();
    policy.setOptIn(true);
    policy.sync(context(override));
    timers.advance(10_000);
    assert.equal(timers.pending, 0, reason);
    assert.deepEqual(played, [], reason);
    assert.equal(policy.blockReasonFor('trial-1'), reason);
  }
});

test('waiting starts only after the original playback is confirmed and splash is closed', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context({ originalCompleted: false }));
  timers.advance(5000);
  assert.deepEqual(played, []);
  assert.equal(timers.pending, 0);

  // Original still unconfirmed while the splash closes: still no wait.
  policy.sync(context({ originalCompleted: false, splashOpen: false }));
  timers.advance(5000);
  assert.deepEqual(played, []);
  assert.equal(timers.pending, 0);

  // Confirmed while splash is open: wait must not start yet.
  policy.sync(context({ originalCompleted: true, splashOpen: true }));
  timers.advance(5000);
  assert.deepEqual(played, []);
  assert.equal(timers.pending, 0);

  // Splash closes: a fresh full wait starts now.
  policy.sync(context({ originalCompleted: true, splashOpen: false }));
  assert.equal(timers.pending, 1);
  assert.equal(policy.remainingMs('trial-1'), 1000);
  timers.advance(999);
  assert.deepEqual(played, []);
  timers.advance(1);
  assert.deepEqual(played, ['trial-1']);
});

test('pause/resume cancels the wait and gives a fresh full wait without duplicate timers', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context());
  timers.advance(400);
  assert.equal(policy.remainingMs('trial-1'), 600);

  policy.sync(context({ paused: true }));
  assert.equal(timers.pending, 0);
  timers.advance(5000);
  assert.deepEqual(played, []);

  policy.sync(context({ paused: false }));
  assert.equal(timers.pending, 1);
  assert.equal(policy.remainingMs('trial-1'), 1000);
  // Repeated syncs (React re-renders / StrictMode remount) are idempotent.
  policy.sync(context({ paused: false }));
  policy.sync(context({ paused: false }));
  assert.equal(timers.pending, 1);
  assert.equal(policy.scheduledCount('trial-1'), 2);
  timers.advance(999);
  assert.deepEqual(played, []);
  timers.advance(1);
  assert.deepEqual(played, ['trial-1']);
});

test('closing teacher tools after an untouched trial starts a fresh full wait', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context());
  timers.advance(350);
  policy.sync(context({ teacherOpen: true }));
  assert.equal(timers.pending, 0);
  timers.advance(9000);
  assert.deepEqual(played, []);

  policy.sync(context({ teacherOpen: false }));
  assert.equal(timers.pending, 1);
  assert.equal(policy.remainingMs('trial-1'), 1000);
  timers.advance(999);
  assert.deepEqual(played, []);
  timers.advance(1);
  assert.deepEqual(played, ['trial-1']);
});

test('hidden tab and returned visibility cancel then start a fresh wait', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context());
  timers.advance(700);
  policy.sync(context({ visible: false }));
  assert.equal(timers.pending, 0);
  timers.advance(5000);
  assert.deepEqual(played, []);

  policy.sync(context({ visible: true }));
  assert.equal(timers.pending, 1);
  assert.equal(policy.remainingMs('trial-1'), 1000);
  timers.advance(1000);
  assert.deepEqual(played, ['trial-1']);
});

test('student interaction cancels and permanently blocks automatic replay for that trial', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context());
  timers.advance(500);
  policy.sync(context({ touched: true }));
  assert.equal(timers.pending, 0);
  // Even if a stale context forgets the interaction, it is never re-armed.
  policy.sync(context({ touched: false }));
  timers.advance(10_000);
  assert.deepEqual(played, []);
  assert.equal(policy.blockReasonFor('trial-1'), 'STUDENT_INTERACTION');
  assert.equal(timers.pending, 0);
});

test('manual replay cancels and permanently blocks automatic replay for that trial', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context());
  timers.advance(250);
  policy.sync(context({ manualReplay: true }));
  assert.equal(timers.pending, 0);
  policy.sync(context({ manualReplay: false }));
  timers.advance(10_000);
  assert.deepEqual(played, []);
  assert.equal(policy.blockReasonFor('trial-1'), 'MANUAL_REPLAY');
});

test('once per trial: repeated syncs and post-playback contexts never schedule a second replay', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context());
  timers.advance(1000);
  assert.deepEqual(played, ['trial-1']);
  assert.equal(policy.scheduledCount('trial-1'), 1);
  for (let i = 0; i < 5; i++) policy.sync(context());
  timers.advance(60_000);
  assert.deepEqual(played, ['trial-1']);
  assert.equal(timers.pending, 0);
  assert.equal(policy.blockReasonFor('trial-1'), 'ALREADY_PLAYED');
});

test('trial replacement retires the old trial and ignores stale contexts and callbacks', () => {
  const timers = new ManualTimers(true); // stale callbacks deliberately still fire
  const played: string[] = [];
  const policy = new ReplayPolicy({
    now: () => timers.now,
    waitingPeriodMs: 1000,
    setTimeout: timers.schedule,
    clearTimeout: timers.clear,
    onPlay: (key) => played.push(key),
  });
  policy.setOptIn(true);
  policy.sync(context({ key: 'trial-a' }));
  assert.equal(policy.isWaiting('trial-a'), true);
  timers.advance(400);

  // New live trial switches active trial and retires the previous one.
  policy.sync(context({ key: 'trial-b' }));
  assert.equal(policy.isWaiting('trial-a'), false);
  assert.equal(policy.isWaiting('trial-b'), true);
  assert.equal(policy.remainingMs('trial-b'), 1000);
  assert.equal(policy.blockReasonFor('trial-a'), 'TRIAL_NOT_LIVE');

  // A stale sync for the retired trial cannot steal active status or re-arm.
  policy.sync(context({ key: 'trial-a', live: true }));
  assert.equal(policy.isWaiting('trial-b'), true);
  assert.equal(policy.isWaiting('trial-a'), false);
  assert.equal(policy.blockReasonFor('trial-a'), 'TRIAL_NOT_LIVE');

  // Advance past both deadlines: the old timer callback is stale and must not play.
  timers.advance(999); // old trial-a callback is due at 1000 (now 1399) and ignored
  assert.deepEqual(played, []);
  timers.advance(1);
  assert.deepEqual(played, ['trial-b']);
});

test('cancel, opt-out, stop block, reset and dispose clear pending waits safely', () => {
  const { policy, timers, played } = build();
  policy.setOptIn(true);
  policy.sync(context());
  assert.equal(policy.cancel('trial-1'), true);
  assert.equal(policy.cancel('missing'), false);
  timers.advance(5000);
  assert.deepEqual(played, []);

  // Cancelling is not permanent: a fresh sync may schedule a new full wait.
  policy.sync(context());
  assert.equal(timers.pending, 1);
  assert.equal(policy.remainingMs('trial-1'), 1000);
  policy.setOptIn(false);
  assert.equal(timers.pending, 0);
  timers.advance(5000);
  assert.deepEqual(played, []);

  // Teacher opt-out + re-opt-in before the trial is touched can play once.
  policy.setOptIn(true);
  policy.sync(context());
  timers.advance(1000);
  assert.deepEqual(played, ['trial-1']);

  const stopped = build();
  stopped.policy.setOptIn(true);
  stopped.policy.sync(context());
  stopped.timers.advance(100);
  stopped.policy.block('trial-1');
  stopped.timers.advance(10_000);
  assert.deepEqual(stopped.played, []);
  // Even closing/reopening eligibility or opt-in cannot re-arm a stopped trial.
  stopped.policy.sync(context());
  stopped.policy.setOptIn(false);
  stopped.policy.setOptIn(true);
  stopped.policy.sync(context());
  stopped.timers.advance(10_000);
  assert.deepEqual(stopped.played, []);
  assert.equal(stopped.policy.blockReasonFor('trial-1'), 'STOPPED');

  stopped.policy.reset();
  assert.equal(stopped.policy.isOptedIn(), false);
  assert.equal(stopped.policy.isWaiting('trial-1'), false);
  assert.equal(stopped.policy.blockReasonFor('trial-1'), null);
  stopped.policy.dispose();
});

test('a throwing playback callback never breaks the policy and still counts as played', () => {
  const timers = new ManualTimers();
  const policy = new ReplayPolicy({
    now: () => timers.now,
    waitingPeriodMs: 100,
    setTimeout: timers.schedule,
    clearTimeout: timers.clear,
    onPlay: () => {
      throw new Error('synthetic audio failure');
    },
  });
  policy.setOptIn(true);
  policy.sync(context());
  assert.doesNotThrow(() => timers.advance(100));
  assert.equal(policy.isPlayed('trial-1'), true);
  policy.sync(context());
  timers.advance(1000);
  assert.equal(policy.scheduledCount('trial-1'), 1);
});
