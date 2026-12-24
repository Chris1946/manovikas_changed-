import type { AssessmentQuestion } from '../types';
import { optionMeta } from './colors';

/**
 * Phase 8B.3 answer validation and feedback policy.
 *
 * This module is intentionally pure and independent of React so the exact
 * same scoring rules can be unit-tested and reused by the renderer, the
 * runner and regression tests. A missing answer key is never treated as
 * correct: it produces INVALID_CONFIGURATION with isCorrect === null.
 */

export const ANSWER_STATUSES = [
  'CORRECT',
  'INCORRECT',
  'PARTIALLY_CORRECT',
  'UNANSWERED',
  'SKIPPED',
  'INVALID_CONFIGURATION',
  'PENDING_TEACHER_REVIEW',
] as const;

export type AnswerStatus = (typeof ANSWER_STATUSES)[number];

export const ACTIVITY_MODES = [
  'identify',
  'identify-color',
  'identify-picture',
  'identify-number',
  'identify-letter',
  'counting',
  'match',
  'order',
  'group-select',
  'free-text',
  'type-target',
  'enter-key',
  'backspace-fix',
  'single-click',
  'double-click',
  'right-click',
  'free-draw',
  'color-shape',
] as const;

export type ActivityMode = (typeof ACTIVITY_MODES)[number];

export type FeedbackLine = { en: string; ml: string };

export type FeedbackTone = 'correct' | 'retry' | 'neutral' | 'warning';

export type ActivityEvaluation = {
  status: AnswerStatus;
  /** true only for CORRECT; false for INCORRECT/PARTIALLY_CORRECT; null otherwise. */
  isCorrect: boolean | null;
  requiresReview: boolean;
  canRetry: boolean;
  withheld: boolean;
  feedback: FeedbackLine;
  tone: FeedbackTone;
  /** Shown after repeated difficulty, in addition to the corrective line. */
  support?: FeedbackLine;
  policy: FeedbackPolicy;
  attemptNumber: number;
  details?: Record<string, unknown>;
};

export type FeedbackPolicy = {
  allowRetry: boolean;
  showFeedback: boolean;
  maxAttempts?: number;
};

export type EvaluationOptions = {
  /** 1-based attempt number for this submission on the same question. */
  attemptNumber?: number;
};

export const FEEDBACK_LINES = {
  correct: { ml: 'വളരെ നന്നായി!', en: 'Great job!' },
  incorrect: { ml: 'ഒന്നുകൂടി ശ്രമിക്കാം', en: "Let's try one more time." },
  partial: {
    ml: 'കുറച്ചുകൂടി ശ്രമിക്കാം',
    en: 'You are getting it. Try once more.',
  },
  unanswered: {
    ml: 'ആദ്യം ഒരു ഉത്തരം തിരഞ്ഞെടുക്കൂ.',
    en: 'Choose an answer first.',
  },
  support: { ml: 'നമുക്ക് ഒരുമിച്ച് ചെയ്യാം', en: "Let's do it together." },
  pendingReview: {
    ml: 'രേഖപ്പെടുത്തി. അധ്യാപകർ പരിശോധിക്കും.',
    en: 'Recorded. Your teacher will review it.',
  },
  invalidConfiguration: {
    ml: 'ഈ പ്രവർത്തനത്തിന് അധ്യാപകൻ ഉത്തരം ക്രമീകരിക്കണം.',
    en: 'This activity needs an answer key from the teacher.',
  },
  recorded: { ml: 'ഉത്തരം രേഖപ്പെടുത്തി.', en: 'Answer recorded.' },
  skipped: { ml: 'ഒഴിവാക്കി.', en: 'Skipped.' },
} as const;

const TEACHER_OBSERVED_MODES: readonly string[] = [
  'single-click',
  'double-click',
  'right-click',
  'free-draw',
  'color-shape',
];

const ENABLE_PREFIX = 'data-answer-id';

