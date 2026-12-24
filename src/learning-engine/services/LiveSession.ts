import type {
  Assessment,
  AssessmentQuestion,
  Attempt,
  Settings,
  AdaptationDecisionRecord,
} from '../../types';
import { DecisionEngine } from '../decision/DecisionEngine';
import {
  DEFAULT_PRESENTATION_SETTINGS,
  type TrialHistoryEntry,
  type DecisionInteractionEvent,
} from '../decision/DecisionTypes';
import { DEFAULT_RULE_CONFIG } from '../config/RuleConfig';
import {
  actionsForSettings,
  applyAdaptations,
  type Adjustment,
} from '../adaptations';
import { iso, uid } from '../events/EventStore';
import {
  loadProfile,
  readForm,
  type ProfileForm,
} from '../preferences/profile';
import {
  handbookDraft,
  ACTIVITY_MAPPINGS,
  type Catalogue,
} from '../curriculum';
import {
  convertAttempt,
  createPerformanceService,
  type AssessmentEvidence,
} from '../performance';
import type {
  PerformanceRecord,
  AssistanceType,
} from '../types/PerformanceRecord';
import type { RunnerCapture } from '../events/RunnerCapture';
type Port = Window['manovikas']['adaptive'];
type Level = NonNullable<RunnerCapture['current']>;
export const controlChoices: Adjustment[] = [
  { type: 'INCREASE_TARGET_SIZE', size: 'LARGE' },
  { type: 'PROVIDE_EXTRA_TIME_OR_NO_TIMER' },
  { type: 'REDUCE_DISTRACTIONS' },
  { type: 'MALAYALAM_FIRST' },
  { type: 'REPEAT_INSTRUCTION' },
  { type: 'VISUAL_DEMONSTRATION' },
  { type: 'CHUNK_TASK', size: 2 },
];
export const label = (a: Adjustment) =>
  ({
    INCREASE_TARGET_SIZE: 'Larger targets',
    PROVIDE_EXTRA_TIME_OR_NO_TIMER: 'Hide timer',
    REDUCE_DISTRACTIONS: 'Calm mode',
    MALAYALAM_FIRST: 'Malayalam instructions',
    REPEAT_INSTRUCTION: 'Malayalam replay button',
    VISUAL_DEMONSTRATION: 'Show example',
    CHUNK_TASK: 'Two pairs per round',
    MUTE_AUDIO: 'Mute audio',
    SHORTER_MALAYALAM: 'Shorter Malayalam',
    DIFFICULTY_LEVEL: 'Reviewed difficulty variant',
    REDUCE_OPTIONS: 'Fewer choices',
    REDUCE_ANSWER_CUES: 'Hide hint',
    GUIDED_PRACTICE: 'Guided practice',
    SIMPLIFY_GESTURE: 'Single tap',
  })[a.type];
