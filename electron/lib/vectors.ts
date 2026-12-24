import weights from './coverageWeights.json';
import type { DB } from './db';
import type { Staff } from './access';
import type { VisionObservationRow as Window } from './adaptiveRepositoryTypes';
const round = (v: number) => Math.round(v * 10000) / 10000;
const keys = [
  'meanYaw',
  'meanPitch',
  'meanRoll',
  'movementMagnitude',
  'relativeFaceSizeChange',
] as const;
const fields = [
  'yaw_deg',
  'pitch_deg',
  'roll_deg',
  'motion_deg',
  'relative_size_change',
  'valid_fraction',
];
const classes = [
  'steady coverage',
  'low coverage',
  'coverage dropping',
  'coverage recovering',
];
export function convolution(x: number[]) {
  if (x.length !== 4 || x.some((v) => !Number.isFinite(v) || v < 0 || v > 1))
    throw Error('Invalid coverage');
  const { k, b, w, c } = weights;
  const h = x
    .slice(0, 3)
    .flatMap((v, i) =>
      b.map((z, j) => Math.max(0, z + v * k[0][j] + x[i + 1] * k[1][j])),
    );
  const scores = c.map((bias, j) =>
    h.reduce((sum, a, i) => sum + a * w[i][j], bias),
  );
  return {
    embedding: h.map(round),
    pattern: classes[scores.indexOf(Math.max(...scores))],
  };
}
export function vectorRows(windows: readonly Window[]) {
  const ordered = [...windows].sort((a, b) => a.windowStart - b.windowStart);
  const links = new Map<string, number>();
  const rows = [];
  let recent: number[] = [],
    prev: Window | undefined;
  for (const r of ordered) {
    if (!links.has(r.sessionId)) links.set(r.sessionId, links.size + 1);
    const duration = r.windowEnd - r.windowStart;
    const n = r.validSampleCount + r.missingSampleCount;
    const ratio = n > 0 ? round(r.validSampleCount / n) : null;
    const multi = r.configurationVersion?.includes('multiple');
    const usable =
      !multi &&
      r.trackingQuality === 'GOOD' &&
      r.observationStatus === 'VALID' &&
      r.validSampleCount > 0;
    const values = [
      ...keys.map((key) => {
        const v = r[key];
        return usable &&
          typeof v === 'number' &&
          Number.isFinite(v) &&
          Math.abs(v) < 1e5
          ? round(v)
          : null;
      }),
      multi ? null : ratio,
    ];
    const quality = multi
      ? 'multiple participants'
      : usable
        ? 'valid'
        : r.validSampleCount
          ? 'low quality'
          : 'missing';
    if (
      prev?.sessionId !== r.sessionId ||
      prev?.trialId !== r.trialId ||
      prev?.activityId !== r.activityId ||
      prev?.windowEnd !== r.windowStart
    )
      recent = [];
    if (multi || ratio === null || duration !== 1000 || ratio < 0 || ratio > 1)
      recent = [];
    else recent = [...recent, ratio].slice(-4);
    const model = recent.length === 4 ? convolution(recent) : null;
    const lesson = /^M0[1-9]A0[1-5]$/.test(r.activityId ?? '')
      ? r.activityId
      : null;
    rows.push({
      session: 'S' + links.get(r.sessionId),
      sequence: rows.length + 1,
      lesson,
      durationMs: duration,
      quality,
      values,
      mask: values.map((v) => Number(v !== null)),
      model,
      summary:
        'Camera window ' +
        (rows.length + 1) +
        ', ' +
        quality +
        '. ' +
        (model ? 'Four-window signal pattern: ' + model.pattern + '. ' : '') +
        fields
          .map((name, i) => name + ' ' + (values[i] ?? 'unavailable'))
          .join(', ') +
        '. No learning or emotional label.',
    });
    prev = r;
  }
  return rows;
}
export const purposes = [
  'CAMERA_OBSERVATION',
  'RESEARCH_EXPORT',
  'MODEL_RESEARCH',
];
export function inventory(db: DB, id: string) {
  const repo = db.getAdaptiveRepository();
  const grants = purposes.map((p) => repo.hasResearchConsent(id, p));
  const since = grants.every(Boolean)
    ? Math.max(
        ...purposes.map((p) =>
          Date.parse(
            repo.listConsentRecords(id).find((r) => r.consentType === p)!
              .grantedAt,
          ),
        ),
      )
    : Infinity;
  const all = grants[0] ? repo.listVisionObservations(id, 2000) : [];
  const rows = vectorRows(
    all.filter(
      (r) =>
        r.studentId === id &&
        r.windowStart >= since &&
        r.windowEnd <= Date.now() &&
        r.windowEnd > r.windowStart,
    ),
  );
  return {
    grants,
    total: all.length,
    eligible: rows.length,
    valid: rows.filter((r) => r.quality === 'valid').length,
    features: rows.filter((r) => r.model).length,
    latest: rows.slice(-12).reverse(),
    fields,
    rows,
  };
}
export function preview(db: DB, id: string) {
  const { rows, ...report } = inventory(db, id);
  return report;
}
export async function downloadVectors(
  db: DB,
  user: Staff | null,
  id: string,
  password: string,
  confirmed: boolean,
) {
  if (
    user?.role !== 'admin' ||
    confirmed !== true ||
    !(await db.verifyAdmin(user.id, user.username, password))
  )
    throw Error('Admin verification required');
  const { grants, rows } = inventory(db, id);
  if (!grants.every(Boolean) || !rows.length)
    throw Error('No eligible records');
  const participant = 'P-' + crypto.randomUUID();
  return (
    rows
      .map((row) =>
        JSON.stringify({
          schema: 'mv-window-v1',
          modelVersion: 'synthetic-coverage-v1',
          participant,
          fields,
          ...row,
        }),
      )
      .join('\n') + '\n'
  );
}