function norm(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseJson(value: unknown): Record<string, any> {
  if (isPlainObject(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return isPlainObject(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(norm).filter(Boolean);
  if (value === undefined || value === null || value === '') return [];
  const text = norm(value);
  return text ? [text] : [];
}

export function inferMode(category: string, title: string): string {
  const t = (title || '').toLowerCase();
  if (category === 'Mouse Operations') {
    if (t.includes('double')) return 'double-click';
    if (t.includes('right')) return 'right-click';
    if (t.includes('group') || t.includes('select multiple'))
      return 'group-select';
    return 'single-click';
  }
  if (category === 'Keyboard Operations') {
    if (t.includes('enter')) return 'enter-key';
    if (t.includes('backspace')) return 'backspace-fix';
    if (t.includes('name') || t.includes('free')) return 'free-text';
    return 'type-target';
  }
  if (category === 'Colour Activities') {
    if (t.includes('match')) return 'match';
    if (t.includes('tap') || t.includes('find')) return 'group-select';
    return 'identify-color';
  }
  if (category === 'Drawing & Colouring')
    return t.includes('colour') || t.includes('color')
      ? 'color-shape'
      : 'free-draw';
  return 'free-text';
}

export function resolveActivityMode(question: {
  config?: any;
  activity_category?: string;
  activity_title?: string;
}): string {
  const cfg = question.config || {};
  if (typeof cfg.mode === 'string' && cfg.mode.trim()) return cfg.mode;
  return inferMode(
    question.activity_category || '',
    question.activity_title || '',
  );
}

export function isTeacherObservedMode(mode: string): boolean {
  return TEACHER_OBSERVED_MODES.includes(mode);
}

export function getFeedbackPolicy(cfg: any): FeedbackPolicy {
  const c = cfg || {};
  const strict = c.strictAssessment === true;
  const showFeedback =
    c.showFeedback !== false &&
    c.feedbackMode !== 'withhold' &&
    c.withholdFeedback !== true &&
    !strict;
  const allowRetry =
    c.allowRetry !== false &&
    c.retryAllowed !== false &&
    !strict;
  const rawMax = c.maxAttempts;
  const maxAttempts =
    typeof rawMax === 'number' &&
    Number.isSafeInteger(rawMax) &&
    rawMax >= 1
      ? rawMax
      : allowRetry
        ? undefined
        : 1;
  return {
    allowRetry: allowRetry && (maxAttempts === undefined || maxAttempts > 1),
    showFeedback,
    ...(maxAttempts !== undefined ? { maxAttempts } : {}),
  };
}

function acceptedAnswersFromConfig(cfg: any): string[] {
  const explicit = [
    cfg.answers,
    cfg.acceptedAnswers,
    cfg.accepted_answers,
    cfg.alternatives,
    cfg.answer,
    cfg.targetText,
    cfg.expectedText,
  ]
    .flatMap((v) => (Array.isArray(v) ? v : v === undefined ? [] : [v]))
    .map(norm)
    .filter(Boolean);
  return [...new Set(explicit)];
}

function optionLabels(options: any[]): string[] {
  return options.map((o) => optionMeta(o).label).filter(Boolean);
}

function correctOptions(options: any[]): string[] {
  return options
    .filter((o) => isPlainObject(o) && (o.correct === true || o.isCorrect === true))
    .map((o) => optionMeta(o).label)
    .filter(Boolean);
}

function extractSelected(json: Record<string, any>, result: any): string[] {
  const raw =
    json.selected ??
    json.selection ??
    json.selectedLabels ??
    (Array.isArray(json.selectedIds) ? json.selectedIds : undefined);
  let list: any[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (raw !== undefined && raw !== null && raw !== '') list = [raw];
  else if (typeof result?.response_text === 'string' && result.response_text.trim())
    list = [result.response_text];
  return list
    .map((v) => (isPlainObject(v) ? optionMeta(v).label : String(v ?? '')))
    .map((v) => v.trim())
    .filter(Boolean);
}

function compareText(a: unknown, b: unknown): boolean {
  return norm(a) === norm(b);
}

function baseFeedback(status: AnswerStatus): FeedbackLine {
  switch (status) {
    case 'CORRECT':
      return FEEDBACK_LINES.correct;
    case 'PARTIALLY_CORRECT':
      return FEEDBACK_LINES.partial;
    case 'INCORRECT':
      return FEEDBACK_LINES.incorrect;
    case 'UNANSWERED':
      return FEEDBACK_LINES.unanswered;
    case 'PENDING_TEACHER_REVIEW':
      return FEEDBACK_LINES.pendingReview;
    case 'INVALID_CONFIGURATION':
      return FEEDBACK_LINES.invalidConfiguration;
    case 'SKIPPED':
      return FEEDBACK_LINES.skipped;
  }
}

function baseTone(status: AnswerStatus): FeedbackTone {
  if (status === 'CORRECT') return 'correct';
  if (status === 'INCORRECT' || status === 'PARTIALLY_CORRECT' || status === 'UNANSWERED')
    return 'retry';
  if (status === 'INVALID_CONFIGURATION') return 'warning';
  return 'neutral';
}

type RawEvaluation = {
  status: AnswerStatus;
  details?: Record<string, unknown>;
};

function evaluateChoice(
  cfg: any,
  result: any,
  json: Record<string, any>,
  mode: string,
): RawEvaluation {
  const fallbackColours =
    mode === 'identify-color'
      ? [
          { name: 'Red' },
          { name: 'Blue' },
          { name: 'Green' },
          { name: 'Yellow' },
          { name: 'Orange' },
          { name: 'Purple' },
          { name: 'Pink' },
          { name: 'Brown' },
          { name: 'Black' },
          { name: 'White' },
        ]
      : [];
  const options: any[] = Array.isArray(cfg.options)
    ? cfg.options
    : Array.isArray(cfg.items)
      ? cfg.items.map((x: any) => (typeof x === 'string' ? x : x?.label ?? x?.name ?? ''))
      : fallbackColours;

  const explicit = acceptedAnswersFromConfig(cfg);
  const flagCorrect = correctOptions(options);
  const expected = [...new Set([...explicit, ...flagCorrect].map(norm).filter(Boolean))];
  const multi =
    cfg.multiSelect === true ||
    cfg.multiple === true ||
    (flagCorrect.length > 1 && cfg.multiSelect !== false);

  if (mode === 'counting') {
    const count = Number(cfg.count);
    if (!Number.isFinite(count) || count < 0) {
      return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-count' } };
    }
  }
  if (expected.length === 0) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-answer-key' } };
  }
  if (mode !== 'counting' && options.length === 0) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-options' } };
  }

  const selected = extractSelected(json, result);
  if (selected.length === 0) return { status: 'UNANSWERED' };

  if (multi) {
    const sel = [...new Set(selected.map(norm))];
    const exp = new Set(expected);
    const correctCount = sel.filter((s) => exp.has(s)).length;
    const extra = sel.filter((s) => !exp.has(s)).length;
    const missing = expected.filter((e) => !sel.includes(e)).length;
    if (!extra && !missing && sel.length === exp.size) return { status: 'CORRECT' };
    if (correctCount > 0) {
      return {
        status: 'PARTIALLY_CORRECT',
        details: { correctSelections: correctCount, missing, extra },
      };
    }
    return { status: 'INCORRECT', details: { missing, extra } };
  }

  if (selected.length > 1) {
    return { status: 'INCORRECT', details: { reason: 'too-many-selections' } };
  }
  return compareText(selected[0], expected[0]) ||
    expected.some((e) => compareText(selected[0], e))
    ? { status: 'CORRECT' }
    : { status: 'INCORRECT' };
}

function evaluateText(
  cfg: any,
  result: any,
  json: Record<string, any>,
): RawEvaluation {
  const text = String(
    result?.response_text ?? json.text ?? json.answer ?? '',
  ).trim();
  if (!text) return { status: 'UNANSWERED' };
  const expected = acceptedAnswersFromConfig(cfg);
  if (expected.length === 0) {
    // No answer key: this is a teacher-observed response, never auto-correct.
    return {
      status: 'PENDING_TEACHER_REVIEW',
      details: { reason: 'missing-answer-key' },
    };
  }
  return expected.some((e) => compareText(text, e))
    ? { status: 'CORRECT' }
    : { status: 'INCORRECT' };
}

function matchPairsOf(cfg: any): Array<{ id: string; left: string; right: string }> {
  const pairs = Array.isArray(cfg.pairs) ? cfg.pairs : [];
  return pairs
    .filter(
      (p: any) =>
        isPlainObject(p) &&
        String(p.left ?? '').trim() &&
        String(p.right ?? '').trim(),
    )
    .map((p: any, i: number) => ({
      id:
        typeof p.id === 'string' && p.id.trim()
          ? p.id
          : typeof p.id === 'number'
            ? `p${p.id}`
            : `p${i}`,
      left: String(p.left),
      right: String(p.right),
    }));
}

function pairMatches(
  pairs: Array<{ id: string; left: string; right: string }>,
  entry: any,
): { correct: boolean; pair?: { id: string; left: string; right: string } } {
  if (!isPlainObject(entry)) return { correct: false };
  const left = String(entry.left ?? entry.selectedLeft ?? '');
  const right = String(entry.right ?? entry.selectedRight ?? '');
  if (!left.trim() || !right.trim()) return { correct: false };
  const byId =
    entry.id !== undefined
      ? pairs.find((p) => p.id === String(entry.id))
      : undefined;
  if (byId) {
    return {
      correct: compareText(byId.left, left) && compareText(byId.right, right),
      pair: byId,
    };
  }
  const found = pairs.find(
    (p) => compareText(p.left, left) && compareText(p.right, right),
  );
  return found ? { correct: true, pair: found } : { correct: false };
}

export function isMatchPairCorrect(
  question: Pick<AssessmentQuestion, 'config' | 'activity_category' | 'activity_title'>,
  left: string,
  right: string,
): boolean {
  const mode = resolveActivityMode(question);
  if (mode !== 'match') return false;
  const pairs = matchPairsOf(question.config || {});
  return pairs.some(
    (p) => compareText(p.left, left) && compareText(p.right, right),
  );
}

function evaluateMatch(cfg: any, result: any, json: Record<string, any>): RawEvaluation {
  const pairs = matchPairsOf(cfg);
  if (pairs.length === 0) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-pairs' } };
  }
  const raw =
    json.matched ??
    json.matchedPairs ??
    json.matches ??
    (Array.isArray(json.pairs) ? json.pairs : undefined);
  const entries = Array.isArray(raw) ? raw : [];
  if (entries.length === 0) return { status: 'UNANSWERED' };

  const usedPairs = new Set<string>();
  let correct = 0;
  let incorrect = 0;
  let duplicate = 0;
  for (const entry of entries) {
    const m = pairMatches(pairs, entry);
    if (!m.correct || !m.pair) {
      incorrect++;
      continue;
    }
    if (usedPairs.has(m.pair.id)) {
      duplicate++;
      continue;
    }
    usedPairs.add(m.pair.id);
    correct++;
  }
  if (correct === pairs.length && incorrect === 0 && duplicate === 0 && entries.length === pairs.length) {
    return { status: 'CORRECT', details: { correct, total: pairs.length } };
  }
  if (correct > 0 && incorrect === 0 && duplicate === 0) {
    if (entries.length < pairs.length) {
      return {
        status: 'PARTIALLY_CORRECT',
        details: { correct, total: pairs.length, incomplete: true },
      };
    }
    return { status: 'PARTIALLY_CORRECT', details: { correct, total: pairs.length } };
  }
  if (correct > 0) {
    return {
      status: 'PARTIALLY_CORRECT',
      details: { correct, incorrect, duplicate, total: pairs.length },
    };
  }
  return {
    status: 'INCORRECT',
    details: { correct: 0, incorrect, duplicate, total: pairs.length },
  };
}

function expectedOrder(cfg: any): string[] {
  const raw =
    cfg.answer ??
    cfg.correctOrder ??
    cfg.order ??
    cfg.correctSequence ??
    cfg.sequenceAnswer;
  return Array.isArray(raw) ? raw.map(String).map((s) => s.trim()).filter(Boolean) : [];
}

function evaluateOrder(cfg: any, result: any, json: Record<string, any>): RawEvaluation {
  const expected = expectedOrder(cfg);
  if (expected.length === 0) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-answer-key' } };
  }
  if (Array.isArray(cfg.items) && cfg.items.length === 0) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-items' } };
  }
  let ordered: string[] = [];
  if (Array.isArray(json.ordered)) ordered = json.ordered.map(String);
  else if (typeof result?.response_text === 'string') {
    ordered = result.response_text.split(',').map((s: string) => s.trim()).filter(Boolean);
  }
  ordered = ordered.map((v) => v.trim()).filter(Boolean);
  if (ordered.length === 0) return { status: 'UNANSWERED' };

  const positionalCorrect = ordered.reduce(
    (sum, item, i) => sum + (i < expected.length && compareText(item, expected[i]) ? 1 : 0),
    0,
  );
  if (
    ordered.length === expected.length &&
    positionalCorrect === expected.length
  ) {
    return { status: 'CORRECT', details: { correctPositions: positionalCorrect, total: expected.length } };
  }
  if (positionalCorrect > 0) {
    return {
      status: 'PARTIALLY_CORRECT',
      details: { correctPositions: positionalCorrect, total: expected.length },
    };
  }
  return {
    status: 'INCORRECT',
    details: { correctPositions: 0, total: expected.length },
  };
}

