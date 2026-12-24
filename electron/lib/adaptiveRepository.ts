import type { AudioRow, ClipEvent } from './audioTypes';
import { v4 as uuidv4 } from 'uuid';
import type {
  ActivityTrialRecord,
  ActivityTrialRow,
  AdaptationDecisionRecord,
  AdaptationDecisionRow,
  AdaptationOutcomeRecord,
  AdaptationOutcomeRow,
  AdaptiveDatabase,
  AdaptiveRepositoryDependencies,
  AdaptiveRetentionPolicy,
  AdaptiveSqlValue,
  BatchWriteResult,
  ConsentRecordInput,
  ConsentRecordRow,
  DeletionResult,
  InteractionEventRecord,
  InteractionEventRow,
  LearningProfileRecord,
  LearningProfileRow,
  LearningSessionRecord,
  LearningSessionRow,
  ObjectiveHistory,
  PerformanceRecordInput,
  PerformanceRecordRow,
  ResearchExportOptions,
  RetentionResult,
  SaveResult,
  SchemaSummary,
  StimulusEventRecord,
  StimulusEventRow,
  StudentBaselineRecord,
  StudentBaselineRow,
  TeacherObservationRecord,
  TeacherObservationRow,
  VisionObservationInput,
  VisionObservationRow,
} from './adaptiveRepositoryTypes';

export type * from './adaptiveRepositoryTypes';

// ---------------------------------------------------------------------------
// SQL fragments and raw row shapes
// ---------------------------------------------------------------------------

const SESSION_SELECT = `
  s.id AS id,
  s.student_id AS studentId,
  s.assessment_id AS assessmentId,
  s.mode AS mode,
  s.state AS state,
  s.objective_ids_json AS objectiveIdsJson,
  s.activity_ids_json AS activityIdsJson,
  s.config_json AS configJson,
  s.current_trial_id AS currentTrialId,
  s.resume_state_json AS resumeStateJson,
  s.started_at AS startedAt,
  s.paused_at AS pausedAt,
  s.ended_at AS endedAt,
  s.last_heartbeat_at AS lastHeartbeatAt,
  s.created_at AS createdAt,
  s.updated_at AS updatedAt`;

const SESSION_COUNT_SELECT = `
  (SELECT COUNT(*) FROM activity_trials t WHERE t.session_id = s.id) AS trialCount,
  (SELECT COUNT(*) FROM interaction_events e WHERE e.session_id = s.id) AS eventCount,
  (SELECT COUNT(*) FROM adaptation_decisions d WHERE d.session_id = s.id) AS decisionCount,
  (SELECT COUNT(*) FROM performance_records p WHERE p.session_id = s.id) AS performanceCount`;

const TRIAL_SELECT = `
  t.id AS id,
  t.session_id AS sessionId,
  t.student_id AS studentId,
  t.activity_id AS activityId,
  t.objective_id AS objectiveId,
  t.phase AS phase,
  t.status AS status,
  t.assistance_type AS assistanceType,
  t.outcome AS outcome,
  t.first_attempt_correct AS firstAttemptCorrect,
  t.attempt_number AS attemptNumber,
  t.started_at AS startedAt,
  t.paused_at AS pausedAt,
  t.ended_at AS endedAt,
  t.metadata_json AS metadataJson,
  t.created_at AS createdAt,
  t.updated_at AS updatedAt`;

const INTERACTION_SELECT = `
  e.id AS id,
  e.student_id AS studentId,
  e.session_id AS sessionId,
  e.trial_id AS trialId,
  e.objective_id AS objectiveId,
  e.event_type AS eventType,
  e.payload_json AS payloadJson,
  e.effective_config_hash AS effectiveConfigHash,
  e.stimulus_id AS stimulusId,
  e.occurred_at AS occurredAt,
  e.recorded_at AS recordedAt,
  e.dedupe_key AS dedupeKey,
  e.source AS source`;

const STIMULUS_SELECT = `
  e.id AS id,
  e.student_id AS studentId,
  e.session_id AS sessionId,
  e.trial_id AS trialId,
  e.activity_id AS activityId,
  e.objective_id AS objectiveId,
  e.stimulus_type AS stimulusType,
  e.language AS language,
  e.content_json AS contentJson,
  e.adaptation_decision_id AS adaptationDecisionId,
  e.presented_at AS presentedAt,
  e.recorded_at AS recordedAt,
  e.dedupe_key AS dedupeKey`;

const PERFORMANCE_SELECT = `
  p.id AS id,
  p.student_id AS studentId,
  p.session_id AS sessionId,
  p.trial_id AS trialId,
  p.objective_id AS objectiveId,
  p.outcome AS outcome,
  p.assistance_type AS assistanceType,
  p.attempt_number AS attemptNumber,
  p.is_first_attempt AS isFirstAttempt,
  p.assistance_requested AS assistanceRequested,
  p.response_classification AS responseClassification,
  p.adaptation_decision_ids_json AS adaptationDecisionIdsJson,
  p.recorded_at AS recordedAt,
  p.created_at AS createdAt,
  p.dedupe_key AS dedupeKey`;

const DECISION_SELECT = `
  d.id AS decisionId,
  d.student_id AS studentId,
  d.session_id AS sessionId,
  d.trial_id AS trialId,
  d.objective_id AS objectiveId,
  d.rule_id AS ruleId,
  d.rule_version AS ruleVersion,
  d.priority AS priority,
  d.recommended_action AS recommendedAction,
  d.reason AS reason,
  d.evidence_json AS evidenceJson,
  d.previous_configuration_json AS previousConfigurationJson,
  d.proposed_configuration_json AS proposedConfigurationJson,
  d.changed_variables_json AS changedVariablesJson,
  d.requires_teacher_approval AS requiresTeacherApproval,
  d.status AS decisionStatus,
  d.evidence_key AS evidenceKey,
  d.decided_at AS timestamp,
  d.recorded_at AS recordedAt`;

const OUTCOME_SELECT = `
  o.id AS id,
  o.decision_id AS decisionId,
  o.outcome_status AS outcomeStatus,
  o.teacher_id AS teacherId,
  o.reason AS reason,
  o.observed_effect_json AS observedEffectJson,
  o.resolved_at AS resolvedAt,
  o.created_at AS createdAt,
  o.dedupe_key AS dedupeKey`;

const BASELINE_SELECT = `
  b.id AS id,
  b.student_id AS studentId,
  b.objective_id AS objectiveId,
  b.window_size AS windowSize,
  b.sample_size AS sampleSize,
  b.success_rate AS successRate,
  b.band AS band,
  b.computed_at AS computedAt,
  b.evidence_json AS evidenceJson,
  b.created_at AS createdAt,
  b.updated_at AS updatedAt`;

const PROFILE_SELECT = `
  p.student_id AS studentId,
  p.research_id AS researchId,
  p.communication_method AS communicationMethod,
  p.instruction_language AS instructionLanguage,
  p.narration_enabled AS narrationEnabled,
  p.narration_language AS narrationLanguage,
  p.preferences_json AS preferencesJson,
  p.accessibility_json AS accessibilityJson,
  p.teacher_verified AS teacherVerified,
  p.notes AS notes,
  p.created_at AS createdAt,
  p.updated_at AS updatedAt`;

const OBSERVATION_SELECT = `
  o.id AS id,
  o.student_id AS studentId,
  o.assessment_id AS assessmentId,
  o.assessment_question_id AS assessmentQuestionId,
  o.observation_type AS observationType,
  o.assistance_level AS assistanceLevel,
  o.notes AS notes,
  o.created_at AS createdAt`;

const VISION_OBSERVATION_SELECT = `
  v.id AS id,
  v.student_id AS studentId,
  v.session_id AS sessionId,
  v.trial_id AS trialId,
  v.activity_id AS activityId,
  v.research_participant_id AS researchParticipantId,
  v.stimulus_id AS stimulusId,
  v.window_start AS windowStart,
  v.window_end AS windowEnd,
  v.valid_sample_count AS validSampleCount,
  v.missing_sample_count AS missingSampleCount,
  v.mean_yaw AS meanYaw,
  v.mean_pitch AS meanPitch,
  v.mean_roll AS meanRoll,
  v.orientation_change AS orientationChange,
  v.movement_magnitude AS movementMagnitude,
  v.movement_frequency AS movementFrequency,
  v.relative_face_size_change AS relativeFaceSizeChange,
  v.tracking_quality AS trackingQuality,
  v.observation_status AS observationStatus,
  v.configuration_version AS configurationVersion,
  v.created_at AS createdAt,
  v.updated_at AS updatedAt,
  v.dedupe_key AS dedupeKey`;

const CONSENT_SELECT = `
  c.id AS id,
  c.student_id AS studentId,
  c.consent_type AS consentType,
  c.granted AS granted,
  c.granted_by AS grantedBy,
  c.granted_at AS grantedAt,
  c.expires_at AS expiresAt,
  c.withdrawn_at AS withdrawnAt,
  c.notes AS notes,
  c.created_at AS createdAt,
  c.dedupe_key AS dedupeKey`;

interface RawSessionRow {
  id: string;
  studentId: string;
  assessmentId: string | null;
  mode: string;
  state: string;
  objectiveIdsJson: string;
  activityIdsJson: string;
  configJson: string;
  currentTrialId: string | null;
  resumeStateJson: string | null;
  startedAt: string | null;
  pausedAt: string | null;
  endedAt: string | null;
  lastHeartbeatAt: string | null;
  createdAt: string;
  updatedAt: string;
  trialCount?: number | null;
  eventCount?: number | null;
  decisionCount?: number | null;
  performanceCount?: number | null;
}

interface RawTrialRow {
  id: string;
  sessionId: string;
  studentId: string;
  activityId: string | null;
  objectiveId: string | null;
  phase: string;
  status: string;
  assistanceType: string;
  outcome: string | null;
  firstAttemptCorrect: number | null;
  attemptNumber: number | null;
  startedAt: string;
  pausedAt: string | null;
  endedAt: string | null;
  metadataJson: string;
  createdAt: string;
  updatedAt: string;
}

interface RawInteractionRow {
  id: string;
  studentId: string;
  sessionId: string;
  trialId: string | null;
  objectiveId: string | null;
  eventType: string;
  payloadJson: string;
  effectiveConfigHash: string | null;
  stimulusId: string | null;
  occurredAt: string;
  recordedAt: string;
  dedupeKey: string | null;
  source: string | null;
}

interface RawStimulusRow {
  id: string;
  studentId: string;
  sessionId: string;
  trialId: string | null;
  activityId: string | null;
  objectiveId: string | null;
  stimulusType: string;
  language: string | null;
  contentJson: string;
  adaptationDecisionId: string | null;
  presentedAt: string;
  recordedAt: string;
  dedupeKey: string | null;
}

interface RawPerformanceRow {
  id: string;
  studentId: string;
  sessionId: string;
  trialId: string;
  objectiveId: string;
  outcome: string;
  assistanceType: string;
  attemptNumber: number;
  isFirstAttempt: number;
  assistanceRequested: number;
  responseClassification: string | null;
  adaptationDecisionIdsJson: string;
  recordedAt: string;
  createdAt: string;
  dedupeKey: string | null;
}

interface RawDecisionRow {
  decisionId: string;
  studentId: string;
  sessionId: string;
  trialId: string | null;
  objectiveId: string | null;
  ruleId: string;
  ruleVersion: string;
  priority: number;
  recommendedAction: string;
  reason: string;
  evidenceJson: string;
  previousConfigurationJson: string;
  proposedConfigurationJson: string;
  changedVariablesJson: string;
  requiresTeacherApproval: number;
  decisionStatus: string;
  evidenceKey: string | null;
  timestamp: string;
  recordedAt: string;
}

