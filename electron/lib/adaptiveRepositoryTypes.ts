/**
 * Shared persistence record/row types for the adaptive learning repository
 * (Task 5). Kept separate from `adaptiveRepository.ts` so the Electron
 * preload bridge and renderer types can import them without pulling in the
 * repository implementation.
 */

export type AdaptiveSqlValue = string | number | Uint8Array | null;

export interface AdaptiveDatabase {
  exec(sql: string): void;
  /** Executes one write statement and returns the number of changed rows. */
  run(sql: string, params: readonly AdaptiveSqlValue[]): number;
  get<T>(sql: string, params: readonly AdaptiveSqlValue[]): T | null;
  all<T>(sql: string, params: readonly AdaptiveSqlValue[]): T[];
  transaction<T>(work: () => T): T;
}

export interface AdaptiveRepositoryDependencies {
  readonly utcNow?: () => string;
  readonly generateId?: () => string;
}

// ---------------------------------------------------------------------------
// Learning profiles (research id is separate from student name)
// ---------------------------------------------------------------------------

export interface LearningProfileRecord {
  readonly studentId: string;
  readonly researchId?: string | null;
  readonly communicationMethod?: string;
  readonly instructionLanguage?: string;
  readonly narrationEnabled?: boolean | null;
  readonly narrationLanguage?: string | null;
  readonly preferences?: unknown;
  readonly accessibility?: unknown;
  readonly teacherVerified?: boolean;
  readonly notes?: string | null;
}