function resolveGroupSelectedLabels(
  cfg: any,
  json: Record<string, any>,
  result: any,
): string[] {
  const rawTargets: any[] = Array.isArray(cfg.targets)
    ? cfg.targets
    : Array.isArray(cfg.items)
      ? cfg.items
      : [];
  const targetLabels = rawTargets.map((t) => optionMeta(t).label);
  if (Array.isArray(json.selectedLabels)) {
    return json.selectedLabels.map((x: any) => String(x ?? '')).filter(Boolean);
  }
  const raw = Array.isArray(json.selected)
    ? json.selected
    : json.selected !== undefined && json.selected !== null
      ? [json.selected]
      : [];
  const resolved: string[] = [];
  for (const key of raw) {
    const text = String(key ?? '');
    if (!text) continue;
    const directIndex = rawTargets.findIndex((t) => {
      const id = t && typeof t === 'object' ? t.id : undefined;
      return (id !== undefined && String(id) === text) ||
        optionMeta(t).label === text;
    });
    if (directIndex >= 0) {
      resolved.push(targetLabels[directIndex]);
      continue;
    }
    const suffix = /-(\d+)$/.exec(text);
    if (suffix) {
      const idx = Number(suffix[1]);
      if (idx >= 0 && idx < targetLabels.length) {
        resolved.push(targetLabels[idx]);
        continue;
      }
    }
    resolved.push(text);
  }
  if (resolved.length === 0 && typeof result?.response_text === 'string' && result.response_text.trim()) {
    return result.response_text.split(',').map((s: string) => s.trim()).filter(Boolean);
  }
  return resolved;
}

