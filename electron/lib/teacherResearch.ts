import { v4 as uuid } from 'uuid';
import type { DB } from './db';
import type { ResearchExportOptions } from './adaptiveRepositoryTypes';
type Row = Record<string, unknown>;
const tokens = new Set(
  'HANDBOOK_PRACTICE PRACTICE ASSESSMENT LEARNING ACTIVE STARTING PAUSED COMPLETED CANCELLED IN_PROGRESS DEMONSTRATION GUIDED_PRACTICE INDEPENDENT_PRACTICE REAL_WORLD_OBSERVATION NONE VERBAL_PROMPT VISUAL_PROMPT DIRECT_ASSISTANCE CORRECT INCORRECT SKIPPED UNGRADED NO_RESPONSE Correct Retry Practised Skipped Independent With support Try later Introduced SESSION_STARTED SESSION_PAUSED SESSION_RESUMED SESSION_COMPLETED SESSION_CANCELLED TRIAL_STARTED TRIAL_COMPLETED LEVEL_PRESENTED INSTRUCTION_NARRATED INSTRUCTION_REPLAYED ASSISTANCE_REQUESTED HELP_REQUESTED ATTEMPT_STARTED ATTEMPT_COMPLETED OPTION_SELECTED PAIR_SELECTED ITEM_PLACED TEXT_ENTERED TARGET_SELECTED TARGET_MISSED ANSWER_SUBMITTED ANSWER_EVALUATED ACTIVITY_STARTED ACTIVITY_COMPLETED STOPPED PLAY_ACTION PRACTICE_RESPONSE TEACHER_OBSERVATION placed created retry reveal undo VISUAL AUDIO VIDEO PRESENTATION CONFIGURATION_CHANGE IMAGE SOUND NARRATION APPLIED OBSERVED UNSCORED REJECTED PROPOSED APPROVED OVERRIDE PENDING ACCEPTED PRACTICE_TWO PRACTICE_CLUE PRACTICE_SLOW two clue slow emerging developing secure INSUFFICIENT_DATA'.split(
    ' ',
  ),
);
tokens.add('With support');
tokens.add('Try later');
function token(value: unknown) {
  return typeof value === 'string' &&
    (tokens.has(value) || /^R[0-9]{3}$/.test(value))
    ? value
    : '';
}
const number = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : '';
function link(prefix: string) {
  const ids = new Map<string, string>();
  return (v: unknown) => {
    if (typeof v !== 'string' || !v) return '';
    if (!ids.has(v)) ids.set(v, prefix + (ids.size + 1));
    return ids.get(v)!;
  };
}
// Explicit projection at both renderer boundaries. Never pass through arbitrary fields.
export async function teacherResearch(
  db: DB,
  o: ResearchExportOptions,
  format: 'csv' | 'json',
) {
  if (
    !o ||
    !Array.isArray(o.studentIds) ||
    o.studentIds.length !== 1 ||
    typeof o.studentIds[0] !== 'string' ||
    !o.studentIds[0].trim() ||
    o.studentIds[0] !== o.studentIds[0].trim() ||
    o.consentConfirmed !== true ||
    o.includeStudentIds ||
    o.includeFreeText
  )
    throw Error('Select one learner and confirm permission.');
  if (
    typeof o.username !== 'string' ||
    typeof o.password !== 'string' ||
    !o.password ||
    !o.authorizedBy ||
    !(await db.verifyAdmin(o.authorizedBy,o.username,o.password))
  )
    throw Error('Admin verification failed.');
  const repo = db.getAdaptiveRepository(),
    student = o.studentIds[0];
  if (!repo.hasResearchConsent(student))
    throw Error('Active research export permission required.');
  const source = JSON.parse(
    repo.exportResearchJson({
      studentIds: [student],
      authorizedBy: o.authorizedBy,
      consentConfirmed: true,
      requireConsentRecords: true,
    }),
  ) as Record<string, Row[]>;
  const participant = 'P-' + uuid(),
    session = link('S'),
    trial = link('T'),
    decision = link('D'),
    objective = link('O'),
    activity = link('A');
  const rows = [];
  for (const kind of [
    'sessions',
    'activityTrials',
    'interactionEvents',
    'stimulusEvents',
    'performanceRecords',
    'adaptationDecisions',
    'adaptationOutcomes',
    'studentBaselines',
  ]) {
    for (const v of source[kind]) {
      const data = v.payload as Row | undefined;
      const lesson =
        v.activityId ??
        (Array.isArray(v.activityIds) ? v.activityIds[0] : undefined);
      rows.push({
        participant,
        kind,
        session: session(kind === 'sessions' ? v.id : v.sessionId),
        trial: trial(kind === 'activityTrials' ? v.id : v.trialId),
        decision: decision(v.decisionId ?? v.adaptationDecisionId),
        activity:
          typeof lesson === 'string' && /^M0[1-9]A0[1-5]$/.test(lesson)
            ? lesson
            : activity(lesson),
        objective:
          typeof v.objectiveId === 'string' &&
          /^M0[1-9]A0[1-5]-O[0-9]{2}$/.test(v.objectiveId)
            ? v.objectiveId
            : objective(v.objectiveId),
        category: token(
          v.eventType ??
            v.stimulusType ??
            v.ruleId ??
            v.mode ??
            v.phase ??
            v.band,
        ),
        outcome: token(
          v.outcome ??
            v.state ??
            v.outcomeStatus ??
            v.decisionStatus ??
            data?.result ??
            data?.action,
        ),
        assistance: token(v.assistanceType),
        attempt: number(v.attemptNumber),
        responseMs: number(data?.ms),
        replays: number(data?.replays),
        sampleSize: number(v.sampleSize),
        successRate: number(v.successRate),
      });
    }
  }
  if (!rows.length) throw Error('No eligible records.');
  if (format === 'json')
    return JSON.stringify({ schema: 'manovikas-teacher-v1', rows }, null, 2);
  return [
    Object.keys(rows[0]).join(','),
    ...rows.map((row) => Object.values(row).join(',')),
  ].join('\r\n');
}
