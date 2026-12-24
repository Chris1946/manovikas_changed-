import {
  DEFAULT_RULE_CONFIG,
  type BaselineRuleConfig,
} from '../config/RuleConfig';
import type { PerformanceRecordRow } from '../../../electron/lib/adaptiveRepositoryTypes';

export type BaselineOptions = Partial<BaselineRuleConfig> & {
  weighting?: 'linear' | 'equal';
};
export type Band = 'insufficient_data' | 'emerging' | 'developing' | 'secure';
export type Sample = Pick<
  PerformanceRecordRow,
  | 'id'
  | 'studentId'
  | 'objectiveId'
  | 'recordedAt'
  | 'outcome'
  | 'assistanceType'
  | 'assistanceRequested'
> & { responseClassification?: string | null };
export function baselineSettings(options: BaselineOptions = {}) {
  const { windowSize, minSampleSize, emergingBelow, developingBelow } = {
    ...DEFAULT_RULE_CONFIG.baseline,
    ...options,
  };
  const weighting = options.weighting ?? 'linear';
  if (
    !Number.isSafeInteger(windowSize) ||
    windowSize < 1 ||
    windowSize > 2000 ||
    !Number.isSafeInteger(minSampleSize) ||
    minSampleSize < 1 ||
    minSampleSize > windowSize
  )
    throw Error('Invalid baseline window or minimum sample');
  if (
    !Number.isFinite(emergingBelow) ||
    !Number.isFinite(developingBelow) ||
    emergingBelow < 0 ||
    developingBelow > 1 ||
    emergingBelow >= developingBelow
  )
    throw Error('Invalid band thresholds');
  if (weighting !== 'linear' && weighting !== 'equal')
    throw Error('Unknown weighting');
  return {
    windowSize,
    minSampleSize,
    emergingBelow,
    developingBelow,
    weighting,
  };
}
export function canonicalTime(value: string) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value))
  )
    throw Error('Invalid attempt timestamp');
  return new Date(value).toISOString();
}
export function calculateBaseline(
  studentId: string,
  objectiveId: string,
  history: readonly Sample[],
  options: BaselineOptions = {},
) {
  if (!studentId.trim() || !objectiveId.trim())
    throw Error('Student and objective required');
  const policy = baselineSettings(options);
  const seen = new Map<string, Sample>();
  for (const r of history) {
    if (r.studentId !== studentId || r.objectiveId !== objectiveId) continue;
    if (
      !['CORRECT', 'INCORRECT'].includes(r.outcome) ||
      (r.responseClassification != null &&
        r.responseClassification !== 'ANSWER')
    )
      continue;
    if (!r.id.trim()) throw Error('Missing evidence ID');
    const sample = { ...r, recordedAt: canonicalTime(r.recordedAt) };
    const old = seen.get(r.id);
    if (
      old &&
      (old.recordedAt !== sample.recordedAt ||
        old.outcome !== sample.outcome ||
        old.assistanceType !== r.assistanceType ||
        old.assistanceRequested !== r.assistanceRequested)
    )
      throw Error('Conflicting evidence');
    seen.set(r.id, sample);
  }
  const records = [...seen.values()]
    .sort((a, b) =>
      a.recordedAt === b.recordedAt
        ? a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0
        : a.recordedAt < b.recordedAt
          ? -1
          : 1,
    )
    .slice(-policy.windowSize);
  const sampleSize = records.length;
  const weights = records.map((_, i) =>
    policy.weighting === 'linear' ? i + 1 : 1,
  );
  const total = weights.reduce((a, b) => a + b, 0);
  const correct = records.filter((r) => r.outcome === 'CORRECT').length;
  const successRate = sampleSize ? correct / sampleSize : null;
  const weightedRate = total
    ? records.reduce(
        (n, r, i) => n + (r.outcome === 'CORRECT' ? weights[i] : 0),
        0,
      ) / total
    : null;
  const band: Band =
    sampleSize < policy.minSampleSize || weightedRate === null
      ? 'insufficient_data'
      : weightedRate < policy.emergingBelow
        ? 'emerging'
        : weightedRate < policy.developingBelow
          ? 'developing'
          : 'secure';
  return {
    studentId,
    objectiveId,
    windowSize: policy.windowSize,
    sampleSize,
    successRate,
    band,
    evidence: {
      version: 1,
      policy,
      recordIds: records.map((r) => r.id),
      weights,
      correct,
      weightedRate,
      assistedCount: records.filter((r) => r.assistanceType !== 'NONE').length,
      helpRequestedCount: records.filter((r) => r.assistanceRequested).length,
    },
  };
}
