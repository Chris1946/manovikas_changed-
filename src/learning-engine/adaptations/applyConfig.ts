import {
  adjustmentCatalogue,
  type Adjustment,
  type AdjustmentName,
  type AdjustmentPolicy,
} from './catalogue';
import { optionMeta } from '../../lib/colors';
export type ActivityConfig = Record<string, unknown>;
export interface AccessFlags {
  language?: 'ml';
  replay?: true;
  size?: 'LARGE' | 'EXTRA_LARGE';
  tapPractice?: true;
  demonstration?: true;
  chunkSize?: number;
  calm?: true;
  music?: false;
  hideTimer?: true;
  muted?: true;
  shortInstruction?: string;
  guided?: true;
  hideHint?: true;
  difficultyLevel?: number;
}
type Reason = 'teacher-review' | 'unsupported' | 'conflict';
export interface AdjustmentResult {
  config: ActivityConfig;
  flags: AccessFlags;
  diff: {
    action: AdjustmentName;
    field: string;
    before: unknown;
    after: unknown;
  }[];
  recommendations: { action: AdjustmentName; reason: Reason }[];
}
const normal = (s: unknown) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
function validate(a: Adjustment) {
  if (
    !obj(a) ||
    typeof a.type !== 'string' ||
    !Object.hasOwn(adjustmentCatalogue, a.type)
  )
    throw Error('Unknown adjustment');
  const param = (
    {
      INCREASE_TARGET_SIZE: 'size',
      CHUNK_TASK: 'size',
      REDUCE_OPTIONS: 'variant',
      DIFFICULTY_LEVEL: 'level',
    } as Record<string, string>
  )[a.type];
  if (Object.keys(a).some((k) => k !== 'type' && k !== param))
    throw Error('Unsupported field');
  if (
    a.type === 'INCREASE_TARGET_SIZE' &&
    a.size !== undefined &&
    !['LARGE', 'EXTRA_LARGE'].includes(a.size)
  )
    throw Error('Invalid size');
  if (a.type === 'CHUNK_TASK' && (!Number.isSafeInteger(a.size) || a.size < 2))
    throw Error('Invalid chunk');
  if (
    a.type === 'REDUCE_OPTIONS' &&
    (typeof a.variant !== 'string' || !a.variant.trim())
  )
    throw Error('Missing variant');
  if (
    a.type === 'DIFFICULTY_LEVEL' &&
    (!Number.isSafeInteger(a.level) || a.level < 1)
  )
    throw Error('Invalid level');
}
function exact(a: Adjustment, b: Adjustment) {
  const x = Object.entries(a),
    y = Object.entries(b);
  return (
    x.length === y.length &&
    x.every(([k, v]) => y.some(([p, w]) => p === k && v === w))
  );
}
const choiceModes = [
  'identify',
  'identify-color',
  'identify-letter',
  'identify-number',
  'identify-picture',
  'counting',
];
// A variant lists original indices. It cannot supply replacement options,
// alter an answer or introduce another scoring field.
function variantOptions(
  base: ActivityConfig,
  a: Extract<Adjustment, { type: 'REDUCE_OPTIONS' | 'DIFFICULTY_LEVEL' }>,
) {
  const { options, answer, scaffolds, mode } = base;
  if (
    !choiceModes.includes(String(mode)) ||
    !Array.isArray(options) ||
    !Array.isArray(scaffolds) ||
    !['string', 'number'].includes(typeof answer) ||
    !normal(answer)
  )
    return;
  const candidates = scaffolds.filter(
    (s) =>
      obj(s) &&
      (a.type === 'REDUCE_OPTIONS' ? s.id === a.variant : s.level === a.level),
  );
  if (candidates.length !== 1) return;
  const s = candidates[0];
  if (
    s?.preservesObjective !== true ||
    s?.objectiveId !== base.objectiveId ||
    typeof base.objectiveId !== 'string' ||
    !base.objectiveId.trim()
  )
    return;
  const ids: unknown = s.indices;
  if (
    !Array.isArray(ids) ||
    ids.length < 2 ||
    ids.length >= options.length ||
    new Set(ids).size !== ids.length ||
    ids.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= options.length)
  )
    return;
  const labels = options.map((o) =>
    normal(
      mode === 'counting'
        ? o
        : mode === 'identify-picture'
          ? o?.label
          : optionMeta(o).label,
    ),
  );
  if (
    labels.some((l) => !l) ||
    new Set(labels).size !== labels.length ||
    !ids.includes(labels.indexOf(normal(answer)))
  )
    return;
  if (
    base.requiredOptionIndices !== undefined &&
    (!Array.isArray(base.requiredOptionIndices) ||
      base.requiredOptionIndices.some((i) => !ids.includes(i)))
  )
    return;
  return options.filter((_, i) => ids.includes(i));
}
export function applyAdaptations(
  baseConfig: ActivityConfig,
  actions: readonly Adjustment[],
  policy: AdjustmentPolicy = { mode: 'ASSESSMENT' },
): AdjustmentResult {
  if (!obj(baseConfig) || !['ASSESSMENT', 'PRACTICE'].includes(policy.mode))
    throw Error('Invalid adjustment context');
  const config = structuredClone(baseConfig);
  const result: AdjustmentResult = {
    config,
    flags: {},
    diff: [],
    recommendations: [],
  };
  const seen = new Set<string>();
  for (const a of actions) {
    validate(a);
    const action = a.type;
    const reject = (reason: Reason) =>
      result.recommendations.push({ action, reason });
    const enabled =
      adjustmentCatalogue[action] === 'enabled' &&
      policy.enabled?.includes(action);
    if (!enabled && !policy.approved?.some((b) => exact(a, b))) {
      reject('teacher-review');
      continue;
    }
    const family = action === 'DIFFICULTY_LEVEL' ? 'REDUCE_OPTIONS' : action;
    if (seen.has(family)) {
      reject('conflict');
      continue;
    }
    const flags: AccessFlags = {};
    const mode = String(config.mode);
    switch (action) {
      case 'MALAYALAM_FIRST':
        flags.language = 'ml';
        break;
      case 'REPEAT_INSTRUCTION':
        flags.replay = true;
        break;
      case 'INCREASE_TARGET_SIZE':
        if (
          [
            ...choiceModes,
            'single-click',
            'match',
            'order',
            'double-click',
            'right-click',
            'group-select',
          ].includes(mode)
        )
          flags.size = a.size ?? 'LARGE';
        break;
      case 'SIMPLIFY_GESTURE':
        if (
          policy.mode === 'PRACTICE' &&
          ['double-click', 'right-click'].includes(mode)
        )
          flags.tapPractice = true;
        break;
      case 'VISUAL_DEMONSTRATION':
        if (choiceModes.includes(mode)) flags.demonstration = true;
        break;
      case 'REDUCE_DISTRACTIONS':
        flags.calm = true;
        flags.music = false;
        break;
      case 'PROVIDE_EXTRA_TIME_OR_NO_TIMER':
        flags.hideTimer = true;
        break;
      case 'MUTE_AUDIO':
        flags.muted = true;
        break;
      case 'SHORTER_MALAYALAM':
        if (
          typeof config.shortInstructionMl === 'string' &&
          /[അ-ൿ]/u.test(config.shortInstructionMl)
        ) {
          flags.shortInstruction = config.shortInstructionMl;
          flags.language = 'ml';
        }
        break;
      case 'GUIDED_PRACTICE':
        if (policy.mode === 'PRACTICE' && choiceModes.includes(mode))
          flags.guided = true;
        break;
      case 'REDUCE_ANSWER_CUES':
        if (typeof config.hintMl === 'string' && config.hintMl.trim())
          flags.hideHint = true;
        break;
      case 'CHUNK_TASK': {
        const pairs = config.pairs;
        if (
          mode === 'match' &&
          Array.isArray(pairs) &&
          pairs.length > a.size &&
          pairs.length % a.size !== 1 &&
          ['left', 'right'].every(
            (k) =>
              pairs.every(
                (p) => obj(p) && typeof p[k] === 'string' && normal(p[k]),
              ) &&
              new Set(pairs.map((p) => normal(p[k]))).size === pairs.length,
          )
        )
          flags.chunkSize = a.size;
        break;
      }
      case 'DIFFICULTY_LEVEL':
      case 'REDUCE_OPTIONS': {
        const selected = variantOptions(config, a);
        if (!selected) {
          reject('unsupported');
          continue;
        }
        result.diff.push({
          action,
          field: 'options',
          before: structuredClone(config.options),
          after: structuredClone(selected),
        });
        config.options = selected;
        if (action === 'DIFFICULTY_LEVEL') flags.difficultyLevel = a.level;
        break;
      }
    }
    if (!Object.keys(flags).length && family !== 'REDUCE_OPTIONS') {
      reject('unsupported');
      continue;
    }
    seen.add(family);
    for (const [key, value] of Object.entries(flags)) {
      const before = result.flags[key as keyof AccessFlags];
      if (before !== value)
        result.diff.push({ action, field: key, before, after: value });
    }
    Object.assign(result.flags, flags);
  }
  return result;
}