interface RawOutcomeRow {
  id: string;
  decisionId: string;
  outcomeStatus: string;
  teacherId: string | null;
  reason: string | null;
  observedEffectJson: string;
  resolvedAt: string;
  createdAt: string;
  dedupeKey: string | null;
}

interface RawBaselineRow {
  id: string;
  studentId: string;
  objectiveId: string;
  windowSize: number;
  sampleSize: number;
  successRate: number;
  band: string;
  computedAt: string;
  evidenceJson: string;
  createdAt: string;
  updatedAt: string;
}

interface RawProfileRow {
  studentId: string;
  researchId: string | null;
  communicationMethod: string;
  instructionLanguage: string;
  narrationEnabled: number | null;
  narrationLanguage: string | null;
  preferencesJson: string;
  accessibilityJson: string;
  teacherVerified: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface RawObservationRow {
  id: string;
  studentId: string | null;
  assessmentId: string;
  assessmentQuestionId: string | null;
  observationType: string;
  assistanceLevel: string;
  notes: string | null;
  createdAt: string;
}

interface RawVisionObservationRow {
  id: string;
  studentId: string;
  sessionId: string;
  trialId: string | null;
  activityId: string | null;
  researchParticipantId: string | null;
  stimulusId: string | null;
  windowStart: number;
  windowEnd: number;
  validSampleCount: number;
  missingSampleCount: number;
  meanYaw: number | null;
  meanPitch: number | null;
  meanRoll: number | null;
  orientationChange: number | null;
  movementMagnitude: number | null;
  movementFrequency: number | null;
  relativeFaceSizeChange: number | null;
  trackingQuality: string;
  observationStatus: string;
  configurationVersion: string | null;
  createdAt: string;
  updatedAt: string;
  dedupeKey: string | null;
}

interface RawConsentRow {
  id: string;
  studentId: string;
  consentType: string;
  granted: number;
  grantedBy: string | null;
  grantedAt: string;
  expiresAt: string | null;
  withdrawnAt: string | null;
  notes: string | null;
  createdAt: string;
  dedupeKey: string | null;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function jsonText(value: unknown): string {
  if (value === undefined) return 'null';
  try {
    return JSON.stringify(value) ?? 'null';
  } catch {
    return 'null';
  }
}

function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (text === null || text === undefined || text === '') return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function boolInt(value: boolean | undefined): number {
  return value ? 1 : 0;
}

function nullableBoolInt(value: boolean | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  return value ? 1 : 0;
}

function boolOrNull(value: number | null | undefined): boolean | null {
  if (value === null || value === undefined) return null;
  return Boolean(value);
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${field} is required.`);
  }
  return value;
}

function optionalText(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  return value;
}

function normalizeLimit(value: number | undefined, fallback: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(Math.trunc(value), max));
}

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildStudentFilter(
  column: string,
  studentIds?: readonly string[],
): { clause: string; params: AdaptiveSqlValue[] } {
  if (!studentIds) return { clause: '1=1', params: [] };
  if (studentIds.length === 0) return { clause: '1=0', params: [] };
  return {
    clause: `${column} IN (${studentIds.map(() => '?').join(', ')})`,
    params: [...studentIds],
  };
}

function appendTimeFilter(
  clauses: string[],
  params: AdaptiveSqlValue[],
  column: string,
  from?: string,
  to?: string,
): void {
  if (from) {
    clauses.push(`${column} >= ?`);
    params.push(from);
  }
  if (to) {
    clauses.push(`${column} <= ?`);
    params.push(to);
  }
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

// ---------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------

function mapProfile(row: RawProfileRow): LearningProfileRow {
  return {
    studentId: row.studentId,
    researchId: row.researchId ?? null,
    communicationMethod: row.communicationMethod,
    instructionLanguage: row.instructionLanguage,
    narrationEnabled: boolOrNull(row.narrationEnabled),
    narrationLanguage: row.narrationLanguage ?? null,
    preferences: parseJson<unknown>(row.preferencesJson, {}),
    accessibility: parseJson<unknown>(row.accessibilityJson, {}),
    teacherVerified: Boolean(row.teacherVerified),
    notes: row.notes ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapSession(row: RawSessionRow): LearningSessionRow {
  const result: LearningSessionRow = {
    id: row.id,
    studentId: row.studentId,
    assessmentId: row.assessmentId ?? null,
    mode: row.mode,
    state: row.state,
    objectiveIds: parseJson<readonly string[]>(row.objectiveIdsJson, []),
    activityIds: parseJson<readonly string[]>(row.activityIdsJson, []),
    config: parseJson<unknown>(row.configJson, null),
    currentTrialId: row.currentTrialId ?? null,
    resumeState: parseJson<unknown>(row.resumeStateJson, null),
    startedAt: row.startedAt ?? null,
    pausedAt: row.pausedAt ?? null,
    endedAt: row.endedAt ?? null,
    lastHeartbeatAt: row.lastHeartbeatAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (row.trialCount !== undefined && row.trialCount !== null) {
    return {
      ...result,
      trialCount: Number(row.trialCount),
      eventCount: Number(row.eventCount ?? 0),
      decisionCount: Number(row.decisionCount ?? 0),
      performanceCount: Number(row.performanceCount ?? 0),
    };
  }
  return result;
}

function mapTrial(row: RawTrialRow): ActivityTrialRow {
  return {
    id: row.id,
    sessionId: row.sessionId,
    studentId: row.studentId,
    activityId: row.activityId ?? null,
    objectiveId: row.objectiveId ?? null,
    phase: row.phase,
    status: row.status,
    assistanceType: row.assistanceType,
    outcome: row.outcome ?? null,
    firstAttemptCorrect: boolOrNull(row.firstAttemptCorrect),
    attemptNumber: row.attemptNumber === null ? null : Number(row.attemptNumber),
    startedAt: row.startedAt,
    pausedAt: row.pausedAt ?? null,
    endedAt: row.endedAt ?? null,
    metadata: parseJson<unknown>(row.metadataJson, {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapInteraction(row: RawInteractionRow): InteractionEventRow {
  return {
    id: row.id,
    studentId: row.studentId,
    sessionId: row.sessionId,
    trialId: row.trialId ?? null,
    objectiveId: row.objectiveId ?? null,
    eventType: row.eventType,
    payload: parseJson<unknown>(row.payloadJson, {}),
    effectiveConfigHash: row.effectiveConfigHash ?? null,
    stimulusId: row.stimulusId ?? null,
    occurredAt: row.occurredAt,
    recordedAt: row.recordedAt,
    dedupeKey: row.dedupeKey ?? null,
    source: row.source ?? null,
  };
}

function mapStimulus(row: RawStimulusRow): StimulusEventRow {
  return {
    id: row.id,
    studentId: row.studentId,
    sessionId: row.sessionId,
    trialId: row.trialId ?? null,
    activityId: row.activityId ?? null,
    objectiveId: row.objectiveId ?? null,
    stimulusType: row.stimulusType,
    language: row.language ?? null,
    content: parseJson<unknown>(row.contentJson, {}),
    adaptationDecisionId: row.adaptationDecisionId ?? null,
    presentedAt: row.presentedAt,
    recordedAt: row.recordedAt,
    dedupeKey: row.dedupeKey ?? null,
  };
}

function mapPerformance(row: RawPerformanceRow): PerformanceRecordRow {
  return {
    id: row.id,
    studentId: row.studentId,
    sessionId: row.sessionId,
    trialId: row.trialId,
    objectiveId: row.objectiveId,
    outcome: row.outcome,
    assistanceType: row.assistanceType,
    attemptNumber: Number(row.attemptNumber),
    isFirstAttempt: Boolean(row.isFirstAttempt),
    assistanceRequested: Boolean(row.assistanceRequested),
    responseClassification: row.responseClassification ?? null,
    adaptationDecisionIds: parseJson<readonly string[]>(
      row.adaptationDecisionIdsJson,
      [],
    ),
    recordedAt: row.recordedAt,
    createdAt: row.createdAt,
    dedupeKey: row.dedupeKey ?? null,
  };
}

function mapDecision(row: RawDecisionRow): AdaptationDecisionRow {
  return {
    decisionId: row.decisionId,
    studentId: row.studentId,
    sessionId: row.sessionId,
    trialId: row.trialId ?? null,
    objectiveId: row.objectiveId ?? null,
    ruleId: row.ruleId,
    ruleVersion: row.ruleVersion,
    priority: Number(row.priority),
    recommendedAction: row.recommendedAction,
    reason: row.reason,
    evidence: parseJson<unknown>(row.evidenceJson, {}),
    previousConfiguration: parseJson<unknown>(row.previousConfigurationJson, {}),
    proposedConfiguration: parseJson<unknown>(row.proposedConfigurationJson, {}),
    changedVariables: parseJson<readonly string[]>(row.changedVariablesJson, []),
    requiresTeacherApproval: Boolean(row.requiresTeacherApproval),
    decisionStatus: row.decisionStatus,
    evidenceKey: row.evidenceKey ?? null,
    timestamp: row.timestamp,
    recordedAt: row.recordedAt,
  };
}

function mapOutcome(row: RawOutcomeRow): AdaptationOutcomeRow {
  return {
    id: row.id,
    decisionId: row.decisionId,
    outcomeStatus: row.outcomeStatus,
    teacherId: row.teacherId ?? null,
    reason: row.reason ?? null,
    observedEffect: parseJson<unknown>(row.observedEffectJson, null),
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
    dedupeKey: row.dedupeKey ?? null,
  };
}

function mapBaseline(row: RawBaselineRow): StudentBaselineRow {
  return {
    id: row.id,
    studentId: row.studentId,
    objectiveId: row.objectiveId,
    windowSize: Number(row.windowSize),
    sampleSize: Number(row.sampleSize),
    successRate: Number(row.successRate),
    band: row.band,
    computedAt: row.computedAt,
    evidence: parseJson<unknown>(row.evidenceJson, []),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapObservation(row: RawObservationRow): TeacherObservationRow {
  return {
    id: row.id,
    studentId: row.studentId ?? null,
    assessmentId: row.assessmentId,
    assessmentQuestionId: row.assessmentQuestionId ?? null,
    observationType: row.observationType ?? '',
    assistanceLevel: row.assistanceLevel ?? '',
    notes: row.notes ?? null,
    createdAt: row.createdAt,
  };
}

function mapVisionObservation(row: RawVisionObservationRow): VisionObservationRow {
  return {
    id: row.id,
    studentId: row.studentId,
    sessionId: row.sessionId,
    trialId: row.trialId ?? null,
    activityId: row.activityId ?? null,
    researchParticipantId: row.researchParticipantId ?? null,
    stimulusId: row.stimulusId ?? null,
    windowStart: row.windowStart,
    windowEnd: row.windowEnd,
    validSampleCount: row.validSampleCount,
    missingSampleCount: row.missingSampleCount,
    meanYaw: row.meanYaw,
    meanPitch: row.meanPitch,
    meanRoll: row.meanRoll,
    orientationChange: row.orientationChange,
    movementMagnitude: row.movementMagnitude,
    movementFrequency: row.movementFrequency,
    relativeFaceSizeChange: row.relativeFaceSizeChange,
    trackingQuality: row.trackingQuality as VisionObservationRow['trackingQuality'],
    observationStatus: row.observationStatus as VisionObservationRow['observationStatus'],
    configurationVersion: row.configurationVersion,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    dedupeKey: row.dedupeKey,
  };
}

function mapConsent(row: RawConsentRow): ConsentRecordRow {
  return {
    id: row.id,
    studentId: row.studentId,
    consentType: row.consentType,
    granted: Boolean(row.granted),
    grantedBy: row.grantedBy ?? null,
    grantedAt: row.grantedAt,
    expiresAt: row.expiresAt ?? null,
    withdrawnAt: row.withdrawnAt ?? null,
    notes: row.notes ?? null,
    createdAt: row.createdAt,
    dedupeKey: row.dedupeKey ?? null,
  };
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

export class AdaptiveRepository {
  private readonly db: AdaptiveDatabase;
  private readonly utcNow: () => string;
  private readonly generateId: () => string;

  constructor(
    db: AdaptiveDatabase,
    dependencies: AdaptiveRepositoryDependencies = {},
  ) {
    this.db = db;
    this.utcNow = dependencies.utcNow ?? (() => new Date().toISOString());
    this.generateId = dependencies.generateId ?? (() => uuidv4());
  }

  private nowIso(): string {
    return this.utcNow();
  }

  private newId(prefix?: string): string {
    return prefix ? `${prefix}_${this.generateId()}` : this.generateId();
  }

  private ensureStudentExists(studentId: string): void {
    requireText(studentId, 'studentId');
    const row = this.db.get<{ id: string }>(
      'SELECT id FROM students WHERE id = ?',
      [studentId],
    );
    if (!row) throw new Error(`Student not found: ${studentId}`);
  }

  private ensureSessionForStudent(sessionId: string, studentId: string): void {
    requireText(sessionId, 'sessionId');
    requireText(studentId, 'studentId');
    const row = this.db.get<{ studentId: string }>(
      'SELECT student_id AS studentId FROM learning_sessions WHERE id = ?',
      [sessionId],
    );
    if (!row) throw new Error(`Learning session not found: ${sessionId}`);
    if (row.studentId !== studentId) {
      throw new Error(
        `Learning session ${sessionId} does not belong to student ${studentId}.`,
      );
    }
  }

  private ensureTrialForSession(
    trialId: string,
    sessionId: string,
    studentId: string,
  ): void {
    requireText(trialId, 'trialId');
    const row = this.db.get<{ sessionId: string; studentId: string }>(
      'SELECT session_id AS sessionId, student_id AS studentId FROM activity_trials WHERE id = ?',
      [trialId],
    );
    if (!row) throw new Error(`Activity trial not found: ${trialId}`);
    if (row.sessionId !== sessionId || row.studentId !== studentId) {
      throw new Error(
        `Activity trial ${trialId} does not belong to session ${sessionId}.`,
      );
    }
  }

  private ensureAssessmentExists(assessmentId: string): void {
    requireText(assessmentId, 'assessmentId');
    const row = this.db.get<{ id: string }>(
      'SELECT id FROM assessments WHERE id = ?',
      [assessmentId],
    );
    if (!row) throw new Error(`Assessment not found: ${assessmentId}`);
  }

  private ensureDecisionExists(decisionId: string): void {
    requireText(decisionId, 'decisionId');
    const row = this.db.get<{ id: string }>(
      'SELECT id FROM adaptation_decisions WHERE id = ?',
      [decisionId],
    );
    if (!row) throw new Error(`Adaptation decision not found: ${decisionId}`);
  }

  // -------------------------------------------------------------------------
  // Schema diagnostics
  // -------------------------------------------------------------------------

  getSchemaSummary(): SchemaSummary {
    const rows = this.db.all<{ name: string; type: string }>(
      `SELECT name, type FROM sqlite_master
       WHERE type IN ('table', 'view', 'index') AND name NOT LIKE 'sqlite_%'
       ORDER BY name`,
      [],
    );
    return {
      tables: rows.filter((r) => r.type === 'table').map((r) => r.name),
      views: rows.filter((r) => r.type === 'view').map((r) => r.name),
      indexes: rows.filter((r) => r.type === 'index').map((r) => r.name),
    };
  }

  // -------------------------------------------------------------------------
  // Learning profiles
  // -------------------------------------------------------------------------

  saveLearningProfile(record: LearningProfileRecord): LearningProfileRow {
    const studentId = requireText(record.studentId, 'studentId');
    this.ensureStudentExists(studentId);
    const now = this.nowIso();
    const existing = this.getLearningProfile(studentId);
    const researchId =
      optionalText(record.researchId) ??
      existing?.researchId ??
      `R-${this.generateId().replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase()}`;
    this.db.transaction(() => {
      this.db.run(
        `INSERT INTO learning_profiles (
          student_id, research_id, communication_method, instruction_language,
          narration_enabled, narration_language, preferences_json,
          accessibility_json, teacher_verified, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(student_id) DO UPDATE SET
          research_id = excluded.research_id,
          communication_method = excluded.communication_method,
          instruction_language = excluded.instruction_language,
          narration_enabled = excluded.narration_enabled,
          narration_language = excluded.narration_language,
          preferences_json = excluded.preferences_json,
          accessibility_json = excluded.accessibility_json,
          teacher_verified = excluded.teacher_verified,
          notes = excluded.notes,
          updated_at = excluded.updated_at`,
        [
          studentId,
          researchId,
          record.communicationMethod ?? 'UNSPECIFIED',
          record.instructionLanguage ?? 'both',
          nullableBoolInt(record.narrationEnabled),
          record.narrationLanguage ?? null,
          jsonText(record.preferences ?? {}),
          jsonText(record.accessibility ?? {}),
          boolInt(record.teacherVerified),
          record.notes ?? null,
          now,
          now,
        ],
      );
    });
    const saved = this.getLearningProfile(studentId);
    if (!saved) throw new Error('Learning profile could not be saved.');
    return saved;
  }

  getLearningProfile(studentId: string): LearningProfileRow | null {
    requireText(studentId, 'studentId');
    const row = this.db.get<RawProfileRow>(
      `SELECT ${PROFILE_SELECT} FROM learning_profiles p WHERE p.student_id = ?`,
      [studentId],
    );
    return row ? mapProfile(row) : null;
  }

  ensureResearchId(studentId: string): string {
    const existing = this.getLearningProfile(studentId);
    if (existing?.researchId) return existing.researchId;
    const saved = this.saveLearningProfile({ studentId });
    if (!saved.researchId) throw new Error('Research id could not be generated.');
    return saved.researchId;
  }

  // -------------------------------------------------------------------------
  // Sessions and trials
  // -------------------------------------------------------------------------

  saveSession(record: LearningSessionRecord): LearningSessionRow {
    const id = requireText(record.id, 'session id');
    const studentId = requireText(record.studentId, 'studentId');
    const mode = requireText(record.mode, 'mode');
    const state = requireText(record.state, 'state');
    const now = this.nowIso();
    const createdAt = record.createdAt ?? now;
    const updatedAt = record.updatedAt ?? now;
    const heartbeat = record.lastHeartbeatAt ?? now;
    this.db.transaction(() => {
      this.ensureStudentExists(studentId);
      if (record.assessmentId) this.ensureAssessmentExists(record.assessmentId);
      this.db.run(
        `INSERT INTO learning_sessions (
          id, student_id, assessment_id, mode, state, objective_ids_json,
          activity_ids_json, config_json, current_trial_id, resume_state_json,
          started_at, paused_at, ended_at, last_heartbeat_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          student_id = excluded.student_id,
          assessment_id = excluded.assessment_id,
          mode = excluded.mode,
          state = excluded.state,
          objective_ids_json = excluded.objective_ids_json,
          activity_ids_json = excluded.activity_ids_json,
          config_json = excluded.config_json,
          current_trial_id = excluded.current_trial_id,
          resume_state_json = excluded.resume_state_json,
          started_at = excluded.started_at,
          paused_at = excluded.paused_at,
          ended_at = excluded.ended_at,
          last_heartbeat_at = excluded.last_heartbeat_at,
          updated_at = excluded.updated_at`,
        [
          id,
          studentId,
          record.assessmentId ?? null,
          mode,
          state,
          jsonText(record.objectiveIds ?? []),
          jsonText(record.activityIds ?? []),
          jsonText(record.config ?? {}),
          record.currentTrialId ?? null,
          jsonText(record.resumeState ?? null),
          record.startedAt ?? null,
          record.pausedAt ?? null,
          record.endedAt ?? null,
          heartbeat,
          createdAt,
          updatedAt,
        ],
      );
    });
    const saved = this.getSession(id);
    if (!saved) throw new Error('Learning session could not be saved.');
    return saved;
  }

  getSession(sessionId: string): LearningSessionRow | null {
    requireText(sessionId, 'sessionId');
    const row = this.db.get<RawSessionRow>(
      `SELECT ${SESSION_SELECT} FROM learning_sessions s WHERE s.id = ?`,
      [sessionId],
    );
    return row ? mapSession(row) : null;
  }

  saveTrial(record: ActivityTrialRecord): ActivityTrialRow {
    const id = requireText(record.id, 'trial id');
    const sessionId = requireText(record.sessionId, 'sessionId');
    const studentId = requireText(record.studentId, 'studentId');
    const phase = requireText(record.phase, 'phase');
    const status = requireText(record.status, 'status');
    const startedAt = requireText(record.startedAt, 'startedAt');
    const now = this.nowIso();
    this.db.transaction(() => {
      this.ensureSessionForStudent(sessionId, studentId);
      this.db.run(
        `INSERT INTO activity_trials (
          id, session_id, student_id, activity_id, objective_id, phase, status,
          assistance_type, outcome, first_attempt_correct, attempt_number,
          started_at, paused_at, ended_at, metadata_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          session_id = excluded.session_id,
          student_id = excluded.student_id,
          activity_id = excluded.activity_id,
          objective_id = excluded.objective_id,
          phase = excluded.phase,
          status = excluded.status,
          assistance_type = excluded.assistance_type,
          outcome = excluded.outcome,
          first_attempt_correct = excluded.first_attempt_correct,
          attempt_number = excluded.attempt_number,
          started_at = excluded.started_at,
          paused_at = excluded.paused_at,
          ended_at = excluded.ended_at,
          metadata_json = excluded.metadata_json,
          updated_at = excluded.updated_at`,
        [
          id,
          sessionId,
          studentId,
          record.activityId ?? null,
          record.objectiveId ?? null,
          phase,
          status,
          record.assistanceType ?? 'NONE',
          record.outcome ?? null,
          nullableBoolInt(record.firstAttemptCorrect),
          record.attemptNumber ?? null,
          startedAt,
          record.pausedAt ?? null,
          record.endedAt ?? null,
          jsonText(record.metadata ?? {}),
          now,
          now,
        ],
      );
      this.db.run(
        'UPDATE learning_sessions SET last_heartbeat_at = ?, updated_at = ? WHERE id = ?',
        [now, now, sessionId],
      );
    });
    const saved = this.getTrial(id);
    if (!saved) throw new Error('Activity trial could not be saved.');
    return saved;
  }

  getTrial(trialId: string): ActivityTrialRow | null {
    requireText(trialId, 'trialId');
    const row = this.db.get<RawTrialRow>(
      `SELECT ${TRIAL_SELECT} FROM activity_trials t WHERE t.id = ?`,
      [trialId],
    );
    return row ? mapTrial(row) : null;
  }

  getSessionHistory(studentId: string, limit = 50): LearningSessionRow[] {
    requireText(studentId, 'studentId');
    const safeLimit = normalizeLimit(limit, 50, 500);
    const rows = this.db.all<RawSessionRow>(
      `SELECT ${SESSION_SELECT}, ${SESSION_COUNT_SELECT}
       FROM learning_sessions s
       WHERE s.student_id = ?
       ORDER BY COALESCE(s.started_at, s.created_at) DESC, s.created_at DESC
       LIMIT ?`,
      [studentId, safeLimit],
    );
    return rows.map(mapSession);
  }

  getRecoverableSession(studentId?: string): LearningSessionRow | null {
    const sessions = this.listRecoverableSessions(studentId);
    return sessions.length > 0 ? (sessions[0] ?? null) : null;
  }

  listRecoverableSessions(studentId?: string): LearningSessionRow[] {
    const params: AdaptiveSqlValue[] = [];
    let where = `s.state IN ('STARTING', 'ACTIVE', 'PAUSED')`;
    if (studentId) {
      where += ' AND s.student_id = ?';
      params.push(requireText(studentId, 'studentId'));
    }
    const rows = this.db.all<RawSessionRow>(
      `SELECT ${SESSION_SELECT}, ${SESSION_COUNT_SELECT}
       FROM learning_sessions s
       WHERE ${where}
       ORDER BY COALESCE(s.last_heartbeat_at, s.updated_at) DESC`,
      params,
    );
    return rows.map(mapSession);
  }

  // -------------------------------------------------------------------------
  // Event batches (append-only, deduplicated, transactional)
  // -------------------------------------------------------------------------

  private touchSession(sessionId: string, now: string): void {
    this.db.run(
      'UPDATE learning_sessions SET last_heartbeat_at = ?, updated_at = ? WHERE id = ?',
      [now, now, sessionId],
    );
  }

  saveInteractionEvents(
    events: readonly InteractionEventRecord[],
  ): BatchWriteResult {
    if (events.length === 0) {
      return { requested: 0, inserted: 0, skipped: 0 };
    }
    let inserted = 0;
    const now = this.nowIso();
    this.db.transaction(() => {
      const checkedSessions = new Set<string>();
      const touchedSessions = new Set<string>();
      for (const event of events) {
        const id = optionalText(event.id) ?? this.generateId();
        const studentId = requireText(event.studentId, 'studentId');
        const sessionId = requireText(event.sessionId, 'sessionId');
        const eventType = requireText(event.eventType, 'eventType');
        const occurredAt = requireText(event.occurredAt, 'occurredAt');
        const cacheKey = `${sessionId}\u0000${studentId}`;
        if (!checkedSessions.has(cacheKey)) {
          this.ensureSessionForStudent(sessionId, studentId);
          checkedSessions.add(cacheKey);
        }
        const changed = this.db.run(
          `INSERT OR IGNORE INTO interaction_events (
            id, student_id, session_id, trial_id, objective_id, event_type,
            payload_json, effective_config_hash, stimulus_id, occurred_at,
            recorded_at, dedupe_key, source
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            studentId,
            sessionId,
            event.trialId ?? null,
            event.objectiveId ?? null,
            eventType,
            jsonText(event.payload ?? {}),
            event.effectiveConfigHash ?? null,
            event.stimulusId ?? null,
            occurredAt,
            event.recordedAt ?? now,
            optionalText(event.dedupeKey),
            event.source ?? null,
          ],
        );
        if (changed > 0) inserted += 1;
        touchedSessions.add(sessionId);
      }
      for (const sessionId of touchedSessions) {
        this.touchSession(sessionId, now);
      }
    });
    return {
      requested: events.length,
      inserted,
      skipped: events.length - inserted,
    };
  }