export interface LearningProfileRow {
  readonly studentId: string;
  readonly researchId: string | null;
  readonly communicationMethod: string;
  readonly instructionLanguage: string;
  readonly narrationEnabled: boolean | null;
  readonly narrationLanguage: string | null;
  readonly preferences: unknown;
  readonly accessibility: unknown;
  readonly teacherVerified: boolean;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

// ---------------------------------------------------------------------------
// Sessions and trials
// ---------------------------------------------------------------------------

export interface LearningSessionRecord {
  readonly id: string;
  readonly studentId: string;
  readonly assessmentId?: string | null;
  readonly mode: string;
  readonly state: string;
  readonly objectiveIds?: readonly string[];
  readonly activityIds?: readonly string[];
  readonly config?: unknown;
  readonly currentTrialId?: string | null;
  readonly resumeState?: unknown;
  readonly startedAt?: string | null;
  readonly pausedAt?: string | null;
  readonly endedAt?: string | null;
  readonly lastHeartbeatAt?: string | null;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

export interface LearningSessionRow {
  readonly id: string;
  readonly studentId: string;
  readonly assessmentId: string | null;
  readonly mode: string;
  readonly state: string;
  readonly objectiveIds: readonly string[];
  readonly activityIds: readonly string[];
  readonly config: unknown;
  readonly currentTrialId: string | null;
  readonly resumeState: unknown;
  readonly startedAt: string | null;
  readonly pausedAt: string | null;
  readonly endedAt: string | null;
  readonly lastHeartbeatAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly trialCount?: number;
  readonly eventCount?: number;
  readonly decisionCount?: number;
  readonly performanceCount?: number;
}

export interface ActivityTrialRecord {
  readonly id: string;
  readonly sessionId: string;
  readonly studentId: string;
  readonly activityId?: string | null;
  readonly objectiveId?: string | null;
  readonly phase: string;
  readonly status: string;
  readonly assistanceType?: string;
  readonly outcome?: string | null;
  readonly firstAttemptCorrect?: boolean | null;
  readonly attemptNumber?: number | null;
  readonly startedAt: string;
  readonly pausedAt?: string | null;
  readonly endedAt?: string | null;
  readonly metadata?: unknown;
}

export interface ActivityTrialRow {
  readonly id: string;
  readonly sessionId: string;
  readonly studentId: string;
  readonly activityId: string | null;
  readonly objectiveId: string | null;
  readonly phase: string;
  readonly status: string;
  readonly assistanceType: string;
  readonly outcome: string | null;
  readonly firstAttemptCorrect: boolean | null;
  readonly attemptNumber: number | null;
  readonly startedAt: string;
  readonly pausedAt: string | null;
  readonly endedAt: string | null;
  readonly metadata: unknown;
  readonly createdAt: string;
  readonly updatedAt: string;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export interface InteractionEventRecord {
  readonly id?: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId?: string | null;
  readonly objectiveId?: string | null;
  readonly eventType: string;
  readonly payload?: unknown;
  readonly effectiveConfigHash?: string | null;
  readonly stimulusId?: string | null;
  readonly occurredAt: string;
  readonly recordedAt?: string;
  readonly dedupeKey?: string | null;
  readonly source?: string | null;
}

export interface InteractionEventRow {
  readonly id: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId: string | null;
  readonly objectiveId: string | null;
  readonly eventType: string;
  readonly payload: unknown;
  readonly effectiveConfigHash: string | null;
  readonly stimulusId: string | null;
  readonly occurredAt: string;
  readonly recordedAt: string;
  readonly dedupeKey: string | null;
  readonly source: string | null;
}

export interface StimulusEventRecord {
  readonly id?: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId?: string | null;
  readonly activityId?: string | null;
  readonly objectiveId?: string | null;
  readonly stimulusType: string;
  readonly language?: string | null;
  readonly content?: unknown;
  readonly adaptationDecisionId?: string | null;
  readonly presentedAt: string;
  readonly recordedAt?: string;
  readonly dedupeKey?: string | null;
}

export interface StimulusEventRow {
  readonly id: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId: string | null;
  readonly activityId: string | null;
  readonly objectiveId: string | null;
  readonly stimulusType: string;
  readonly language: string | null;
  readonly content: unknown;
  readonly adaptationDecisionId: string | null;
  readonly presentedAt: string;
  readonly recordedAt: string;
  readonly dedupeKey: string | null;
}

// ---------------------------------------------------------------------------
// Performance records and baselines
// ---------------------------------------------------------------------------

export interface PerformanceRecordInput {
  readonly id?: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId: string;
  readonly objectiveId: string;
  readonly outcome: string;
  readonly assistanceType: string;
  readonly attemptNumber: number;
  readonly isFirstAttempt: boolean;
  readonly assistanceRequested: boolean;
  readonly responseClassification?: string | null;
  readonly adaptationDecisionIds?: readonly string[];
  readonly recordedAt: string;
  readonly dedupeKey?: string | null;
}

export interface PerformanceRecordRow {
  readonly id: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId: string;
  readonly objectiveId: string;
  readonly outcome: string;
  readonly assistanceType: string;
  readonly attemptNumber: number;
  readonly isFirstAttempt: boolean;
  readonly assistanceRequested: boolean;
  readonly responseClassification: string | null;
  readonly adaptationDecisionIds: readonly string[];
  readonly recordedAt: string;
  readonly createdAt: string;
  readonly dedupeKey: string | null;
}

export interface StudentBaselineRecord {
  readonly id?: string;
  readonly studentId: string;
  readonly objectiveId: string;
  readonly windowSize: number;
  readonly sampleSize: number;
  readonly successRate: number;
  readonly band: string;
  readonly computedAt?: string;
  readonly evidence?: unknown;
}

export interface StudentBaselineRow {
  readonly id: string;
  readonly studentId: string;
  readonly objectiveId: string;
  readonly windowSize: number;
  readonly sampleSize: number;
  readonly successRate: number;
  readonly band: string;
  readonly computedAt: string;
  readonly evidence: unknown;
  readonly createdAt: string;
  readonly updatedAt: string;
}

// ---------------------------------------------------------------------------
// Decisions and outcomes
// ---------------------------------------------------------------------------

export interface AdaptationDecisionRecord {
  readonly decisionId: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId?: string | null;
  readonly objectiveId?: string | null;
  readonly ruleId: string;
  readonly ruleVersion: string;
  readonly priority: number;
  readonly recommendedAction: string;
  readonly reason: string;
  readonly evidence?: unknown;
  readonly previousConfiguration?: unknown;
  readonly proposedConfiguration?: unknown;
  readonly changedVariables?: readonly string[];
  readonly requiresTeacherApproval?: boolean;
  readonly decisionStatus: string;
  readonly evidenceKey?: string | null;
  readonly timestamp: string;
  readonly recordedAt?: string;
}

export interface AdaptationDecisionRow {
  readonly decisionId: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId: string | null;
  readonly objectiveId: string | null;
  readonly ruleId: string;
  readonly ruleVersion: string;
  readonly priority: number;
  readonly recommendedAction: string;
  readonly reason: string;
  readonly evidence: unknown;
  readonly previousConfiguration: unknown;
  readonly proposedConfiguration: unknown;
  readonly changedVariables: readonly string[];
  readonly requiresTeacherApproval: boolean;
  readonly decisionStatus: string;
  readonly evidenceKey: string | null;
  readonly timestamp: string;
  readonly recordedAt: string;
}

export interface AdaptationOutcomeRecord {
  readonly id?: string;
  readonly decisionId: string;
  readonly outcomeStatus: string;
  readonly teacherId?: string | null;
  readonly reason?: string | null;
  readonly observedEffect?: unknown;
  readonly resolvedAt?: string;
  readonly dedupeKey?: string | null;
}

export interface AdaptationOutcomeRow {
  readonly id: string;
  readonly decisionId: string;
  readonly outcomeStatus: string;
  readonly teacherId: string | null;
  readonly reason: string | null;
  readonly observedEffect: unknown;
  readonly resolvedAt: string;
  readonly createdAt: string;
  readonly dedupeKey: string | null;
}

// ---------------------------------------------------------------------------
// Teacher observations (backed by the existing `observations` table)
// ---------------------------------------------------------------------------

export interface TeacherObservationRecord {
  readonly id?: string;
  readonly assessmentId: string;
  readonly assessmentQuestionId?: string | null;
  readonly observationType?: string;
  readonly assistanceLevel?: string;
  readonly notes?: string | null;
  readonly createdAt?: string;
}

export interface TeacherObservationRow {
  readonly id: string;
  readonly studentId: string | null;
  readonly assessmentId: string;
  readonly assessmentQuestionId: string | null;
  readonly observationType: string;
  readonly assistanceLevel: string;
  readonly notes: string | null;
  readonly createdAt: string;
}

// ---------------------------------------------------------------------------
// Task 8B — aggregated camera observation records
// ---------------------------------------------------------------------------

export interface VisionObservationInput {
  readonly id?: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId?: string | null;
  readonly activityId?: string | null;
  readonly researchParticipantId?: string | null;
  readonly stimulusId?: string | null;
  /** window in epoch ms */
  readonly windowStart: number;
  readonly windowEnd: number;
  readonly validSampleCount: number;
  readonly missingSampleCount: number;
  readonly meanYaw: number | null;
  readonly meanPitch: number | null;
  readonly meanRoll: number | null;
  readonly orientationChange: number | null;
  readonly movementMagnitude: number | null;
  readonly movementFrequency: number | null;
  readonly relativeFaceSizeChange: number | null;
  readonly trackingQuality: 'GOOD' | 'POOR' | 'UNKNOWN';
  readonly observationStatus: 'VALID' | 'UNKNOWN' | 'UNAVAILABLE';
  readonly configurationVersion?: string | null;
  readonly dedupeKey?: string | null;
}

export interface VisionObservationRow {
  readonly id: string;
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId: string | null;
  readonly activityId: string | null;
  readonly researchParticipantId: string | null;
  readonly stimulusId: string | null;
  readonly windowStart: number;
  readonly windowEnd: number;
  readonly validSampleCount: number;
  readonly missingSampleCount: number;
  readonly meanYaw: number | null;
  readonly meanPitch: number | null;
  readonly meanRoll: number | null;
  readonly orientationChange: number | null;
  readonly movementMagnitude: number | null;
  readonly movementFrequency: number | null;
  readonly relativeFaceSizeChange: number | null;
  readonly trackingQuality: 'GOOD' | 'POOR' | 'UNKNOWN';
  readonly observationStatus: 'VALID' | 'UNKNOWN' | 'UNAVAILABLE';
  readonly configurationVersion: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly dedupeKey: string | null;
}

// ---------------------------------------------------------------------------
// Consent, retention and export
// ---------------------------------------------------------------------------

export interface ConsentRecordInput {
  readonly id?: string;
  readonly studentId: string;
  readonly consentType: string;
  readonly granted: boolean;
  readonly grantedBy?: string | null;
  readonly grantedAt?: string;
  readonly expiresAt?: string | null;
  readonly withdrawnAt?: string | null;
  readonly notes?: string | null;
  readonly dedupeKey?: string | null;
}

export interface ConsentRecordRow {
  readonly id: string;
  readonly studentId: string;
  readonly consentType: string;
  readonly granted: boolean;
  readonly grantedBy: string | null;
  readonly grantedAt: string;
  readonly expiresAt: string | null;
  readonly withdrawnAt: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly dedupeKey: string | null;
}

export interface AdaptiveRetentionPolicy {
  readonly interactionEventDays?: number | null;
  readonly stimulusEventDays?: number | null;
  readonly sessionDays?: number | null;
  readonly decisionDays?: number | null;
  readonly performanceRecordDays?: number | null;
  readonly outcomeDays?: number | null;
  readonly teacherObservationDays?: number | null;
}

export interface RetentionResult {
  readonly interactionEventsDeleted: number;
  readonly stimulusEventsDeleted: number;
  readonly performanceRecordsDeleted: number;
  readonly outcomesDeleted: number;
  readonly decisionsDeleted: number;
  readonly sessionsDeleted: number;
  readonly teacherObservationsDeleted: number;
}

export interface DeletionResult {
  readonly profilesDeleted: number;
  readonly consentsDeleted: number;
  readonly baselinesDeleted: number;
  readonly sessionsDeleted: number;
  readonly trialsDeleted: number;
  readonly interactionEventsDeleted: number;
  readonly stimulusEventsDeleted: number;
  readonly performanceRecordsDeleted: number;
  readonly decisionsDeleted: number;
  readonly outcomesDeleted: number;
  readonly teacherObservationsDeleted: number;
}

export interface ResearchExportOptions {
  readonly username?: string;
  readonly password?: string;
  readonly studentIds?: readonly string[];
  readonly from?: string;
  readonly to?: string;
  /** Include raw student ids (never names) for explicitly authorised use. */
  readonly includeStudentIds?: boolean;
  /** Include free-text notes/teacher observations. Default false. */
  readonly includeFreeText?: boolean;
  /** Explicit local authorisation; required. */
  readonly authorizedBy: string;
  /** Must be true; no export happens without explicit confirmation. */
  readonly consentConfirmed: boolean;
  /** When true, only students with an active RESEARCH_EXPORT consent are included. */
  readonly requireConsentRecords?: boolean;
}

export interface BatchWriteResult {
  readonly requested: number;
  readonly inserted: number;
  readonly skipped: number;
}

export interface SaveResult<T> {
  readonly inserted: boolean;
  readonly record: T | null;
}

export interface ObjectiveHistory {
  readonly studentId: string;
  readonly objectiveId: string;
  readonly performanceRecords: readonly PerformanceRecordRow[];
  readonly trials: readonly ActivityTrialRow[];
  readonly decisions: readonly AdaptationDecisionRow[];
  readonly baseline: StudentBaselineRow | null;
}

export interface SchemaSummary {
  readonly tables: readonly string[];
  readonly views: readonly string[];
  readonly indexes: readonly string[];
}