export function planFor(q: AssessmentQuestion, actions: Adjustment[]) {
  const policy = { mode: 'ASSESSMENT' as const, approved: actions };
  return {
    ...applyAdaptations(q.config || {}, actions, policy),
    actions,
    policy,
  };
}
export function supports(f: ProfileForm, s: Settings) {
  const actions: Adjustment[] = [];
  if (f.largeTargets === 'yes') actions.push(controlChoices[0]);
  if (f.prefersTimerHidden === 'yes') actions.push(controlChoices[1]);
  if (
    f.calmMode === 'yes' ||
    f.motionPreference === 'REDUCED' ||
    s.reduceMotion
  )
    actions.push(controlChoices[2]);
  if (f.instructionLanguage === 'ml') actions.push(controlChoices[3]);
  if (
    f.repeatInstructions === 'yes' &&
    s.voiceNarration &&
    f.narrationEnabled !== 'no'
  )
    actions.push(controlChoices[4]);
  if (f.soundPreference === 'DISLIKES') {
    const replay = actions.findIndex((a) => a.type === 'REPEAT_INSTRUCTION');
    if (replay >= 0) actions.splice(replay, 1);
    actions.push({ type: 'MUTE_AUDIO' });
  }
  return actions;
}
export function linkFor(c: Catalogue, q: AssessmentQuestion) {
  const x = q.config;
  const matches = c.mappings.filter(
    (m) =>
      m.mappingStatus === 'APPROVED' &&
      m.existingActivityId === q.activity_id &&
      m.primaryObjectiveId === x?.objectiveId &&
      m.curriculumContentId &&
      m.curriculumContentId === x?.curriculumContentId &&
      m.version === x?.mappingVersion,
  );
  if (matches.length !== 1 || x?.scope !== 'OBJECTIVE_ASSESSMENT') return;
  const m = matches[0];
  if (
    !c.objectives.some(
      (o) =>
        o.id === m.primaryObjectiveId &&
        o.isActive &&
        o.validationStatus === 'APPROVED',
    ) ||
    !c.activities.some(
      (a) =>
        a.curriculumActivityId === m.curriculumActivityId &&
        a.validationStatus === 'APPROVED' &&
        a.learningObjectiveIds.includes(m.primaryObjectiveId),
    )
  )
    return;
  return {
    objectiveId: m.primaryObjectiveId,
    curriculumContentId: m.curriculumContentId!,
    mappingVersion: m.version,
    scope: 'OBJECTIVE_ASSESSMENT' as const,
  };
}
export type LivePlan = ReturnType<typeof planFor> & {
  automaticId?: string;
  trialId: string;
  questionId: string;
  voice: boolean;
  language: Settings['narrationLanguage'];
  music: boolean;
  choices: Adjustment[];
  suggestion?: Adjustment;
  reason: string;
  decisionId: string;
  proposalId?: string;
  applied: string[];
  reviewed?: string;
  /** Task 8A: only a teacher-verified profile explicitly opted into repetition. */
  repeatVerified: boolean;
  link?: ReturnType<typeof linkFor>;
};
export function fallback(q: AssessmentQuestion, s: Settings): LivePlan {
  return {
    ...planFor(q, []),
    trialId: '',
    questionId: q.id,
    voice: s.voiceNarration,
    language: s.narrationLanguage,
    music: s.musicEnabled,
    choices: [],
    reason: 'Decision service unavailable',
    decisionId: '',
    applied: [],
    repeatVerified: false,
  };
}
export class LiveSession {
  private engine = new DecisionEngine();
  private declined = new Set<string>();
  private reviewed = new Set<string>();
  private started = iso();
  private trials: TrialHistoryEntry[] = [];
  private records: PerformanceRecord[] = [];
  private events: DecisionInteractionEvent[] = [];
  private ids: string[] = [];
  private performance;
  private last = new Map<string, number>();
  private counts = new Map<string, number>();
  private auto = 0;
  private recentSkips = 0;
  private lastReplay = false;
  private limits = DEFAULT_RULE_CONFIG.adaptation;
  constructor(
    private api: Port,
    private capture: RunnerCapture,
    private catalogue: Catalogue = {
      ...handbookDraft(),
      mappings: ACTIVITY_MAPPINGS,
    },
  ) {
    this.performance = createPerformanceService(api, catalogue);
  }
  async prepare(
    q: AssessmentQuestion,
    l: Level,
    s: Settings,
  ): Promise<LivePlan> {
    const { studentId, sessionId, trialId } = l.meta;
    if (
      l !== this.capture.current ||
      l.q.id !== q.id ||
      q.assessment_id !== this.capture.assessmentId ||
      this.ids.includes(trialId)
    )
      throw Error('Invalid live trial');
    const [{ row, form }] = await Promise.all([
      loadProfile(this.api, studentId),
      this.capture.flush(),
    ]);
    const f = row?.teacherVerified ? form : readForm(null);
    const link = linkFor(this.catalogue, q);
    const objectiveId = link?.objectiveId ?? null;
    const initial = supports(f, s).filter((a) => planFor(q, [a]).diff.length);
    const muted = initial.some((a) => a.type === 'MUTE_AUDIO');
    const voice = !muted && s.voiceNarration && f.narrationEnabled !== 'no';
    const language =
      f.narrationLanguage ||
      (f.instructionLanguage === 'ml' ? 'ml' : s.narrationLanguage);
    const music = f.musicPreference !== 'DISLIKES' && !muted;
    const now = iso();
    this.ids.push(trialId);
    const decision = this.engine.evaluate({
      session: {
        id: sessionId,
        config: {
          studentId,
          learningObjectiveIds: objectiveId ? [objectiveId] : [],
          mode: 'FORMAL_ASSESSMENT',
        },
        state: 'ACTIVE',
        currentTrialId: trialId,
        trialIds: [...this.ids],
        createdAt: this.started,
        startedAt: this.started,
        pausedAt: null,
        endedAt: null,
      },
      currentTrial: {
        id: trialId,
        studentId,
        sessionId,
        activityId: q.activity_id,
        objectiveId,
        phase: 'INDEPENDENT_PRACTICE',
        status: 'IN_PROGRESS',
        assistanceType: 'NONE',
        outcome: null,
        startedAt: now,
        pausedAt: null,
        endedAt: null,
      },
      studentPreferences: {
        instructionLanguage: f.instructionLanguage || s.language,
        narrationEnabled: voice,
        narrationLanguage: language,
        musicPreference: f.musicPreference,
        soundPreference: f.soundPreference,
        motionPreference: f.motionPreference,
        prefersTimerHidden: f.prefersTimerHidden === 'yes',
        preferredColours: [],
        preferredPictures: [],
        preferredSounds: [],
        preferredReinforcers: [],
        inputSupports: {
          largeTargets: f.largeTargets === 'yes',
          singleTapAlternative: f.singleTapAlternative === 'yes',
          extendedResponseTime: f.extendedResponseTime === 'yes',
        },
        promptSupports: {
          repeatInstructions: f.repeatInstructions === 'yes',
          visualDemonstration: f.visualDemonstration === 'yes',
        },
      },
      presentationSettings: {
        ...DEFAULT_PRESENTATION_SETTINGS,
        targetSize: initial.some((a) => a.type === 'INCREASE_TARGET_SIZE')
          ? 'LARGE'
          : 'STANDARD',
        audioOutput: muted ? 'MUTED' : 'ENABLED',
      },
      recentInteractions: this.events,
      trialHistory: this.trials,
      performanceHistory: this.records,
      now,
    });
    const d = decision.primaryDecision;
    const scope = objectiveId || q.activity_id;
    const choices = controlChoices.filter(
      (a) =>
        (voice || a.type !== 'REPEAT_INSTRUCTION') &&
        !initial.some((b) => a.type === b.type) &&
        planFor(q, [a]).diff.length &&
        (!this.scaffold(a) ||
          (this.counts.get(scope) || 0) <
            this.limits.maxScaffoldsPerObjectivePerSession),
    );
    const candidate = actionsForSettings(d.proposedConfiguration).find((a) =>
      choices.some((b) => b.type === a.type),
    );
    const cooled = (key: string) =>
      this.ids.length - (this.last.get(key) ?? -Infinity) >
      this.limits.ruleCooldownLevels;
    const timeSupport = choices.find(
      (a) => a.type === 'PROVIDE_EXTRA_TIME_OR_NO_TIMER',
    );
    const skips =
      this.recentSkips >=
      this.engine.getConfig().skippedActivities.consecutiveSkipsThreshold;
    const auto =
      !candidate &&
      skips &&
      timeSupport &&
      f.extendedResponseTime === 'yes' &&
      f.prefersTimerHidden !== 'no' &&
      this.auto < this.limits.maxAutoPerSession &&
      cooled(timeSupport.type) &&
      !this.declined.has(timeSupport.type);
    let automaticId: string | undefined;
    const applied: string[] = [];
    const actions = [...initial];
    if (auto && timeSupport) {
      actions.push(timeSupport);
      choices.splice(choices.indexOf(timeSupport), 1);
      this.auto++;
      this.last.set(timeSupport.type, this.ids.length);
      const id = uid();
      await this.api.saveDecision({
        decisionId: id,
        sessionId,
        studentId,
        trialId,
        objectiveId,
        ruleId: 'EXTENDED_TIME',
        ruleVersion: 'runner-1',
        priority: 0,
        timestamp: now,
        decisionStatus: 'APPLIED',
        recommendedAction: timeSupport.type,
        reason: 'Verified extra-time support after consecutive skips',
        evidence: { skips: this.recentSkips },
        previousConfiguration: initial,
        proposedConfiguration: actions,
      });
      applied.push(id);
      automaticId = id;
    }
    let suggestion: Adjustment | undefined;
    let reason = auto
      ? 'Extra time enabled after consecutive skips.'
      : d.decisionStatus === 'NO_ACTION'
        ? 'No additional recommendation for this activity.'
        : d.reason;
    if (
      !auto &&
      candidate &&
      cooled(d.ruleId) &&
      !this.declined.has(candidate.type)
    )
      suggestion = candidate;
    else if (!auto) {
      const wanted =
        skips && f.prefersTimerHidden !== 'no'
          ? 'PROVIDE_EXTRA_TIME_OR_NO_TIMER'
          : this.lastReplay && f.repeatInstructions !== 'no'
            ? 'REPEAT_INSTRUCTION'
            : f.visualDemonstration === 'yes'
              ? 'VISUAL_DEMONSTRATION'
              : undefined;
      suggestion = choices.find(
        (a) =>
          a.type === wanted && cooled(a.type) && !this.declined.has(a.type),
      );
      if (suggestion)
        reason =
          wanted === 'PROVIDE_EXTRA_TIME_OR_NO_TIMER'
            ? 'Two levels skipped. Offer more time or pause.'
            : wanted === 'REPEAT_INSTRUCTION'
              ? 'Replay was requested on the previous level. Keep the replay control visible?'
              : 'The reviewed profile requests an example.';
    }
    for (const item of decision.decisions) {
      const primary = item === d;
      const status =
        primary && item.changedVariables.length
          ? suggestion === candidate && candidate
            ? 'PROPOSED'
            : 'REJECTED'
          : item.decisionStatus;
      await this.api.saveDecision({
        ...item,
        decisionStatus: status,
        requiresTeacherApproval:
          status === 'PROPOSED' || item.requiresTeacherApproval,
        evidence: {
          ...item.evidence,
          runnerApplied: false,
          available: !!candidate,
        },
      });
    }
    const base = {
      sessionId,
      studentId,
      trialId,
      objectiveId,
      ruleVersion: 'runner-1',
      priority: 0,
      timestamp: now,
    };
    if (initial.length || row?.teacherVerified) {
      const id = uid();
      await this.api.saveDecision({
        ...base,
        decisionId: id,
        ruleId: 'PROFILE',
        recommendedAction: 'SESSION_DEFAULTS',
        reason: 'Verified preferences and app defaults',
        proposedConfiguration: { initial, voice, language, music },
        decisionStatus: 'APPLIED',
      });
      applied.push(id);
    }
    let proposalId: string | undefined;
    if (suggestion) {
      this.last.set(suggestion.type, this.ids.length);
      if (suggestion === candidate) {
        proposalId = d.decisionId;
        this.last.set(d.ruleId, this.ids.length);
      } else {
        proposalId = uid();
        await this.api.saveDecision({
          ...base,
          decisionId: proposalId,
          ruleId: 'SUPPORT_OFFER',
          recommendedAction: suggestion.type,
          reason,
          requiresTeacherApproval: true,
          decisionStatus: 'PROPOSED',
        });
      }
    }
    return {
      ...planFor(q, actions),
      automaticId,
      link,
      trialId,
      questionId: q.id,
      applied,
      voice,
      language,
      music,
      choices,
      suggestion,
      reason,
      decisionId: d.decisionId,
      proposalId,
      repeatVerified:
        !!row?.teacherVerified && f.repeatInstructions === 'yes',
    };
  }
  private scaffold(a: Adjustment) {
    return [
      'CHUNK_TASK',
      'VISUAL_DEMONSTRATION',
      'DIFFICULTY_LEVEL',
      'REDUCE_OPTIONS',
    ].includes(a.type);
  }
  async review(
    p: LivePlan,
    q: AssessmentQuestion,
    l: Level,
    teacherId: string,
    kind: 'APPROVED' | 'REJECTED' | 'OVERRIDE',
    reason: string,
    choice?: Adjustment,
  ): Promise<LivePlan> {
    if (
      l.trialId !== p.trialId ||
      this.reviewed.has(l.trialId) ||
      !teacherId ||
      !reason.trim() ||
      p.reviewed ||
      p.questionId !== q.id ||
      l !== this.capture.current ||
      l.paused ||
      l.closed ||
      !p.decisionId
    )
      throw Error('Invalid review');
    const a = kind === 'OVERRIDE' ? choice : p.suggestion;
    if (!a || !p.choices.some((x) => JSON.stringify(x) === JSON.stringify(a)))
      throw Error('Unavailable support');
    const replacing = kind === 'OVERRIDE' && !!p.automaticId;
    const retained = replacing
      ? p.actions.filter((x) => x.type !== 'PROVIDE_EXTRA_TIME_OR_NO_TIMER')
      : p.actions;
    const actions = kind === 'REJECTED' ? p.actions : [...retained, a];
    const plan = planFor(q, actions);
    const { studentId, sessionId, trialId } = l.meta;
    const id = uid(),
      timestamp = iso();
    const row: AdaptationDecisionRecord = {
      decisionId: id,
      sessionId,
      studentId,
      trialId,
      objectiveId: p.link?.objectiveId,
      ruleId: 'TEACHER',
      ruleVersion: 'runner-1',
      priority: 0,
      decisionStatus: kind === 'REJECTED' ? 'REJECTED' : 'APPLIED',
      recommendedAction: a.type,
      previousConfiguration: p.actions,
      proposedConfiguration: actions,
      reason: reason.trim(),
      evidence: {
        teacher_id: teacherId,
        kind,
        source: p.automaticId || p.proposalId || p.decisionId,
      },
      timestamp,
    };
    this.reviewed.add(l.trialId);
    await this.api.saveDecision(row);
    const source = p.automaticId || p.proposalId || p.decisionId;
    await this.api.saveDecisionOutcome({
      decisionId: source,
      outcomeStatus: kind,
      teacherId,
      reason: row.reason,
      resolvedAt: timestamp,
      dedupeKey: 'review:' + source,
      observedEffect: { resolutionId: id },
    });
    if (replacing) this.declined.add('PROVIDE_EXTRA_TIME_OR_NO_TIMER');
    if (kind !== 'APPROVED' && p.suggestion)
      this.declined.add(p.suggestion.type);
    if (p.proposalId === p.decisionId)
      this.engine.resolveDecision(
        source,
        kind === 'APPROVED' ? 'APPROVED' : 'REJECTED',
        { approvedBy: teacherId, reason },
      );
    if (kind !== 'REJECTED' && this.scaffold(a)) {
      const scope = p.link?.objectiveId || q.activity_id;
      this.counts.set(scope, (this.counts.get(scope) || 0) + 1);
    }
    return {
      ...p,
      ...plan,
      language:
        kind !== 'REJECTED' && a.type === 'MALAYALAM_FIRST' ? 'ml' : p.language,
      applied:
        kind === 'REJECTED'
          ? p.applied
          : [...p.applied.filter((x) => x !== p.automaticId), id],
      reviewed: kind,
      suggestion: undefined,
    };
  }
  async close(
    p: LivePlan,
    l: Level,
    assessment: Assessment,
    q: AssessmentQuestion,
    attempt: Attempt,
    skipped: boolean,
    replay: boolean,
    assistanceType: AssistanceType,
    priorAttempts: readonly Attempt[] = [],
  ) {
    this.recentSkips = skipped ? this.recentSkips + 1 : 0;
    this.lastReplay = replay;
    const { studentId, sessionId, trialId } = l.meta;
    if (replay)
      this.events.push({
        sessionId,
        studentId,
        trialId,
        eventId: uid(),
        activityId: q.activity_id,
        objectiveId: p.link?.objectiveId,
        timestamp: iso(),
        interactionType: 'INSTRUCTION_REPLAYED',
      });
    await this.capture.flush();
    if (!p.link) return;
    // Every saved retry attempt is separate evidence. An incorrect retry must
    // never be relabelled by the final correct attempt (or by a skip).
    const attempts = [
      ...priorAttempts.filter((a) => a && a.id !== attempt.id),
      attempt,
    ];
    for (const at of attempts) {
      const isFinal = at.id === attempt.id;
      const x: AssessmentEvidence = {
        ...p.link,
        sessionId,
        trialId,
        assessment,
        question: q,
        attempt: at,
        skipped: isFinal ? skipped : false,
        assistanceRequested: replay,
        assistanceType: p.flags.demonstration ? 'DEMONSTRATION' : assistanceType,
        appliedDecisionIds: p.applied,
      };
      const r = convertAttempt(this.catalogue, x);
      if (!r) continue;
      await this.performance.recordAttempt(x);
      this.records.push(r);
      this.trials.push({
        trialId,
        sessionId,
        objectiveId: r.objectiveId,
        activityId: q.activity_id,
        phase: 'INDEPENDENT_PRACTICE',
        outcome: r.outcome,
        assistanceType: r.assistanceType,
        recordedAt: r.recordedAt,
        firstAttemptCorrect:
          r.isFirstAttempt &&
          !replay &&
          r.assistanceType === 'NONE' &&
          r.outcome === 'CORRECT',
      });
    }
  }
}
