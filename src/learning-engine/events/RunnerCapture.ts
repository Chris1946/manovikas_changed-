import {
  EventStore,
  iso,
  uid,
  warnCapture,
  type EventPort,
} from './EventStore';
import { InteractionTracker } from '../tracking/InteractionTracker';
import { PresentationTracker } from '../tracking/PresentationTracker';
import type { InstructionLanguage } from '../types/StudentLearningProfile';
import type { AssessmentQuestion, Attempt } from '../../types';
import type { TrialStatus } from '../types/ActivityTrial';
export type Action =
  | 'OPTION_SELECTED'
  | 'PAIR_SELECTED'
  | 'ITEM_PLACED'
  | 'TEXT_ENTERED'
  | 'COLOUR_PICKED'
  | 'CANVAS_STROKE_STARTED'
  | 'ROUND_RESET';
type Settings = {
  language: InstructionLanguage;
  narrationLanguage: InstructionLanguage;
  musicEnabled: boolean;
  voiceNarration: boolean;
  soundEffects: boolean;
};
type Question = Pick<
  AssessmentQuestion,
  'id' | 'question_number' | 'activity_id' | 'config'
>;
export function captureSafely(run: () => void) {
  try {
    run();
  } catch {
    warnCapture();
  }
}
function fingerprint(q: Question, s: Settings) {
  // Non-security change detector. The source configuration stays in memory.
  const text = JSON.stringify([
    q.activity_id,
    q.config,
    s.language,
    s.narrationLanguage,
    s.musicEnabled,
    s.voiceNarration,
    s.soundEffects,
  ]);
  let n = 2166136261;
  for (let i = 0; i < text.length; i++)
    n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return 'v1-' + (n >>> 0).toString(16).padStart(8, '0');
}
export class RunnerCapture {
  readonly sessionId = uid();
  readonly store: EventStore;
  private startedAt = iso();
  private level?: Level;
  private ended = false;
  constructor(
    port: EventPort,
    readonly studentId: string,
    readonly assessmentId: string,
  ) {
    this.store = new EventStore(port);
  }
  private save(state: 'ACTIVE' | 'PAUSED' | 'CANCELLED' | 'COMPLETED') {
    this.store.session({
      id: this.sessionId,
      studentId: this.studentId,
      assessmentId: this.assessmentId,
      startedAt: this.startedAt,
      mode: 'RUNNER',
      state,
      currentTrialId: this.ended ? null : this.level?.trialId,
      pausedAt: state === 'PAUSED' ? iso() : null,
      endedAt: this.ended ? iso() : null,
    });
  }
  begin(q: Question, settings: Settings,retry=false) {
    if (this.ended || (this.level?.q.id === q.id && !(retry && this.level.hasEnded))) return;
    this.level?.close();
    this.level = new Level(this, q, settings);
    this.save('ACTIVE');
    this.level.start();
  }
  get current() {
    return this.ended ? undefined : this.level;
  }
  pause(value: boolean) {
    const l = this.current;
    if (!l || l.closed || value === l.paused) return;
    l.pause(value);
    this.save(value ? 'PAUSED' : 'ACTIVE');
  }
  end(completed = false, manual = false) {
    const l = this.current;
    if (!l) return;
    if (manual) l.override('finish');
    l.close();
    this.store.recordInteraction(
      l.meta,
      completed ? 'ASSESSMENT_COMPLETED' : 'STOPPED',
    );
    this.ended = true;
    this.save(completed ? 'COMPLETED' : 'CANCELLED');
  }
  flush() {
    return this.store.flush();
  }
}
class Level {
  readonly trialId = uid();
  private startedAt = iso();
  private attempts: Array<Pick<Attempt, 'id' | 'attempt_number'>> = [];
  private typed = false;
  private status: TrialStatus = 'IN_PROGRESS';
  private endedAt?: string;
  private skipped?: boolean;
  private outcome?: string;
  get hasEnded() {return !!this.endedAt}
  private visualId?: string;
  private interactions: InteractionTracker;
  private presentation: PresentationTracker;
  private observing: Promise<void> = Promise.resolve();
  private audioContext = new Map<
    string,
    { meta: Level['meta']; language: string; source?: 'AUTO_REPLAY' }
  >();
  private autoReplayStimulusId?: string;
  private hash: string;
  paused = false;
  closed = false;
  get meta() {
    return {
      studentId: this.runner.studentId,
      sessionId: this.runner.sessionId,
      assessmentId: this.runner.assessmentId,
      questionId: this.q.id,
      level: this.q.question_number,
      activityId: this.q.activity_id,
      trialId: this.trialId,
      attemptId: this.attempts[0]?.id ?? null,
      effectiveConfigHash: this.hash,
    };
  }
  get store() {
    return this.runner.store;
  }
  constructor(
    private runner: RunnerCapture,
    readonly q: Question,
    private settings: Settings,
  ) {
    this.hash = fingerprint(q, settings);
    const { studentId, sessionId, trialId, activityId, effectiveConfigHash } =
      this.meta;
    const context = {
      studentId,
      sessionId,
      trialId,
      activityId,
      effectiveConfigHash,
    };
    this.presentation = new PresentationTracker({
      context,
      driver: {
        narrate: () => this.observing,
        sfx: () => {},
        cancelSpeech: () => {},
        playClip: async () => false,
      },
      onRecord: (r) => {
        if (!('playbackStart' in r)) return;
        const pending = this.audioContext.get(r.stimulusId);
        this.audioContext.delete(r.stimulusId);
        this.store.recordStimulus(pending?.meta ?? this.meta, r, {
          language: pending?.language,
          ...(pending?.source ? { source: pending.source } : {}),
        });
      },
      onConfigChange: (r) => this.store.recordStimulus(this.meta, r),
    });
    this.interactions = new InteractionTracker({
      context,
      onEvent: (e) => {
        this.store.recordInteraction(this.meta, {
          ...e,
          effectiveConfigHash: this.hash,
        });
        if (
          e.interactionType === 'TARGET_SELECTED' ||
          e.interactionType === 'ANSWER_SUBMITTED'
        ) {
          for (const link of this.presentation.associateInteractions([e]))
            this.store.recordStimulus(this.meta, link);
        }
      },
    });
  }
  private save() {
    this.store.trial({
      id: this.trialId,
      sessionId: this.runner.sessionId,
      studentId: this.runner.studentId,
      activityId: this.q.activity_id,
      phase: 'ASSESSMENT',
      status: this.status,
      outcome:this.outcome,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      pausedAt: this.paused ? iso() : null,
      attemptNumber: this.attempts[0]?.attempt_number,
      metadata: {
        questionId: this.q.id,
        attemptId: this.attempts[0]?.id ?? null,
        attempts: this.attempts.map((a) => ({
          id: a.id,
          attemptNumber: a.attempt_number,
        })),
        skipped: this.skipped ?? null,
        skippedAttemptId:
          this.skipped && this.attempts.length
            ? this.attempts[this.attempts.length - 1].id
            : null,
        level: this.q.question_number,
      },
    });
  }
  start() {
    this.save();
    this.store.recordInteraction(this.meta, 'LEVEL_PRESENTED');
    this.interactions.startActivity();
  }
  beginAttempt(a: Pick<Attempt, 'id' | 'attempt_number'>, continued: boolean) {
    if (this.closed || this.endedAt) return;
    if (this.attempts.some((x) => x.id === a.id)) return;
    this.attempts.push({ id: a.id, attempt_number: a.attempt_number });
    this.save();
    this.store.recordInteraction(this.meta, 'ATTEMPT_STARTED', { continued });
    this.interactions.setAttemptNumber(a.attempt_number);
  }
  visual(
    backgroundColour: string,
    foregroundColour: string,
    textSize: number,
    visibleObjectCount: number,
    palette: readonly string[],
  ) {
    if (this.closed || this.visualId || this.endedAt) return;
    const r = this.presentation.presentVisual({
      backgroundColour,
      foregroundColour,
      textSize,
      visibleObjectCount,
      language: this.settings.language,
    });
    if (!r) return;
    this.visualId = r.stimulusId;
    this.store.recordStimulus(this.meta, r, {
      palette: palette.filter((x) => /^#[a-f0-9]{6}$/i.test(x)).slice(0, 40),
      language: this.settings.language,
    });
    this.interactions.setCurrentStimulusId(r.stimulusId);
    this.interactions.markPromptShown();
  }
  action(type: Action, colour?: string) {
    if (this.paused || this.closed || this.endedAt) return;
    if (type === 'TEXT_ENTERED') {
      if (this.typed) return;
      this.typed = true;
    }
    this.store.recordInteraction(
      this.meta,
      type,
      colour && /^#[a-f0-9]{6}$/i.test(colour) ? { colour } : {},
      this.visualId,
    );
    if (type === 'ROUND_RESET') this.interactions.markPromptShown();
    else if (type !== 'TEXT_ENTERED') this.interactions.recordTargetSelected();
  }
  pause(value: boolean) {
    this.paused = value;
    this.status = value ? 'PAUSED' : 'IN_PROGRESS';
    if (value) {
      this.presentation.interruptAudio();
      this.interactions.recordSessionPaused();
    } else this.interactions.recordSessionResumed();
    this.store.recordInteraction(this.meta, value ? 'PAUSED' : 'RESUMED');
    this.save();
  }
  present(
    config: Question['config'],
    settings: Settings,
    details: Record<string, unknown>,
  ) {
    if (this.closed || this.endedAt || this.paused) return;
    this.settings = settings;
    this.hash = fingerprint(
      { ...this.q, config: { ...config, access: details.aids } },
      settings,
    );
    this.visualId = undefined;
    this.store.recordStimulus(this.meta, {
      field: 'presentation',
      previousValue: null,
      newValue: details,
      timestamp: iso(),
      changeId: uid(),
    });
  }
  audioPreference(muted: boolean) {
    if (this.closed || this.endedAt || this.paused) return;
    this.store.recordStimulus(this.meta, {
      field: 'sessionMuted',
      previousValue: !muted,
      newValue: muted,
      timestamp: iso(),
      changeId: uid(),
    });
  }
  music(enabled: boolean) {
    if (this.closed) return;
    const previousValue = this.settings.musicEnabled;
    this.settings = { ...this.settings, musicEnabled: enabled };
    this.hash = fingerprint(this.q, this.settings);
    this.store.recordInteraction(this.meta, 'MUSIC_TOGGLED', { enabled });
    this.store.recordStimulus(this.meta, {
      field: 'musicEnabled',
      previousValue,
      newValue: enabled,
      timestamp: iso(),
      changeId: uid(),
    });
  }
  observation() {
    if (!this.closed)
      this.store.recordInteraction(this.meta, 'OBSERVATION_ADDED');
  }
  override(reason: 'skip' | 'finish') {
    this.store.recordInteraction(this.meta, 'TEACHER_OVERRIDE', { reason });
  }
  narration(
    playback: Promise<void>,
    language: InstructionLanguage,
    enabled: boolean,
    kind: 'intro' | 'replay' | 'feedback',
  ) {
    if (this.closed) return;
    const stimulusId = uid();
    if (kind === 'replay') {
      this.store.recordInteraction(
        this.meta,
        'ASSISTANCE_REQUESTED',
        { language },
        stimulusId,
      );
      if (this.paused)
        this.store.recordInteraction(
          this.meta,
          'INSTRUCTION_REPLAYED',
          { enabled, language },
          stimulusId,
        );
      else this.interactions.recordInstructionReplayed({ stimulusId });
    }
    if (kind === 'intro')
      this.store.recordInteraction(
        this.meta,
        'INSTRUCTION_NARRATED',
        { enabled, language },
        stimulusId,
      );
    this.audioContext.set(stimulusId, { meta: this.meta, language });
    // Observe the existing promise. This driver never starts or cancels audible playback.
    this.observing = playback;
    void this.presentation
      .playAudio({
        stimulusId,
        audioAssetId:
          (kind === 'feedback' ? 'feedback' : 'instruction') + '-' + language,
        audioCategory: kind === 'feedback' ? 'GENERAL_FEEDBACK' : 'INSTRUCTION',
        narrationEnabled: enabled,
        muted: !enabled,
        playback: {
          kind: 'NARRATION',
          line: { ml: '', en: '' },
          mode: language,
        },
      })
      .catch(warnCapture);
  }
  /**
   * Task 8A: automatic Malayalam replay. Recorded only as an audio stimulus
   * with source AUTO_REPLAY — never as ASSISTANCE_REQUESTED, a student replay,
   * a negative signal or an answer. Never fabricates playback completion; the
   * existing capture pipeline observes the actual playback promise.
   */
  autoReplay(
    playback: Promise<void>,
    language: InstructionLanguage,
    enabled: boolean,
  ) {
    if (this.closed || this.endedAt || this.paused) return;
    const stimulusId = uid();
    this.autoReplayStimulusId = stimulusId;
    this.audioContext.set(stimulusId, {
      meta: this.meta,
      language,
      source: 'AUTO_REPLAY',
    });
    const observed = playback.finally(() => {
      if (this.autoReplayStimulusId === stimulusId)
        this.autoReplayStimulusId = undefined;
    });
    this.observing = observed;
    void this.presentation
      .playAudio({
        stimulusId,
        audioAssetId: 'instruction-replay-ml',
        audioCategory: 'INSTRUCTION',
        narrationEnabled: enabled,
        muted: !enabled,
        playback: {
          kind: 'NARRATION',
          line: { ml: '', en: '' },
          mode: 'ml',
        },
      })
      .catch(warnCapture);
  }

  /** Marks an in-flight automatic replay audio stimulus as interrupted. */
  interruptAutoReplay() {
    const stimulusId = this.autoReplayStimulusId;
    if (!stimulusId) return;
    this.autoReplayStimulusId = undefined;
    this.presentation.interruptAudio(stimulusId);
  }

  attemptDone(durationMs: number) {
    if (this.closed || this.endedAt) return;
    this.store.recordInteraction(this.meta, 'ATTEMPT_COMPLETED', {
      durationMs,
    });
  }
  finish(skipped: boolean, correct?:boolean) {
    if (this.closed || this.endedAt) return;
    this.skipped = skipped;
    this.outcome=skipped?'SKIPPED':correct===undefined?'UNSCORED':correct?'CORRECT':'INCORRECT';
    this.endedAt = iso();
    this.paused = false;
    if (skipped) {
      this.override('skip');
      this.store.recordInteraction(this.meta, 'SKIPPED');
      this.interactions.skipActivity();
    } else {
      this.interactions.recordAnswerSubmitted();
      this.interactions.completeActivity();
    }
    this.status = skipped ? 'CANCELLED' : 'COMPLETED';
    this.save();
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.presentation.interruptAudio();
    if (!this.endedAt) {
      this.status = 'CANCELLED';
      this.paused = false;
      this.endedAt = iso();
      this.save();
    }
    this.presentation.dispose();
    this.interactions.dispose();
  }
}