  listInteractionEvents(sessionId: string, limit = 1000): InteractionEventRow[] {
    requireText(sessionId, 'sessionId');
    const safeLimit = normalizeLimit(limit, 1000, 5000);
    const rows = this.db.all<RawInteractionRow>(
      `SELECT ${INTERACTION_SELECT} FROM interaction_events e
       WHERE e.session_id = ?
       ORDER BY e.occurred_at ASC, e.recorded_at ASC
       LIMIT ?`,
      [sessionId, safeLimit],
    );
    return rows.map(mapInteraction);
  }

  saveStimulusEvents(
    events: readonly StimulusEventRecord[],
  ): BatchWriteResult {
    if (events.length === 0) {
      return { requested: 0, inserted: 0, skipped: 0 };
    }
    let inserted = 0;
    const now = this.nowIso();
    this.db.transaction(() => {
      const checkedSessions = new Set<string>();
      const touchedSessions = new Set<string>();
      for (const event of events) {
        const id = optionalText(event.id) ?? this.generateId();
        const studentId = requireText(event.studentId, 'studentId');
        const sessionId = requireText(event.sessionId, 'sessionId');
        const stimulusType = requireText(event.stimulusType, 'stimulusType');
        const presentedAt = requireText(event.presentedAt, 'presentedAt');
        const cacheKey = `${sessionId}\u0000${studentId}`;
        if (!checkedSessions.has(cacheKey)) {
          this.ensureSessionForStudent(sessionId, studentId);
          checkedSessions.add(cacheKey);
        }
        const changed = this.db.run(
          `INSERT OR IGNORE INTO stimulus_events (
            id, student_id, session_id, trial_id, activity_id, objective_id,
            stimulus_type, language, content_json, adaptation_decision_id,
            presented_at, recorded_at, dedupe_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            studentId,
            sessionId,
            event.trialId ?? null,
            event.activityId ?? null,
            event.objectiveId ?? null,
            stimulusType,
            event.language ?? null,
            jsonText(event.content ?? {}),
            event.adaptationDecisionId ?? null,
            presentedAt,
            event.recordedAt ?? now,
            optionalText(event.dedupeKey),
          ],
        );
        if (changed > 0) inserted += 1;
        touchedSessions.add(sessionId);
      }
      for (const sessionId of touchedSessions) {
        this.touchSession(sessionId, now);
      }
    });
    return {
      requested: events.length,
      inserted,
      skipped: events.length - inserted,
    };
  }

  listStimulusEvents(sessionId: string, limit = 1000): StimulusEventRow[] {
    requireText(sessionId, 'sessionId');
    const safeLimit = normalizeLimit(limit, 1000, 5000);
    const rows = this.db.all<RawStimulusRow>(
      `SELECT ${STIMULUS_SELECT} FROM stimulus_events e
       WHERE e.session_id = ?
       ORDER BY e.presented_at ASC, e.recorded_at ASC
       LIMIT ?`,
      [sessionId, safeLimit],
    );
    return rows.map(mapStimulus);
  }

  // -------------------------------------------------------------------------
  // Performance records
  // -------------------------------------------------------------------------

  getPerformanceRecord(id: string): PerformanceRecordRow | null {
    requireText(id, 'performance record id');
    const row = this.db.get<RawPerformanceRow>(
      `SELECT ${PERFORMANCE_SELECT} FROM performance_records p WHERE p.id = ?`,
      [id],
    );
    return row ? mapPerformance(row) : null;
  }

  private findPerformanceRecord(
    sessionId: string,
    trialId: string,
    objectiveId: string,
    attemptNumber: number,
  ): PerformanceRecordRow | null {
    const row = this.db.get<RawPerformanceRow>(
      `SELECT ${PERFORMANCE_SELECT} FROM performance_records p
       WHERE p.session_id = ? AND p.trial_id = ? AND p.objective_id = ?
         AND p.attempt_number = ?
       LIMIT 1`,
      [sessionId, trialId, objectiveId, attemptNumber],
    );
    return row ? mapPerformance(row) : null;
  }

  private insertPerformanceRecord(
    record: PerformanceRecordInput,
    checkedSessions: Set<string>,
    checkedTrials: Set<string>,
    touchedSessions: Set<string>,
  ): number {
    const id = optionalText(record.id) ?? this.generateId();
    const studentId = requireText(record.studentId, 'studentId');
    const sessionId = requireText(record.sessionId, 'sessionId');
    const trialId = requireText(record.trialId, 'trialId');
    const objectiveId = requireText(record.objectiveId, 'objectiveId');
    const outcome = requireText(record.outcome, 'outcome');
    const assistanceType = requireText(record.assistanceType, 'assistanceType');
    const recordedAt = requireText(record.recordedAt, 'recordedAt');
    const attemptNumber = Number(record.attemptNumber);
    if (!Number.isInteger(attemptNumber) || attemptNumber < 1) {
      throw new Error('attemptNumber must be a positive integer.');
    }
    const sessionKey = `${sessionId}\u0000${studentId}`;
    if (!checkedSessions.has(sessionKey)) {
      this.ensureSessionForStudent(sessionId, studentId);
      checkedSessions.add(sessionKey);
    }
    const trialKey = `${trialId}\u0000${sessionId}\u0000${studentId}`;
    if (!checkedTrials.has(trialKey)) {
      this.ensureTrialForSession(trialId, sessionId, studentId);
      checkedTrials.add(trialKey);
    }
    const now = this.nowIso();
    const changed = this.db.run(
      `INSERT OR IGNORE INTO performance_records (
        id, student_id, session_id, trial_id, objective_id, outcome,
        assistance_type, attempt_number, is_first_attempt,
        assistance_requested, response_classification,
        adaptation_decision_ids_json, recorded_at, created_at, dedupe_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        studentId,
        sessionId,
        trialId,
        objectiveId,
        outcome,
        assistanceType,
        attemptNumber,
        boolInt(record.isFirstAttempt),
        boolInt(record.assistanceRequested),
        record.responseClassification ?? null,
        jsonText(record.adaptationDecisionIds ?? []),
        recordedAt,
        now,
        optionalText(record.dedupeKey),
      ],
    );
    if (changed > 0) touchedSessions.add(sessionId);
    return changed;
  }

  savePerformanceRecord(
    record: PerformanceRecordInput,
  ): SaveResult<PerformanceRecordRow> {
    const id = optionalText(record.id) ?? this.generateId();
    let inserted = false;
    this.db.transaction(() => {
      const changed = this.insertPerformanceRecord(
        { ...record, id },
        new Set<string>(),
        new Set<string>(),
        new Set<string>(),
      );
      inserted = changed > 0;
      const sessionId = requireText(record.sessionId, 'sessionId');
      this.touchSession(sessionId, this.nowIso());
    });
    const saved = inserted
      ? this.getPerformanceRecord(id)
      : this.findPerformanceRecord(
          requireText(record.sessionId, 'sessionId'),
          requireText(record.trialId, 'trialId'),
          requireText(record.objectiveId, 'objectiveId'),
          Number(record.attemptNumber),
        );
    return { inserted, record: saved };
  }

  savePerformanceRecords(
    records: readonly PerformanceRecordInput[],
  ): BatchWriteResult {
    if (records.length === 0) {
      return { requested: 0, inserted: 0, skipped: 0 };
    }
    let inserted = 0;
    const now = this.nowIso();
    this.db.transaction(() => {
      const checkedSessions = new Set<string>();
      const checkedTrials = new Set<string>();
      const touchedSessions = new Set<string>();
      for (const record of records) {
        inserted += this.insertPerformanceRecord(
          record,
          checkedSessions,
          checkedTrials,
          touchedSessions,
        ) > 0
          ? 1
          : 0;
      }
      for (const sessionId of touchedSessions) {
        this.touchSession(sessionId, now);
      }
    });
    return {
      requested: records.length,
      inserted,
      skipped: records.length - inserted,
    };
  }

  // -------------------------------------------------------------------------
  // Adaptation decisions and outcomes
  // -------------------------------------------------------------------------

  getDecision(decisionId: string): AdaptationDecisionRow | null {
    requireText(decisionId, 'decisionId');
    const row = this.db.get<RawDecisionRow>(
      `SELECT ${DECISION_SELECT} FROM adaptation_decisions d WHERE d.id = ?`,
      [decisionId],
    );
    return row ? mapDecision(row) : null;
  }

  saveDecision(
    record: AdaptationDecisionRecord,
  ): SaveResult<AdaptationDecisionRow> {
    const decisionId = requireText(record.decisionId, 'decisionId');
    const studentId = requireText(record.studentId, 'studentId');
    const sessionId = requireText(record.sessionId, 'sessionId');
    const ruleId = requireText(record.ruleId, 'ruleId');
    const ruleVersion = requireText(record.ruleVersion, 'ruleVersion');
    const recommendedAction = requireText(
      record.recommendedAction,
      'recommendedAction',
    );
    const reason = requireText(record.reason, 'reason');
    const decisionStatus = requireText(record.decisionStatus, 'decisionStatus');
    const timestamp = requireText(record.timestamp, 'timestamp');
    const now = this.nowIso();
    let inserted = false;
    this.db.transaction(() => {
      this.ensureSessionForStudent(sessionId, studentId);
      const changed = this.db.run(
        `INSERT OR IGNORE INTO adaptation_decisions (
          id, student_id, session_id, trial_id, objective_id, rule_id,
          rule_version, priority, recommended_action, reason, evidence_json,
          previous_configuration_json, proposed_configuration_json,
          changed_variables_json, requires_teacher_approval, status,
          evidence_key, decided_at, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          decisionId,
          studentId,
          sessionId,
          record.trialId ?? null,
          record.objectiveId ?? null,
          ruleId,
          ruleVersion,
          Number(record.priority) || 0,
          recommendedAction,
          reason,
          jsonText(record.evidence ?? {}),
          jsonText(record.previousConfiguration ?? {}),
          jsonText(record.proposedConfiguration ?? {}),
          jsonText(record.changedVariables ?? []),
          boolInt(record.requiresTeacherApproval),
          decisionStatus,
          optionalText(record.evidenceKey),
          timestamp,
          record.recordedAt ?? now,
        ],
      );
      inserted = changed > 0;
      this.touchSession(sessionId, now);
    });
    return { inserted, record: this.getDecision(decisionId) };
  }

  listDecisions(sessionId: string, limit = 500): AdaptationDecisionRow[] {
    requireText(sessionId, 'sessionId');
    const safeLimit = normalizeLimit(limit, 500, 2000);
    const rows = this.db.all<RawDecisionRow>(
      `SELECT ${DECISION_SELECT} FROM adaptation_decisions d
       WHERE d.session_id = ?
       ORDER BY d.decided_at DESC, d.recorded_at DESC
       LIMIT ?`,
      [sessionId, safeLimit],
    );
    return rows.map(mapDecision);
  }

  private findDecisionOutcome(
    decisionId: string,
    outcomeStatus: string,
  ): AdaptationOutcomeRow | null {
    const row = this.db.get<RawOutcomeRow>(
      `SELECT ${OUTCOME_SELECT} FROM adaptation_outcomes o
       WHERE o.decision_id = ? AND o.outcome_status = ?
       LIMIT 1`,
      [decisionId, outcomeStatus],
    );
    return row ? mapOutcome(row) : null;
  }

  saveDecisionOutcome(
    record: AdaptationOutcomeRecord,
  ): SaveResult<AdaptationOutcomeRow> {
    const decisionId = requireText(record.decisionId, 'decisionId');
    const outcomeStatus = requireText(record.outcomeStatus, 'outcomeStatus');
    const id = optionalText(record.id) ?? this.generateId();
    const now = this.nowIso();
    const resolvedAt = record.resolvedAt ?? now;
    let inserted = false;
    this.db.transaction(() => {
      this.ensureDecisionExists(decisionId);
      const changed = this.db.run(
        `INSERT OR IGNORE INTO adaptation_outcomes (
          id, decision_id, outcome_status, teacher_id, reason,
          observed_effect_json, resolved_at, created_at, dedupe_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          decisionId,
          outcomeStatus,
          record.teacherId ?? null,
          record.reason ?? null,
          jsonText(record.observedEffect ?? null),
          resolvedAt,
          now,
          optionalText(record.dedupeKey),
        ],
      );
      inserted = changed > 0;
    });
    const saved = inserted
      ? this.getDecisionOutcome(id)
      : this.findDecisionOutcome(decisionId, outcomeStatus);
    return { inserted, record: saved };
  }

  getDecisionOutcome(id: string): AdaptationOutcomeRow | null {
    requireText(id, 'outcome id');
    const row = this.db.get<RawOutcomeRow>(
      `SELECT ${OUTCOME_SELECT} FROM adaptation_outcomes o WHERE o.id = ?`,
      [id],
    );
    return row ? mapOutcome(row) : null;
  }

  listDecisionOutcomes(decisionId: string): AdaptationOutcomeRow[] {
    requireText(decisionId, 'decisionId');
    const rows = this.db.all<RawOutcomeRow>(
      `SELECT ${OUTCOME_SELECT} FROM adaptation_outcomes o
       WHERE o.decision_id = ?
       ORDER BY o.resolved_at DESC`,
      [decisionId],
    );
    return rows.map(mapOutcome);
  }

  // -------------------------------------------------------------------------
  // Student baselines and objective history
  // -------------------------------------------------------------------------

  // Apply the eligibility filter before LIMIT. A run of skips must never
  // push graded evidence out of the window. Resolve equal timestamps by id.
  getGradedWindow(studentId: string, objectiveId: string, limit: number): PerformanceRecordRow[] {
    requireText(studentId, 'studentId');
    requireText(objectiveId, 'objectiveId');
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 2000) throw Error('Invalid window size');
    return this.db.all<RawPerformanceRow>(
      `SELECT ${PERFORMANCE_SELECT} FROM performance_records p
       WHERE p.student_id = ? AND p.objective_id = ?
       AND p.outcome IN ('CORRECT', 'INCORRECT')
       AND (p.response_classification IS NULL OR p.response_classification = 'ANSWER')
       AND julianday(p.recorded_at) IS NOT NULL
       ORDER BY julianday(p.recorded_at) DESC, p.id DESC LIMIT ?`,
      [studentId, objectiveId, limit],
    ).map(mapPerformance);
  }

  getStudentBaseline(
    studentId: string,
    objectiveId: string,
  ): StudentBaselineRow | null {
    requireText(studentId, 'studentId');
    requireText(objectiveId, 'objectiveId');
    const row = this.db.get<RawBaselineRow>(
      `SELECT ${BASELINE_SELECT} FROM student_baselines b
       WHERE b.student_id = ? AND b.objective_id = ?`,
      [studentId, objectiveId],
    );
    return row ? mapBaseline(row) : null;
  }

  updateStudentBaseline(record: StudentBaselineRecord): StudentBaselineRow {
    const studentId = requireText(record.studentId, 'studentId');
    const objectiveId = requireText(record.objectiveId, 'objectiveId');
    const band = requireText(record.band, 'band');
    const windowSize = Number(record.windowSize);
    const sampleSize = Number(record.sampleSize);
    const successRate = Number(record.successRate);
    if (!Number.isInteger(windowSize) || windowSize < 1) {
      throw new Error('windowSize must be a positive integer.');
    }
    if (!Number.isInteger(sampleSize) || sampleSize < 0) {
      throw new Error('sampleSize must be a non-negative integer.');
    }
    if (!Number.isFinite(successRate) || successRate < 0 || successRate > 1) {
      throw new Error('successRate must be between 0 and 1.');
    }
    const id = optionalText(record.id) ?? this.generateId();
    const now = this.nowIso();
    const computedAt = record.computedAt ?? now;
    this.db.transaction(() => {
      this.ensureStudentExists(studentId);
      this.db.run(
        `INSERT INTO student_baselines (
          id, student_id, objective_id, window_size, sample_size,
          success_rate, band, computed_at, evidence_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(student_id, objective_id) DO UPDATE SET
          window_size = excluded.window_size,
          sample_size = excluded.sample_size,
          success_rate = excluded.success_rate,
          band = excluded.band,
          computed_at = excluded.computed_at,
          evidence_json = excluded.evidence_json,
          updated_at = excluded.updated_at`,
        [
          id,
          studentId,
          objectiveId,
          windowSize,
          sampleSize,
          successRate,
          band,
          computedAt,
          jsonText(record.evidence ?? []),
          now,
          now,
        ],
      );
    });
    const saved = this.getStudentBaseline(studentId, objectiveId);
    if (!saved) throw new Error('Student baseline could not be saved.');
    return saved;
  }

  getObjectiveHistory(
    studentId: string,
    objectiveId: string,
    limit = 200,
  ): ObjectiveHistory {
    requireText(studentId, 'studentId');
    requireText(objectiveId, 'objectiveId');
    const safeLimit = normalizeLimit(limit, 200, 2000);
    const performanceRows = this.db.all<RawPerformanceRow>(
      `SELECT ${PERFORMANCE_SELECT} FROM performance_records p
       WHERE p.student_id = ? AND p.objective_id = ?
       ORDER BY p.recorded_at DESC, p.created_at DESC
       LIMIT ?`,
      [studentId, objectiveId, safeLimit],
    );
    const trialRows = this.db.all<RawTrialRow>(
      `SELECT ${TRIAL_SELECT} FROM activity_trials t
       WHERE t.student_id = ? AND t.objective_id = ?
       ORDER BY t.started_at DESC
       LIMIT ?`,
      [studentId, objectiveId, safeLimit],
    );
    const decisionRows = this.db.all<RawDecisionRow>(
      `SELECT ${DECISION_SELECT} FROM adaptation_decisions d
       WHERE d.student_id = ? AND d.objective_id = ?
       ORDER BY d.decided_at DESC
       LIMIT ?`,
      [studentId, objectiveId, safeLimit],
    );
    return {
      studentId,
      objectiveId,
      performanceRecords: performanceRows.map(mapPerformance),
      trials: trialRows.map(mapTrial),
      decisions: decisionRows.map(mapDecision),
      baseline: this.getStudentBaseline(studentId, objectiveId),
    };
  }

  // -------------------------------------------------------------------------
  // Teacher observations (existing `observations` table via view)
  // -------------------------------------------------------------------------

  saveTeacherObservation(
    record: TeacherObservationRecord,
  ): SaveResult<TeacherObservationRow> {
    const assessmentId = requireText(record.assessmentId, 'assessmentId');
    const id = optionalText(record.id) ?? this.generateId();
    const createdAt = record.createdAt ?? this.nowIso();
    let inserted = false;
    this.db.transaction(() => {
      this.ensureAssessmentExists(assessmentId);
      const changed = this.db.run(
        `INSERT OR IGNORE INTO observations (
          id, assessment_id, assessment_question_id, observation_type,
          assistance_level, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          assessmentId,
          record.assessmentQuestionId ?? null,
          record.observationType ?? '',
          record.assistanceLevel ?? '',
          record.notes ?? '',
          createdAt,
        ],
      );
      inserted = changed > 0;
    });
    return { inserted, record: this.getTeacherObservation(id) };
  }

  getTeacherObservation(id: string): TeacherObservationRow | null {
    requireText(id, 'observation id');
    const row = this.db.get<RawObservationRow>(
      `SELECT ${OBSERVATION_SELECT} FROM teacher_observations o WHERE o.id = ?`,
      [id],
    );
    return row ? mapObservation(row) : null;
  }

  listTeacherObservations(
    studentId?: string,
    limit = 200,
  ): TeacherObservationRow[] {
    const safeLimit = normalizeLimit(limit, 200, 2000);
    const params: AdaptiveSqlValue[] = [];
    let where = '1=1';
    if (studentId) {
      where = 'o.student_id = ?';
      params.push(requireText(studentId, 'studentId'));
    }
    params.push(safeLimit);
    const rows = this.db.all<RawObservationRow>(
      `SELECT ${OBSERVATION_SELECT} FROM teacher_observations o
       WHERE ${where}
       ORDER BY o.created_at DESC
       LIMIT ?`,
      params,
    );
    return rows.map(mapObservation);
  }

  // -------------------------------------------------------------------------
  // Task 8B — aggregated camera observation records (consent-gated)
  // -------------------------------------------------------------------------

  private findVisionObservationByDedupeKey(dedupeKey: string): VisionObservationRow | null {
    const row = this.db.get<RawVisionObservationRow>(
      `SELECT ${VISION_OBSERVATION_SELECT} FROM vision_observations v
       WHERE v.dedupe_key = ?`,
      [dedupeKey],
    );
    return row ? mapVisionObservation(row) : null;
  }


  listAudioProfiles(): AudioRow[] {
    return this.db.all<{asset_id:string;profile_json:string}>('SELECT asset_id,profile_json FROM audio_feature_profiles',[])
      .map(r=>({assetId:r.asset_id,profile:JSON.parse(r.profile_json)}));
  }

  saveAudioProfiles(rows:AudioRow[]) {
    if (!Array.isArray(rows)||rows.length>100) throw Error('Invalid audio batch');
    this.db.transaction(()=>{
      for(const {assetId,profile:p} of rows){
        if(!/^(meera|arjun)\/(builtin-[a-z0-9-]+|phrase-\d+)$/.test(assetId) ||
          !/^[a-f0-9]{64}$/.test(p.hash)||!p.version||!Number.isFinite(p.durationMs)||p.durationMs<=0||
          !Array.isArray(p.bandPowerPct)||p.bandPowerPct.length!==8||!p.bandPowerPct.every(Number.isFinite)||
          Object.values(p).some(v=>typeof v==='number'&&!Number.isFinite(v))||JSON.stringify(p).length>5000)
          throw Error('Invalid audio profile');
        this.db.run('INSERT OR REPLACE INTO audio_feature_profiles VALUES(?,?,?,?,?)',
          [assetId,p.hash,p.version,JSON.stringify(p),this.nowIso()]);
      }
    });
  }
  clearAudioProfiles(){
    this.db.transaction(()=>this.db.run('DELETE FROM audio_feature_profiles',[]));
  }
  saveClipEvent(p:ClipEvent){
    const row=this.listConsentRecords(requireText(p.studentId,'studentId')).find(r=>r.consentType==='AUDIO_RESPONSE');
    if(!row?.granted||row.withdrawnAt||!(Date.parse(row.grantedAt)<=p.requested)||
       (row.expiresAt&&!(Date.parse(row.expiresAt)>Date.parse(this.nowIso()))))return false;
    if(!this.db.get('SELECT id FROM activity_trials WHERE id=? AND session_id=? AND student_id=? AND activity_id=?',
      [p.trialId,p.sessionId,p.studentId,p.activityId]))return false;
    if(!p.id||! /^(meera|arjun)\/(builtin-[a-z0-9-]+|phrase-\d+)$/.test(p.assetId)||
      ![p.volume,p.rate,p.requested,p.ended].every(Number.isFinite)||p.volume<0||p.volume>1||p.rate<=0||
      p.ended<p.requested||p.ended>Date.parse(this.nowIso())+1000||
      (p.started!==null&&(!Number.isFinite(p.started)||p.started<p.requested||p.started>p.ended))||
      (p.status==='completed'&&p.started===null)||!['completed','failed','interrupted'].includes(p.status)||
      !['INITIAL_INSTRUCTION','MANUAL_REPLAY','AUTOMATIC_REPLAY','CORRECT_FEEDBACK','RETRY_FEEDBACK'].includes(p.source))return false;
    let inserted=false;
    this.db.transaction(()=>{inserted=this.db.run('INSERT OR IGNORE INTO audio_playback_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [p.id,p.studentId,p.sessionId,p.trialId,p.activityId,p.assetId,p.source,p.requested,p.started,p.ended,p.status,p.volume,p.rate])>0});
    return inserted;
  }
  deleteClipEvents(studentId:string){
    this.db.transaction(()=>this.db.run('DELETE FROM audio_playback_events WHERE student_id=?',[requireText(studentId,'studentId')]));
  }

  /** Trusted persistence boundary: camera observation records require an
   *  explicit, non-withdrawn CAMERA_OBSERVATION consent for the student. */
  private assertCameraObservationConsent(studentId: string): void {
    requireText(studentId, 'studentId');
    // Evaluate the latest decision first. An older grant cannot undo a withdrawal.
    const row = this.listConsentRecords(studentId).find(r => r.consentType === 'CAMERA_OBSERVATION');
    if (!row?.granted || Date.parse(row.grantedAt)>Date.parse(this.nowIso()) || row.withdrawnAt ||
        (row.expiresAt && !(Date.parse(row.expiresAt) > Date.parse(this.nowIso()))))
      throw new Error('Camera observation consent required');
  }

  saveVisionObservation(record: VisionObservationInput): SaveResult<VisionObservationRow> {
    const studentId = requireText(record.studentId, 'studentId');
    const id = optionalText(record.id) ?? this.generateId();
    const now = this.nowIso();
    // Consent check happens at the persistence boundary.
    this.assertCameraObservationConsent(studentId);
    let inserted = false;
    this.db.transaction(() => {
      const dedupeKey = optionalText(record.dedupeKey);
      if (dedupeKey) {
        if (this.findVisionObservationByDedupeKey(dedupeKey)) return;
      }
      const changed = this.db.run(
        `INSERT OR IGNORE INTO vision_observations (
          id, student_id, session_id, trial_id, activity_id, research_participant_id,
          stimulus_id, window_start, window_end, valid_sample_count, missing_sample_count,
          mean_yaw, mean_pitch, mean_roll, orientation_change, movement_magnitude,
          movement_frequency, relative_face_size_change, tracking_quality,
          observation_status, configuration_version, created_at, updated_at, dedupe_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          studentId,
          requireText(record.sessionId, 'sessionId'),
          record.trialId ?? null,
          record.activityId ?? null,
          record.researchParticipantId ?? null,
          record.stimulusId ?? null,
          record.windowStart,
          record.windowEnd,
          record.validSampleCount,
          record.missingSampleCount,
          record.meanYaw,
          record.meanPitch,
          record.meanRoll,
          record.orientationChange,
          record.movementMagnitude,
          record.movementFrequency,
          record.relativeFaceSizeChange,
          record.trackingQuality,
          record.observationStatus,
          record.configurationVersion ?? null,
          now,
          now,
          dedupeKey ?? null,
        ],
      );
      inserted = changed > 0;
    });
    const saved = this.getVisionObservation(id) ?? (record.dedupeKey ? this.findVisionObservationByDedupeKey(record.dedupeKey) : null);
    return { inserted, record: saved };
  }

  getVisionObservation(id: string): VisionObservationRow | null {
    requireText(id, 'observation id');
    const row = this.db.get<RawVisionObservationRow>(
      `SELECT ${VISION_OBSERVATION_SELECT} FROM vision_observations v WHERE v.id = ?`,
      [id],
    );
    return row ? mapVisionObservation(row) : null;
  }

  listVisionObservations(studentId?: string, limit = 200): VisionObservationRow[] {
    const safeLimit = normalizeLimit(limit, 200, 2000);
    const params: AdaptiveSqlValue[] = [];
    let where = '1=1';
    if (studentId) {
      where = 'v.student_id = ?';
      params.push(requireText(studentId, 'studentId'));
    }
    params.push(safeLimit);
    const rows = this.db.all<RawVisionObservationRow>(
      `SELECT ${VISION_OBSERVATION_SELECT} FROM vision_observations v
       WHERE ${where}
       ORDER BY v.created_at DESC
       LIMIT ?`,
      params,
    );
    return rows.map(mapVisionObservation);
  }

  deleteVisionObservation(id: string): boolean {
    requireText(id, 'observation id');
    const changed = this.db.run(`DELETE FROM vision_observations WHERE id = ?`, [id]);
    return changed > 0;
  }

  // -------------------------------------------------------------------------
  // Consent records
  // -------------------------------------------------------------------------

  private findConsentByDedupe(dedupeKey: string): ConsentRecordRow | null {
    const row = this.db.get<RawConsentRow>(
      `SELECT ${CONSENT_SELECT} FROM consent_records c WHERE c.dedupe_key = ?`,
      [dedupeKey],
    );
    return row ? mapConsent(row) : null;
  }

  saveConsentRecord(
    record: ConsentRecordInput,
  ): SaveResult<ConsentRecordRow> {
    const studentId = requireText(record.studentId, 'studentId');
    const consentType = requireText(record.consentType, 'consentType');
    const id = optionalText(record.id) ?? this.generateId();
    const now = this.nowIso();
    const grantedAt = record.grantedAt ?? now;
    const dedupeKey = optionalText(record.dedupeKey);
    let inserted = false;
    this.db.transaction(() => {
      this.ensureStudentExists(studentId);
      const changed = this.db.run(
        `INSERT OR IGNORE INTO consent_records (
          id, student_id, consent_type, granted, granted_by, granted_at,
          expires_at, withdrawn_at, notes, created_at, dedupe_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          studentId,
          consentType,
          boolInt(record.granted),
          record.grantedBy ?? null,
          grantedAt,
          record.expiresAt ?? null,
          record.withdrawnAt ?? null,
          record.notes ?? null,
          now,
          dedupeKey,
        ],
      );
      inserted = changed > 0;
    });
    const saved = inserted
      ? this.getConsentRecord(id)
      : this.getConsentRecord(id) ??
        (dedupeKey ? this.findConsentByDedupe(dedupeKey) : null);
    return { inserted, record: saved };
  }

  getConsentRecord(id: string): ConsentRecordRow | null {
    requireText(id, 'consent id');
    const row = this.db.get<RawConsentRow>(
      `SELECT ${CONSENT_SELECT} FROM consent_records c WHERE c.id = ?`,
      [id],
    );
    return row ? mapConsent(row) : null;
  }

  listConsentRecords(studentId?: string): ConsentRecordRow[] {
    const params: AdaptiveSqlValue[] = [];
    let where = '1=1';
    if (studentId) {
      where = 'c.student_id = ?';
      params.push(requireText(studentId, 'studentId'));
    }
    const rows = this.db.all<RawConsentRow>(
      `SELECT ${CONSENT_SELECT} FROM consent_records c
       WHERE ${where}
       ORDER BY c.granted_at DESC, c.rowid DESC`,
      params,
    );
    return rows.map(mapConsent);
  }

  hasResearchConsent(
    studentId: string,
    consentType = 'RESEARCH_EXPORT',
    now = this.nowIso(),
  ): boolean {
    requireText(studentId, 'studentId');
    const latest = this.listConsentRecords(studentId).find(r=>r.consentType===consentType);
    return !!latest?.granted && latest.withdrawnAt===null &&
      Date.parse(latest.grantedAt)<=Date.parse(now) &&
      (latest.expiresAt===null||Date.parse(latest.expiresAt)>Date.parse(now));
  }

  listConsentedStudentIds(consentType='RESEARCH_EXPORT', now=this.nowIso()):string[]{
    const seen=new Set<string>(),eligible:string[]=[];
    for(const row of this.listConsentRecords()){
      if(row.consentType!==consentType||seen.has(row.studentId))continue;
      seen.add(row.studentId);
      if(row.granted&&row.withdrawnAt===null&&Date.parse(row.grantedAt)<=Date.parse(now)&&
         (row.expiresAt===null||Date.parse(row.expiresAt)>Date.parse(now)))eligible.push(row.studentId)
    }
    return eligible;
  }

  // -------------------------------------------------------------------------
  // Retention and deletion controls
  // -------------------------------------------------------------------------

  getRetentionPolicy(): AdaptiveRetentionPolicy {
    const row = this.db.get<{ value: string }>(
      `SELECT value FROM settings WHERE key = 'adaptiveRetentionPolicy'`,
      [],
    );
    if (!row) return {};
    return normalizeRetentionPolicy(parseJson<AdaptiveRetentionPolicy>(row.value, {}));
  }

  setRetentionPolicy(
    policy: AdaptiveRetentionPolicy,
  ): AdaptiveRetentionPolicy {
    const normalized = normalizeRetentionPolicy(policy);
    this.db.transaction(() => {
      this.db.run(
        `INSERT INTO settings (key, value) VALUES ('adaptiveRetentionPolicy', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [jsonText(normalized)],
      );
    });
    return normalized;
  }

  private cutoffForDays(now: string, days: number | null | undefined): string | null {
    if (typeof days !== 'number' || !Number.isFinite(days) || days <= 0) {
      return null;
    }
    const nowMs = Date.parse(now);
    if (!Number.isFinite(nowMs)) throw new Error(`Invalid retention clock: ${now}`);
    return new Date(nowMs - days * 86_400_000).toISOString();
  }

  private deleteSessionsByIds(ids: readonly string[]): number {
    if (ids.length === 0) return 0;
    const marks = placeholders(ids.length);
    const list = [...ids];
    this.db.run(
      `DELETE FROM adaptation_outcomes
       WHERE decision_id IN (
         SELECT id FROM adaptation_decisions WHERE session_id IN (${marks})
       )`,
      list,
    );
    this.db.run(
      `DELETE FROM adaptation_decisions WHERE session_id IN (${marks})`,
      list,
    );
    this.db.run(
      `DELETE FROM performance_records WHERE session_id IN (${marks})`,
      list,
    );
    this.db.run(
      `DELETE FROM stimulus_events WHERE session_id IN (${marks})`,
      list,
    );
    this.db.run(
      `DELETE FROM interaction_events WHERE session_id IN (${marks})`,
      list,
    );
    this.db.run(
      `DELETE FROM activity_trials WHERE session_id IN (${marks})`,
      list,
    );
    return this.db.run(
      `DELETE FROM learning_sessions WHERE id IN (${marks})`,
      list,
    );
  }

  applyRetentionPolicy(
    policy?: AdaptiveRetentionPolicy,
    now = this.nowIso(),
  ): RetentionResult {
    const effective = normalizeRetentionPolicy(policy ?? this.getRetentionPolicy());
    const result = {
      interactionEventsDeleted: 0,
      stimulusEventsDeleted: 0,
      performanceRecordsDeleted: 0,
      outcomesDeleted: 0,
      decisionsDeleted: 0,
      sessionsDeleted: 0,
      teacherObservationsDeleted: 0,
    };
    this.db.transaction(() => {
      const eventCutoff = this.cutoffForDays(now, effective.interactionEventDays);
      if (eventCutoff) {
        result.interactionEventsDeleted += this.db.run(
          'DELETE FROM interaction_events WHERE occurred_at < ?',
          [eventCutoff],
        );
      }
      const stimulusCutoff = this.cutoffForDays(now, effective.stimulusEventDays);
      if(stimulusCutoff) this.db.run('DELETE FROM vision_observations WHERE window_end < ?',[Date.parse(stimulusCutoff)]);
      if(stimulusCutoff) this.db.run('DELETE FROM audio_playback_events WHERE ended < ?',[Date.parse(stimulusCutoff)]);
      if (stimulusCutoff) {
        result.stimulusEventsDeleted += this.db.run(
          'DELETE FROM stimulus_events WHERE presented_at < ?',
          [stimulusCutoff],
        );
      }
      const performanceCutoff = this.cutoffForDays(
        now,
        effective.performanceRecordDays,
      );
      if (performanceCutoff) {
        result.performanceRecordsDeleted += this.db.run(
          'DELETE FROM performance_records WHERE recorded_at < ?',
          [performanceCutoff],
        );
      }
      const outcomeCutoff = this.cutoffForDays(now, effective.outcomeDays);
      if (outcomeCutoff) {
        result.outcomesDeleted += this.db.run(
          'DELETE FROM adaptation_outcomes WHERE resolved_at < ?',
          [outcomeCutoff],
        );
      }
      const observationCutoff = this.cutoffForDays(
        now,
        effective.teacherObservationDays,
      );
      if (observationCutoff) {
        result.teacherObservationsDeleted += this.db.run(
          'DELETE FROM observations WHERE created_at < ?',
          [observationCutoff],
        );
      }
      const decisionCutoff = this.cutoffForDays(now, effective.decisionDays);
      if (decisionCutoff) {
        result.outcomesDeleted += this.db.run(
          `DELETE FROM adaptation_outcomes
           WHERE decision_id IN (
             SELECT id FROM adaptation_decisions WHERE decided_at < ?
           )`,
          [decisionCutoff],
        );
        result.decisionsDeleted += this.db.run(
          'DELETE FROM adaptation_decisions WHERE decided_at < ?',
          [decisionCutoff],
        );
      }
      const sessionCutoff = this.cutoffForDays(now, effective.sessionDays);
      if (sessionCutoff) {
        const rows = this.db.all<{ id: string }>(
          `SELECT id FROM learning_sessions
           WHERE state IN ('COMPLETED', 'CANCELLED')
             AND COALESCE(ended_at, updated_at) < ?`,
          [sessionCutoff],
        );
        result.sessionsDeleted += this.deleteSessionsByIds(rows.map((r) => r.id));
      }
    });
    return result;
  }

  deleteStudentAdaptiveData(studentId: string): DeletionResult {
    const id = requireText(studentId, 'studentId');
    const result = {
      profilesDeleted: 0,
      consentsDeleted: 0,
      baselinesDeleted: 0,
      sessionsDeleted: 0,
      trialsDeleted: 0,
      interactionEventsDeleted: 0,
      stimulusEventsDeleted: 0,
      performanceRecordsDeleted: 0,
      decisionsDeleted: 0,
      outcomesDeleted: 0,
      teacherObservationsDeleted: 0,
    };
    this.db.transaction(() => {
      result.outcomesDeleted += this.db.run(
        `DELETE FROM adaptation_outcomes
         WHERE decision_id IN (
           SELECT id FROM adaptation_decisions WHERE student_id = ?
         )`,
        [id],
      );
      result.decisionsDeleted += this.db.run(
        'DELETE FROM adaptation_decisions WHERE student_id = ?',
        [id],
      );
      result.performanceRecordsDeleted += this.db.run(
        'DELETE FROM performance_records WHERE student_id = ?',
        [id],
      );
      result.stimulusEventsDeleted += this.db.run(
        'DELETE FROM stimulus_events WHERE student_id = ?',
        [id],
      );
      result.interactionEventsDeleted += this.db.run(
        'DELETE FROM interaction_events WHERE student_id = ?',
        [id],
      );
      result.trialsDeleted += this.db.run(
        'DELETE FROM activity_trials WHERE student_id = ?',
        [id],
      );
      result.sessionsDeleted += this.db.run(
        'DELETE FROM learning_sessions WHERE student_id = ?',
        [id],
      );
      result.baselinesDeleted += this.db.run(
        'DELETE FROM student_baselines WHERE student_id = ?',
        [id],
      );
      this.db.run('DELETE FROM vision_observations WHERE student_id=?',[studentId]);
      this.db.run('DELETE FROM audio_playback_events WHERE student_id=?',[studentId]);
      result.consentsDeleted += this.db.run(
        'DELETE FROM consent_records WHERE student_id = ?',
        [id],
      );
      result.profilesDeleted += this.db.run(
        'DELETE FROM learning_profiles WHERE student_id = ?',
        [id],
      );
      result.teacherObservationsDeleted += this.db.run(
        `DELETE FROM observations
         WHERE assessment_id IN (SELECT id FROM assessments WHERE student_id = ?)`,
        [id],
      );
    });
    return result;
  }

  // -------------------------------------------------------------------------
  // Controlled, de-identified research export (explicit call only)
  // -------------------------------------------------------------------------

  private validateExportOptions(options: ResearchExportOptions): void {
    if (!options || typeof options !== 'object') {
      throw new Error('Research export options are required.');
    }
    requireText(options.authorizedBy, 'authorizedBy');
    if (options.consentConfirmed !== true) {
      throw new Error(
        'Research export requires explicit consentConfirmed = true.',
      );
    }
  }

  private resolveExportStudentIds(
    options: ResearchExportOptions,
  ): string[] | undefined {
    let ids: string[] | undefined = options.studentIds
      ? [...options.studentIds]
      : undefined;
    if (ids) {
      ids = ids.map((id) => requireText(id, 'studentIds'));
    }
    if (options.requireConsentRecords) {
      const consented = new Set(this.listConsentedStudentIds());
      ids = ids
        ? ids.filter((id) => consented.has(id))
        : [...consented];
    }
    return ids;
  }

  private buildResearchIdMap(
    studentIds?: readonly string[],
  ): Map<string, string | null> {
    const filter = buildStudentFilter('p.student_id', studentIds);
    const rows = this.db.all<{ studentId: string; researchId: string | null }>(
      `SELECT p.student_id AS studentId, p.research_id AS researchId
       FROM learning_profiles p WHERE ${filter.clause}`,
      filter.params,
    );
    const map = new Map<string, string | null>();
    for (const row of rows) map.set(row.studentId, row.researchId ?? null);
    return map;
  }

  private exportProfileRows(
    studentIds: readonly string[] | undefined,
    options: { includeStudentIds: boolean; includeFreeText: boolean },
  ): Record<string, unknown>[] {
    const filter = buildStudentFilter('p.student_id', studentIds);
    const rows = this.db.all<RawProfileRow>(
      `SELECT ${PROFILE_SELECT} FROM learning_profiles p WHERE ${filter.clause}`,
      filter.params,
    );
    return rows.map((row) => {
      const mapped = mapProfile(row);
      return toExportRecord(mapped, mapped.researchId, options);
    });
  }

  exportResearchJson(options: ResearchExportOptions): string {
    this.validateExportOptions(options);
    const studentIds = this.resolveExportStudentIds(options);
    const researchIds = this.buildResearchIdMap(studentIds);
    const exportedAt = this.nowIso();
    const includeStudentIds = options.includeStudentIds === true;
    const includeFreeText = options.includeFreeText === true;

    const sessionClauses: string[] = [];
    const sessionParams: AdaptiveSqlValue[] = [];
    const sessionFilter = buildStudentFilter('s.student_id', studentIds);
    sessionClauses.push(sessionFilter.clause);
    sessionParams.push(...sessionFilter.params);
    appendTimeFilter(
      sessionClauses,
      sessionParams,
      'COALESCE(s.started_at, s.created_at)',
      options.from,
      options.to,
    );
    const sessionRows = this.db.all<RawSessionRow>(
      `SELECT ${SESSION_SELECT} FROM learning_sessions s
       WHERE ${sessionClauses.join(' AND ')}
       ORDER BY COALESCE(s.started_at, s.created_at) ASC`,
      sessionParams,
    );

    const trialClauses: string[] = [];
    const trialParams: AdaptiveSqlValue[] = [];
    const trialFilter = buildStudentFilter('t.student_id', studentIds);
    trialClauses.push(trialFilter.clause);
    trialParams.push(...trialFilter.params);
    appendTimeFilter(trialClauses, trialParams, 't.started_at', options.from, options.to);
    const trialRows = this.db.all<RawTrialRow>(
      `SELECT ${TRIAL_SELECT} FROM activity_trials t
       WHERE ${trialClauses.join(' AND ')}
       ORDER BY t.started_at ASC`,
      trialParams,
    );

    const interactionClauses: string[] = [];
    const interactionParams: AdaptiveSqlValue[] = [];
    const interactionFilter = buildStudentFilter('e.student_id', studentIds);
    interactionClauses.push(interactionFilter.clause);
    interactionParams.push(...interactionFilter.params);
    appendTimeFilter(
      interactionClauses,
      interactionParams,
      'e.occurred_at',
      options.from,
      options.to,
    );
    const interactionRows = this.db.all<RawInteractionRow>(
      `SELECT ${INTERACTION_SELECT} FROM interaction_events e
       WHERE ${interactionClauses.join(' AND ')}
       ORDER BY e.occurred_at ASC`,
      interactionParams,
    );

    const stimulusClauses: string[] = [];
    const stimulusParams: AdaptiveSqlValue[] = [];
    const stimulusFilter = buildStudentFilter('e.student_id', studentIds);
    stimulusClauses.push(stimulusFilter.clause);
    stimulusParams.push(...stimulusFilter.params);
    appendTimeFilter(
      stimulusClauses,
      stimulusParams,
      'e.presented_at',
      options.from,
      options.to,
    );
    const stimulusRows = this.db.all<RawStimulusRow>(
      `SELECT ${STIMULUS_SELECT} FROM stimulus_events e
       WHERE ${stimulusClauses.join(' AND ')}
       ORDER BY e.presented_at ASC`,
      stimulusParams,
    );

    const performanceClauses: string[] = [];
    const performanceParams: AdaptiveSqlValue[] = [];
    const performanceFilter = buildStudentFilter('p.student_id', studentIds);
    performanceClauses.push(performanceFilter.clause);
    performanceParams.push(...performanceFilter.params);
    appendTimeFilter(
      performanceClauses,
      performanceParams,
      'p.recorded_at',
      options.from,
      options.to,
    );
    const performanceRows = this.db.all<RawPerformanceRow>(
      `SELECT ${PERFORMANCE_SELECT} FROM performance_records p
       WHERE ${performanceClauses.join(' AND ')}
       ORDER BY p.recorded_at ASC`,
      performanceParams,
    );

    const decisionClauses: string[] = [];
    const decisionParams: AdaptiveSqlValue[] = [];
    const decisionFilter = buildStudentFilter('d.student_id', studentIds);
    decisionClauses.push(decisionFilter.clause);
    decisionParams.push(...decisionFilter.params);
    appendTimeFilter(
      decisionClauses,
      decisionParams,
      'd.decided_at',
      options.from,
      options.to,
    );
    const decisionRows = this.db.all<RawDecisionRow>(
      `SELECT ${DECISION_SELECT} FROM adaptation_decisions d
       WHERE ${decisionClauses.join(' AND ')}
       ORDER BY d.decided_at ASC`,
      decisionParams,
    );

    const outcomeClauses: string[] = [];
    const outcomeParams: AdaptiveSqlValue[] = [];
    const outcomeStudentFilter = buildStudentFilter('d.student_id', studentIds);
    outcomeClauses.push(
      `o.decision_id IN (SELECT d.id FROM adaptation_decisions d WHERE ${outcomeStudentFilter.clause})`,
    );
    outcomeParams.push(...outcomeStudentFilter.params);
    appendTimeFilter(outcomeClauses, outcomeParams, 'o.resolved_at', options.from, options.to);
    const outcomeRows = this.db.all<RawOutcomeRow>(
      `SELECT ${OUTCOME_SELECT} FROM adaptation_outcomes o
       WHERE ${outcomeClauses.join(' AND ')}
       ORDER BY o.resolved_at ASC`,
      outcomeParams,
    );

    const baselineClauses: string[] = [];
    const baselineParams: AdaptiveSqlValue[] = [];
    const baselineFilter = buildStudentFilter('b.student_id', studentIds);
    baselineClauses.push(baselineFilter.clause);
    baselineParams.push(...baselineFilter.params);
    appendTimeFilter(
      baselineClauses,
      baselineParams,
      'b.computed_at',
      options.from,
      options.to,
    );
    const baselineRows = this.db.all<RawBaselineRow>(
      `SELECT ${BASELINE_SELECT} FROM student_baselines b
       WHERE ${baselineClauses.join(' AND ')}
       ORDER BY b.computed_at ASC`,
      baselineParams,
    );

    const observationClauses: string[] = [];
    const observationParams: AdaptiveSqlValue[] = [];
    const observationFilter = buildStudentFilter('o.student_id', studentIds);
    observationClauses.push(observationFilter.clause);
    observationParams.push(...observationFilter.params);
    appendTimeFilter(
      observationClauses,
      observationParams,
      'o.created_at',
      options.from,
      options.to,
    );
    const observationRows = this.db.all<RawObservationRow>(
      `SELECT ${OBSERVATION_SELECT} FROM teacher_observations o
       WHERE ${observationClauses.join(' AND ')}
       ORDER BY o.created_at ASC`,
      observationParams,
    );

    const consentClauses: string[] = [];
    const consentParams: AdaptiveSqlValue[] = [];
    const consentFilter = buildStudentFilter('c.student_id', studentIds);
    consentClauses.push(consentFilter.clause);
    consentParams.push(...consentFilter.params);
    appendTimeFilter(
      consentClauses,
      consentParams,
      'c.granted_at',
      options.from,
      options.to,
    );
    const consentRows = this.db.all<RawConsentRow>(
      `SELECT ${CONSENT_SELECT} FROM consent_records c
       WHERE ${consentClauses.join(' AND ')}
       ORDER BY c.granted_at ASC`,
      consentParams,
    );

    const exportOptions = { includeStudentIds, includeFreeText };
    const researchIdFor = (studentId: string | null): string | null =>
      studentId ? (researchIds.get(studentId) ?? null) : null;
    const decisionStudentIds = new Map<string, string>();
    for (const row of decisionRows) {
      decisionStudentIds.set(row.decisionId, row.studentId);
    }
    const profiles = this.exportProfileRows(studentIds, exportOptions);
    const sessions = sessionRows
      .map(mapSession)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const activityTrials = trialRows
      .map(mapTrial)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const interactionEvents = interactionRows
      .map(mapInteraction)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const stimulusEvents = stimulusRows
      .map(mapStimulus)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const performanceRecords = performanceRows
      .map(mapPerformance)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const adaptationDecisions = decisionRows
      .map(mapDecision)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const adaptationOutcomes = outcomeRows
      .map(mapOutcome)
      .map((row) => {
        const record = toExportRecord(
          row,
          researchIdFor(decisionStudentIds.get(row.decisionId) ?? null),
          exportOptions,
        );
        // Teacher-entered outcome reasons count as free text and are omitted by default.
        if (!includeFreeText) delete record.reason;
        return record;
      });
    const studentBaselines = baselineRows
      .map(mapBaseline)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const teacherObservations = observationRows
      .map(mapObservation)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );
    const consentRecords = consentRows
      .map(mapConsent)
      .map((row) =>
        toExportRecord(row, researchIdFor(row.studentId), exportOptions),
      );

    const bundle = {
      meta: {
        format: 'manovikas-adaptive-research-export-v1',
        exportedAt,
        authorizedBy: options.authorizedBy,
        deidentified: !includeStudentIds,
        freeTextIncluded: includeFreeText,
        filters: {
          from: options.from ?? null,
          to: options.to ?? null,
          studentCount: studentIds ? studentIds.length : null,
          studentIds:
            includeStudentIds && studentIds ? [...studentIds] : null,
        },
        counts: {
          profiles: profiles.length,
          sessions: sessions.length,
          activityTrials: activityTrials.length,
          interactionEvents: interactionEvents.length,
          stimulusEvents: stimulusEvents.length,
          performanceRecords: performanceRecords.length,
          adaptationDecisions: adaptationDecisions.length,
          adaptationOutcomes: adaptationOutcomes.length,
          studentBaselines: studentBaselines.length,
          teacherObservations: teacherObservations.length,
          consentRecords: consentRecords.length,
        },
      },
      profiles,
      sessions,
      activityTrials,
      interactionEvents,
      stimulusEvents,
      performanceRecords,
      adaptationDecisions,
      adaptationOutcomes,
      studentBaselines,
      teacherObservations,
      consentRecords,
    };
    return JSON.stringify(bundle, null, 2);
  }

  exportResearchCsv(options: ResearchExportOptions): string {
    this.validateExportOptions(options);
    const studentIds = this.resolveExportStudentIds(options);
    const researchIds = this.buildResearchIdMap(studentIds);
    const includeStudentIds = options.includeStudentIds === true;

    const clauses: string[] = [];
    const params: AdaptiveSqlValue[] = [];
    const filter = buildStudentFilter('p.student_id', studentIds);
    clauses.push(filter.clause);
    params.push(...filter.params);
    appendTimeFilter(clauses, params, 'p.recorded_at', options.from, options.to);
    const performanceRows = this.db.all<RawPerformanceRow>(
      `SELECT ${PERFORMANCE_SELECT} FROM performance_records p
       WHERE ${clauses.join(' AND ')}
       ORDER BY p.recorded_at ASC`,
      params,
    );
    const baselineFilter = buildStudentFilter('b.student_id', studentIds);
    const baselineRows = this.db.all<RawBaselineRow>(
      `SELECT ${BASELINE_SELECT} FROM student_baselines b
       WHERE ${baselineFilter.clause}`,
      baselineFilter.params,
    );
    const baselineBands = new Map<string, string>();
    for (const row of baselineRows) {
      baselineBands.set(`${row.studentId}\u0000${row.objectiveId}`, row.band);
    }

    const header = [
      'research_id',
      ...(includeStudentIds ? ['student_id'] : []),
      'objective_id',
      'outcome',
      'assistance_type',
      'attempt_number',
      'is_first_attempt',
      'assistance_requested',
      'response_classification',
      'recorded_at',
      'session_id',
      'trial_id',
      'baseline_band',
    ];
    const lines = [header.join(',')];
    for (const raw of performanceRows) {
      const record = mapPerformance(raw);
      const researchId = researchIds.get(record.studentId) ?? '';
      const band =
        baselineBands.get(`${record.studentId}\u0000${record.objectiveId}`) ??
        '';
      const values: unknown[] = [
        researchId,
        ...(includeStudentIds ? [record.studentId] : []),
        record.objectiveId,
        record.outcome,
        record.assistanceType,
        record.attemptNumber,
        record.isFirstAttempt,
        record.assistanceRequested,
        record.responseClassification ?? '',
        record.recordedAt,
        record.sessionId,
        record.trialId,
        band,
      ];
      lines.push(values.map(csvEscape).join(','));
    }
    return lines.join('\n');
  }
}

// ---------------------------------------------------------------------------
// Export / retention helpers
// ---------------------------------------------------------------------------

function normalizeRetentionDays(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.floor(value);
}

function normalizeRetentionPolicy(
  policy: AdaptiveRetentionPolicy | null | undefined,
): AdaptiveRetentionPolicy {
  const source = policy ?? {};
  return {
    interactionEventDays: normalizeRetentionDays(source.interactionEventDays),
    stimulusEventDays: normalizeRetentionDays(source.stimulusEventDays),
    sessionDays: normalizeRetentionDays(source.sessionDays),
    decisionDays: normalizeRetentionDays(source.decisionDays),
    performanceRecordDays: normalizeRetentionDays(source.performanceRecordDays),
    outcomeDays: normalizeRetentionDays(source.outcomeDays),
    teacherObservationDays: normalizeRetentionDays(
      source.teacherObservationDays,
    ),
  };
}

function sanitizeExportValue(
  value: unknown,
  options: { includeStudentIds: boolean; includeFreeText: boolean },
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeExportValue(item, options));
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (
        !options.includeStudentIds &&
        (key === 'studentId' || key === 'student_id')
      ) {
        continue;
      }
      if (
        key === 'studentName' ||
        key === 'student_name' ||
        key === 'folderName' ||
        key === 'folder_name' ||
        key === 'folderPath' ||
        key === 'folder_path' ||
        key === 'password'
      ) {
        continue;
      }
      if (
        !options.includeFreeText &&
        (key === 'notes' || key === 'teacherNotes')
      ) {
        continue;
      }
      out[key] = sanitizeExportValue(nested, options);
    }
    return out;
  }
  return value;
}

function toExportRecord(
  record: object,
  researchId: string | null,
  options: { includeStudentIds: boolean; includeFreeText: boolean },
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const entries = Object.entries(record as Record<string, unknown>);
  for (const [key, value] of entries) {
    if (key === 'studentId') {
      if (options.includeStudentIds) out.studentId = value;
      continue;
    }
    if (key === 'researchId') {
      out.researchId = value ?? researchId;
      continue;
    }
    if (!options.includeFreeText && key === 'notes') continue;
    out[key] = sanitizeExportValue(value, options);
  }
  if (!Object.prototype.hasOwnProperty.call(out, 'researchId')) {
    out.researchId = researchId;
  }
  return out;
}