function evaluateGroupSelect(cfg: any, result: any, json: Record<string, any>): RawEvaluation {
  const rawTargets: any[] = Array.isArray(cfg.targets)
    ? cfg.targets
    : Array.isArray(cfg.items)
      ? cfg.items
      : [];
  if (rawTargets.length === 0) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-targets' } };
  }
  const selectLabel = String(cfg.selectLabel ?? cfg.target ?? cfg.answer ?? '').trim();
  if (!selectLabel) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'missing-select-label' } };
  }
  const labels = rawTargets.map((t) => optionMeta(t).label);
  const expectedCount = labels.filter((l) => compareText(l, selectLabel)).length;
  if (expectedCount === 0) {
    return { status: 'INVALID_CONFIGURATION', details: { reason: 'select-label-not-in-targets' } };
  }
  const selected = resolveGroupSelectedLabels(cfg, json, result);
  if (selected.length === 0) return { status: 'UNANSWERED' };
  const correct = selected.filter((l) => compareText(l, selectLabel)).length;
  const wrong = selected.filter((l) => !compareText(l, selectLabel)).length;
  if (correct === expectedCount && wrong === 0 && selected.length === expectedCount) {
    return { status: 'CORRECT', details: { correct, expectedCount } };
  }
  if (correct > 0) {
    return {
      status: 'PARTIALLY_CORRECT',
      details: { correct, wrong, expectedCount, missing: Math.max(0, expectedCount - correct) },
    };
  }
  return { status: 'INCORRECT', details: { correct: 0, wrong, expectedCount } };
}

