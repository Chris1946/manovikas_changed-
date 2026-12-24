// Read-only demonstration with invented data. No app connection, files or records.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const entry = fileURLToPath(
  new URL('../src/learning-engine/performance/baseline.ts', import.meta.url),
);
const { outputFiles } = await build({
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const { calculateBaseline } = await import(
  'data:text/javascript;base64,' +
    Buffer.from(outputFiles[0].contents).toString('base64')
);
const history = [];
const examples = [
  'INCORRECT',
  'SKIPPED',
  'CORRECT',
  'UNGRADED',
  'CORRECT',
  'INCORRECT',
  'CORRECT',
  'CORRECT',
];
console.log(
  'Manovikas  •  Synthetic practice history\nOne student and one objective. No school records are read or saved.',
);
function percent(v) {
  return v === null ? '—' : (v * 100).toFixed(1) + '%';
}
console.table(
  examples.map((outcome, i) => {
    const assisted = i === 2;
    history.push({
      studentId: 'demo',
      objectiveId: 'example',
      id: 'r' + i,
      outcome,
      assistanceType: assisted ? 'VISUAL_PROMPT' : 'NONE',
      assistanceRequested: assisted,
      recordedAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    });
    const result = calculateBaseline('demo', 'example', history);
    return {
      attempt: i + 1,
      outcome,
      prompt: assisted ? 'visual' : '—',
      graded: result.sampleSize,
      success: percent(result.successRate),
      weighted: percent(result.evidence.weightedRate),
      band: result.band,
    };
  }),
);
console.log(
  'The latest five graded answers count. The visual prompt carries no penalty. A band needs at least three graded answers.',
);