export function evaluateActivityResponse(
  question: Pick<AssessmentQuestion, 'config' | 'activity_category' | 'activity_title'>,
  result: any,
  options: EvaluationOptions = {},
): ActivityEvaluation {
  const cfg = question.config || {};
  const mode = resolveActivityMode(question);
  const json = parseJson(result?.response_json);
  const attemptNumber = Math.max(1, Math.trunc(options.attemptNumber ?? 1));
  const policy = getFeedbackPolicy(cfg);
  let raw: RawEvaluation;

  if (isTeacherObservedMode(mode)) {
    // Completion of a teacher-observed / creative activity is recorded, but
    // it is never silently converted into an objective correct score.
    if (mode === 'single-click' || mode === 'double-click' || mode === 'right-click') {
      const clicks = Number(json.clicks ?? 0);
      // PRACTICE-mode gesture simplification sends a single tap with
      // alternative:'single-tap' instead of a double/right click. It is a
      // completed teacher-observed response, never UNANSWERED.
      const simplifiedTap =
        json.alternative === 'single-tap' && clicks >= 1;
      const gesture =
        simplifiedTap ||
        (mode === 'single-click'
          ? clicks >= 1
          : mode === 'double-click'
            ? json.doubleClicked === true
            : json.rightClicked === true);
      raw = gesture
        ? { status: 'PENDING_TEACHER_REVIEW', details: { reason: 'teacher-observed-gesture' } }
        : { status: 'UNANSWERED' };
    } else {
      raw = {
        status: 'PENDING_TEACHER_REVIEW',
        details: { reason: 'teacher-observed-activity' },
      };
    }
  } else {
    switch (mode) {
      case 'identify':
      case 'identify-color':
      case 'identify-picture':
      case 'identify-number':
      case 'identify-letter':
      case 'counting':
        raw = evaluateChoice(cfg, result, json, mode);
        break;
      case 'match':
        raw = evaluateMatch(cfg, result, json);
        break;
      case 'order':
        raw = evaluateOrder(cfg, result, json);
        break;
      case 'group-select':
        raw = evaluateGroupSelect(cfg, result, json);
        break;
      case 'free-text':
      case 'type-target':
      case 'enter-key':
      case 'backspace-fix':
        raw = evaluateText(cfg, result, json);
        break;
      default:
        // Unknown custom mode: fall back to text semantics without ever
        // treating a missing answer key as correct.
        raw = evaluateText(cfg, result, json);
        break;
    }
  }

  const { status } = raw;
  const isCorrect =
    status === 'CORRECT' ? true : status === 'INCORRECT' || status === 'PARTIALLY_CORRECT' ? false : null;
  const requiresReview = status === 'PENDING_TEACHER_REVIEW';
  let canRetry = false;
  if (status === 'INCORRECT' || status === 'PARTIALLY_CORRECT' || status === 'UNANSWERED') {
    canRetry =
      policy.allowRetry &&
      (!policy.maxAttempts || attemptNumber < policy.maxAttempts);
  }
  const withhold =
    !policy.showFeedback &&
    (status === 'CORRECT' || status === 'INCORRECT' || status === 'PARTIALLY_CORRECT');
  const feedback = withhold ? FEEDBACK_LINES.recorded : baseFeedback(status);
  const tone: FeedbackTone = withhold ? 'neutral' : baseTone(status);
  const support =
    !withhold &&
    (status === 'INCORRECT' || status === 'PARTIALLY_CORRECT') &&
    attemptNumber >= 2
      ? FEEDBACK_LINES.support
      : undefined;

  return {
    status,
    isCorrect,
    requiresReview,
    canRetry,
    withheld: withhold,
    feedback: { ...feedback },
    tone,
    ...(support ? { support: { ...support } } : {}),
    policy,
    attemptNumber,
    ...(raw.details ? { details: raw.details } : {}),
  };
}

export function statusLabel(status: AnswerStatus | string | null | undefined): string {
  switch (status) {
    case 'CORRECT':
      return 'Correct';
    case 'INCORRECT':
      return 'Incorrect';
    case 'PARTIALLY_CORRECT':
      return 'Partly correct';
    case 'UNANSWERED':
      return 'No answer';
    case 'SKIPPED':
      return 'Skipped';
    case 'INVALID_CONFIGURATION':
      return 'Needs setup';
    case 'PENDING_TEACHER_REVIEW':
      return 'Teacher review';
    default:
      return 'Not graded';
  }
}

export function answerStatusFromAttempt(attempt: {
  is_correct?: number | null;
  response_json?: string | null;
}): AnswerStatus | 'UNGRADED' {
  const json = parseJson(attempt.response_json);
  if (typeof json.answer_status === 'string' && (ANSWER_STATUSES as readonly string[]).includes(json.answer_status)) {
    return json.answer_status as AnswerStatus;
  }
  if (attempt.is_correct === 1) return 'CORRECT';
  if (attempt.is_correct === 0) return 'INCORRECT';
  return 'UNGRADED';
}
