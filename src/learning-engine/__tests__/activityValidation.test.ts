import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateActivityResponse,
  getFeedbackPolicy,
  isTeacherObservedMode,
  resolveActivityMode,
  answerStatusFromAttempt,
  FEEDBACK_LINES,
  statusLabel,
} from '../../lib/activityValidation';
import { QuestionLifecycle } from '../../lib/questionLifecycle';
import {
  openMemoryDb,
  createMemoryDbState,
  createSyntheticStudent,
} from './helpers/adaptiveTestDb';
import { handbookDraft, type Catalogue } from '../curriculum';
import { LiveSession } from '../services/LiveSession';
import { RunnerCapture } from '../events/RunnerCapture';
import type {
  Assessment,
  AssessmentQuestion,
  Attempt,
  Settings,
} from '../../types';

const identifyQ = (config: Record<string, unknown> = {}) => ({
  activity_category: 'Number Activities',
  activity_title: 'Number recognition',
  config: {
    mode: 'identify-number',
    options: ['1', '2', '3', '4'],
    answer: '3',
    ...config,
  },
});

test('identify wrong answer is INCORRECT with gentle retry feedback and never success', () => {
  const wrong = evaluateActivityResponse(identifyQ(), {
    response_json: { selected: '1' },
    response_text: '1',
  });
  assert.equal(wrong.status, 'INCORRECT');
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.canRetry, true);
  assert.equal(wrong.withheld, false);
  assert.equal(wrong.tone, 'retry');
  assert.equal(wrong.feedback.ml, 'ഒന്നുകൂടി ശ്രമിക്കാം');
  assert.equal(wrong.feedback.en, "Let's try one more time.");

  const correct = evaluateActivityResponse(identifyQ(), {
    response_json: { selected: '3' },
    response_text: '3',
  });
  assert.equal(correct.status, 'CORRECT');
  assert.equal(correct.isCorrect, true);
  assert.equal(correct.canRetry, false);
  assert.equal(correct.tone, 'correct');
  assert.equal(correct.feedback.ml, 'വളരെ നന്നായി!');
});

test('missing answer key is INVALID_CONFIGURATION, never treated as correct', () => {
  const missing = evaluateActivityResponse(
    identifyQ({ answer: undefined }),
    { response_json: { selected: '3' } },
  );
  assert.equal(missing.status, 'INVALID_CONFIGURATION');
  assert.equal(missing.isCorrect, null);
  assert.equal(missing.canRetry, false);
  assert.equal(missing.withheld, false);
  assert.equal(missing.tone, 'warning');
  assert.equal(missing.details?.reason, 'missing-answer-key');
});

test('missing count for counting is INVALID_CONFIGURATION', () => {
  const res = evaluateActivityResponse(
    {
      activity_category: 'Number Activities',
      activity_title: 'Count',
      config: { mode: 'counting', answer: '4', options: ['2', '3', '4'] },
    },
    { response_json: { selected: '4' } },
  );
  assert.equal(res.status, 'INVALID_CONFIGURATION');
  assert.equal(res.isCorrect, null);
});

test('counting uses count for display validation and answer for scoring', () => {
  const base = {
    activity_category: 'Number Activities',
    activity_title: 'Count',
    config: { mode: 'counting', count: 4, answer: '4', options: ['2', '3', '4', '5'] },
  };
  assert.equal(
    evaluateActivityResponse(base, { response_json: { selected: '4' } }).status,
    'CORRECT',
  );
  assert.equal(
    evaluateActivityResponse(base, { response_json: { selected: '2' } }).status,
    'INCORRECT',
  );
});

test('unanswered submission is UNANSWERED with null correctness and no retry penalty', () => {
  const res = evaluateActivityResponse(identifyQ(), { response_json: {} });
  assert.equal(res.status, 'UNANSWERED');
  assert.equal(res.isCorrect, null);
  assert.deepEqual(res.feedback, FEEDBACK_LINES.unanswered);

  const strict = evaluateActivityResponse(
    identifyQ({ strictAssessment: true }),
    { response_json: {} },
  );
  assert.equal(strict.status, 'UNANSWERED');
  assert.equal(strict.isCorrect, null);
});

test('second incorrect attempt offers the together support line', () => {
  const first = evaluateActivityResponse(
    identifyQ(),
    { response_json: { selected: '1' } },
    { attemptNumber: 1 },
  );
  assert.equal(first.support, undefined);
  const second = evaluateActivityResponse(
    identifyQ(),
    { response_json: { selected: '2' } },
    { attemptNumber: 2 },
  );
  assert.equal(second.support?.ml, 'നമുക്ക് ഒരുമിച്ച് ചെയ്യാം');
  assert.equal(second.isCorrect, false);
});

test('assessment policy can withhold feedback and restrict retries without changing grading', () => {
  const strict = evaluateActivityResponse(
    identifyQ({ strictAssessment: true }),
    { response_json: { selected: '1' } },
  );
  assert.equal(strict.status, 'INCORRECT');
  assert.equal(strict.isCorrect, false);
  assert.equal(strict.canRetry, false);
  assert.equal(strict.withheld, true);
  assert.deepEqual(strict.feedback, FEEDBACK_LINES.recorded);
  assert.equal(strict.tone, 'neutral');

  const noRetry = evaluateActivityResponse(
    identifyQ({ allowRetry: false }),
    { response_json: { selected: '1' } },
  );
  assert.equal(noRetry.status, 'INCORRECT');
  assert.equal(noRetry.isCorrect, false);
  assert.equal(noRetry.canRetry, false);
  assert.equal(noRetry.withheld, false);

  const maxTwo = evaluateActivityResponse(
    identifyQ({ maxAttempts: 2 }),
    { response_json: { selected: '1' } },
    { attemptNumber: 2 },
  );
  assert.equal(maxTwo.canRetry, false);

  const hidden = evaluateActivityResponse(
    identifyQ({ showFeedback: false }),
    { response_json: { selected: '1' } },
  );
  assert.equal(hidden.withheld, true);
  assert.equal(hidden.isCorrect, false);
});

test('multiple-answer selection distinguishes correct, partial, incorrect and unanswered', () => {
  const q = identifyQ({
    options: ['A', 'B', 'C', 'D'],
    answer: undefined,
    answers: ['A', 'B'],
    multiSelect: true,
  });
  assert.equal(
    evaluateActivityResponse(q, { response_json: { selected: ['A', 'B'] } }).status,
    'CORRECT',
  );
  const partial = evaluateActivityResponse(q, {
    response_json: { selected: ['A'] },
  });
  assert.equal(partial.status, 'PARTIALLY_CORRECT');
  assert.equal(partial.isCorrect, false);
  assert.equal(partial.canRetry, true);

  const extra = evaluateActivityResponse(q, {
    response_json: { selected: ['A', 'B', 'C'] },
  });
  assert.equal(extra.status, 'PARTIALLY_CORRECT');
  assert.equal(extra.isCorrect, false);

  const wrong = evaluateActivityResponse(q, {
    response_json: { selected: ['C', 'D'] },
  });
  assert.equal(wrong.status, 'INCORRECT');
  assert.equal(wrong.isCorrect, false);

  const unanswered = evaluateActivityResponse(q, {
    response_json: { selected: [] },
  });
  assert.equal(unanswered.status, 'UNANSWERED');
  assert.equal(unanswered.isCorrect, null);
});

test('multiple correct options flagged in option objects are preserved', () => {
  const q = identifyQ({
    answer: undefined,
    options: [
      { label: 'A', correct: true },
      { label: 'B' },
      { label: 'C', correct: true },
    ],
    multiSelect: true,
  });
  assert.equal(
    evaluateActivityResponse(q, { response_json: { selected: ['A', 'C'] } })
      .status,
    'CORRECT',
  );
  assert.equal(
    evaluateActivityResponse(q, { response_json: { selected: ['A'] } }).status,
    'PARTIALLY_CORRECT',
  );
});

test('match mode validates every pair and keeps missing keys invalid', () => {
  const q = {
    activity_category: 'Colour Activities',
    activity_title: 'Match the colours',
    config: {
      mode: 'match',
      pairs: [
        { left: 'Red', right: 'Red' },
        { left: 'Blue', right: 'Blue' },
      ],
    },
  };
  assert.equal(
    evaluateActivityResponse(q, {
      response_json: {
        matched: [
          { id: 'p0', left: 'Red', right: 'Red' },
          { id: 'p1', left: 'Blue', right: 'Blue' },
        ],
      },
    }).status,
    'CORRECT',
  );
  const partial = evaluateActivityResponse(q, {
    response_json: {
      matched: [
        { id: 'p0', left: 'Red', right: 'Red' },
        { id: 'p1', left: 'Blue', right: 'Red' },
      ],
    },
  });
  assert.equal(partial.status, 'PARTIALLY_CORRECT');
  assert.equal(partial.isCorrect, false);
  const wrong = evaluateActivityResponse(q, {
    response_json: {
      matched: [{ id: 'p0', left: 'Red', right: 'Blue' }],
    },
  });
  assert.equal(wrong.status, 'INCORRECT');
  assert.equal(wrong.isCorrect, false);
  const empty = evaluateActivityResponse(q, { response_json: { matched: [] } });
  assert.equal(empty.status, 'UNANSWERED');
  assert.equal(empty.isCorrect, null);

  const invalid = evaluateActivityResponse(
    { activity_category: 'Colour Activities', activity_title: 'Match', config: { mode: 'match', pairs: [] } },
    { response_json: { matched: [] } },
  );
  assert.equal(invalid.status, 'INVALID_CONFIGURATION');
  assert.equal(invalid.isCorrect, null);
});

test('order mode distinguishes position-level partial answers and missing key', () => {
  const q = {
    activity_category: 'Number Activities',
    activity_title: 'Arrange numbers',
    config: { mode: 'order', items: ['3', '1', '4', '2'], answer: ['1', '2', '3', '4'] },
  };
  assert.equal(
    evaluateActivityResponse(q, { response_json: { ordered: ['1', '2', '3', '4'] } })
      .status,
    'CORRECT',
  );
  const partial = evaluateActivityResponse(q, {
    response_json: { ordered: ['1', '2', '4', '3'] },
  });
  assert.equal(partial.status, 'PARTIALLY_CORRECT');
  assert.equal(partial.isCorrect, false);
  assert.equal(
    evaluateActivityResponse(q, { response_json: { ordered: ['4', '3', '2', '1'] } })
      .status,
    'INCORRECT',
  );
  assert.equal(
    evaluateActivityResponse(q, { response_json: { ordered: [] } }).status,
    'UNANSWERED',
  );
  const missing = evaluateActivityResponse(
    { ...q, config: { mode: 'order', items: ['3', '1'] } },
    { response_json: { ordered: ['1', '3'] } },
  );
  assert.equal(missing.status, 'INVALID_CONFIGURATION');
  assert.equal(missing.isCorrect, null);
});

test('group-select validates all targets and rejects extra selections', () => {
  const q = {
    activity_category: 'Colour Activities',
    activity_title: 'Tap all the red things',
    config: {
      mode: 'group-select',
      selectLabel: 'Red',
      targets: ['Red', 'Blue', 'Red', 'Green', 'Red'],
    },
  };
  // Renderer sends selection keys (g0, g2, g4) plus resolved labels.
  assert.equal(
    evaluateActivityResponse(q, {
      response_json: {
        selected: ['g0', 'g2', 'g4'],
        selectedLabels: ['Red', 'Red', 'Red'],
      },
    }).status,
    'CORRECT',
  );
  const partial = evaluateActivityResponse(q, {
    response_json: { selected: ['g0', 'g2'], selectedLabels: ['Red', 'Red'] },
  });
  assert.equal(partial.status, 'PARTIALLY_CORRECT');
  assert.equal(partial.isCorrect, false);
  const withExtra = evaluateActivityResponse(q, {
    response_json: {
      selected: ['g0', 'g2', 'g4', 'g1'],
      selectedLabels: ['Red', 'Red', 'Red', 'Blue'],
    },
  });
  assert.equal(withExtra.status, 'PARTIALLY_CORRECT');
  assert.equal(withExtra.isCorrect, false);
  assert.equal(
    evaluateActivityResponse(q, {
      response_json: { selected: ['g1'], selectedLabels: ['Blue'] },
    }).status,
    'INCORRECT',
  );
  assert.equal(
    evaluateActivityResponse(q, { response_json: { selected: [] } }).status,
    'UNANSWERED',
  );
  const noLabel = evaluateActivityResponse(
    { ...q, config: { mode: 'group-select', targets: ['Red', 'Blue'] } },
    { response_json: { selected: ['Red'] } },
  );
  assert.equal(noLabel.status, 'INVALID_CONFIGURATION');
  assert.equal(noLabel.isCorrect, null);
  const absentLabel = evaluateActivityResponse(
    { ...q, config: { mode: 'group-select', selectLabel: 'Purple', targets: ['Red', 'Blue'] } },
    { response_json: { selected: ['Red'] } },
  );
  assert.equal(absentLabel.status, 'INVALID_CONFIGURATION');
});

test('text modes grade only against explicit answer keys and keep review separate', () => {
  const word = {
    activity_category: 'English Letters & Words',
    activity_title: 'Type a word',
    config: { mode: 'type-target', targetText: 'cat' },
  };
  assert.equal(
    evaluateActivityResponse(word, { response_text: 'cat', response_json: { text: 'cat' } })
      .status,
    'CORRECT',
  );
  const wrong = evaluateActivityResponse(word, {
    response_text: 'bat',
    response_json: { text: 'bat' },
  });
  assert.equal(wrong.status, 'INCORRECT');
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.canRetry, true);

  // Empty submission is never an incorrect answer.
  const empty = evaluateActivityResponse(word, {
    response_text: '   ',
    response_json: { text: '   ' },
  });
  assert.equal(empty.status, 'UNANSWERED');
  assert.equal(empty.isCorrect, null);

  // Free text without a key is teacher-observed, never auto-correct.
  const observed = evaluateActivityResponse(
    {
      activity_category: 'Keyboard Operations',
      activity_title: 'Type your name',
      config: { mode: 'free-text' },
    },
    { response_text: 'Arun', response_json: { text: 'Arun' } },
  );
  assert.equal(observed.status, 'PENDING_TEACHER_REVIEW');
  assert.equal(observed.isCorrect, null);
  assert.equal(observed.requiresReview, true);
  assert.equal(observed.canRetry, false);
});

test('teacher-observed and creative activities are pending review, never auto-correct', () => {
  for (const mode of ['free-draw', 'color-shape', 'single-click', 'double-click', 'right-click']) {
    assert.equal(isTeacherObservedMode(mode), true);
  }
  const draw = evaluateActivityResponse(
    { activity_category: 'Drawing & Colouring', activity_title: 'Free drawing', config: { mode: 'free-draw' } },
    { response_text: '[Drawing saved]', response_json: { drawing: true } },
  );
  assert.equal(draw.status, 'PENDING_TEACHER_REVIEW');
  assert.equal(draw.isCorrect, null);

  const shape = evaluateActivityResponse(
    { activity_category: 'Drawing & Colouring', activity_title: 'Colour the heart', config: { mode: 'color-shape' } },
    { response_text: 'Shape colour: #E86C6C', response_json: { shapeColor: '#E86C6C', shape: 'heart' } },
  );
  assert.equal(shape.status, 'PENDING_TEACHER_REVIEW');
  assert.equal(shape.isCorrect, null);

  const single = evaluateActivityResponse(
    { activity_category: 'Mouse Operations', activity_title: 'Single click practice', config: { mode: 'single-click' } },
    { response_json: { clicks: 1 }, response_text: 'clicks=1' },
  );
  assert.equal(single.status, 'PENDING_TEACHER_REVIEW');
  assert.equal(single.isCorrect, null);

  const double = evaluateActivityResponse(
    { activity_category: 'Mouse Operations', activity_title: 'Double click', config: { mode: 'double-click' } },
    { response_json: { clicks: 2, doubleClicked: true, rightClicked: false } },
  );
  assert.equal(double.status, 'PENDING_TEACHER_REVIEW');
  const doublePending = evaluateActivityResponse(
    { activity_category: 'Mouse Operations', activity_title: 'Double click', config: { mode: 'double-click' } },
    { response_json: { clicks: 2, doubleClicked: false, rightClicked: false } },
  );
  assert.equal(doublePending.status, 'UNANSWERED');
  assert.equal(doublePending.isCorrect, null);

  // Adaptive PRACTICE simplification replaces double/right click with one
  // accessible tap. That completed response is teacher-observed, not empty.
  for (const mode of ['double-click', 'right-click']) {
    const simplified = evaluateActivityResponse(
      { activity_category: 'Mouse Operations', activity_title: 'Mouse practice', config: { mode } },
      { response_json: { clicks: 1, doubleClicked: false, rightClicked: false, alternative: 'single-tap' } },
    );
    assert.equal(simplified.status, 'PENDING_TEACHER_REVIEW');
    assert.equal(simplified.isCorrect, null);
    assert.equal(simplified.requiresReview, true);
  }
});

test('policy parsing defaults to supportive retry and respects explicit settings', () => {
  assert.deepEqual(getFeedbackPolicy({}), {
    allowRetry: true,
    showFeedback: true,
  });
  assert.deepEqual(getFeedbackPolicy({ allowRetry: false }), {
    allowRetry: false,
    showFeedback: true,
    maxAttempts: 1,
  });
  assert.equal(getFeedbackPolicy({ maxAttempts: 3 }).allowRetry, true);
  assert.equal(getFeedbackPolicy({ maxAttempts: 1 }).allowRetry, false);
  assert.equal(getFeedbackPolicy({ strictAssessment: true }).showFeedback, false);
});

test('mode resolution preserves explicit mode and infers known categories', () => {
  assert.equal(
    resolveActivityMode({
      activity_category: 'Number Activities',
      activity_title: 'Number recognition',
      config: { mode: 'identify-number' },
    }),
    'identify-number',
  );
  assert.equal(
    resolveActivityMode({
      activity_category: 'Mouse Operations',
      activity_title: 'Right click practice',
      config: {},
    }),
    'right-click',
  );
  assert.equal(
    resolveActivityMode({
      activity_category: 'Computer Awareness',
      activity_title: 'Identify computer parts',
      config: {},
    }),
    'free-text',
  );
});

test('attempt status helpers read explicit answer_status before the tri-state grade', () => {
  assert.equal(answerStatusFromAttempt({ is_correct: 1 }), 'CORRECT');
  assert.equal(answerStatusFromAttempt({ is_correct: 0 }), 'INCORRECT');
  assert.equal(answerStatusFromAttempt({ is_correct: null }), 'UNGRADED');
  const review = answerStatusFromAttempt({
    is_correct: null,
    response_json: JSON.stringify({ answer_status: 'PENDING_TEACHER_REVIEW' }),
  });
  assert.equal(review, 'PENDING_TEACHER_REVIEW');
  assert.equal(statusLabel(review), 'Teacher review');
  assert.equal(statusLabel('CORRECT'), 'Correct');
  assert.equal(statusLabel('INCORRECT'), 'Incorrect');
  assert.equal(statusLabel('PARTIALLY_CORRECT'), 'Partly correct');
  assert.equal(statusLabel('UNANSWERED'), 'No answer');
  assert.equal(statusLabel('SKIPPED'), 'Skipped');
  assert.equal(statusLabel('INVALID_CONFIGURATION'), 'Needs setup');
});

test('question lifecycle enforces valid transitions, blocks double submission and invalidates stale tokens', () => {
  const lc = new QuestionLifecycle();
  assert.equal(lc.current, 'QUESTION_PRESENTED');
  assert.equal(lc.markAwaiting(), true);
  assert.equal(lc.current, 'AWAITING_RESPONSE');

  const token = lc.beginValidation();
  assert.notEqual(token, null);
  assert.equal(lc.current, 'VALIDATING');
  // A rapid second submission while validating is refused.
  assert.equal(lc.beginValidation(), null);
  assert.equal(lc.showFeedback(token! + 1, 'retry'), false);
  assert.equal(lc.showFeedback(token!, 'retry'), true);
  assert.equal(lc.current, 'RETRY_AVAILABLE');

  const retryToken = lc.beginValidation();
  assert.notEqual(retryToken, null);
  assert.equal(lc.showFeedback(retryToken!, 'advance'), true);
  assert.equal(lc.current, 'READY_TO_ADVANCE');
  // Stale callbacks from earlier tokens are rejected.
  assert.equal(lc.showFeedback(retryToken!, 'advance'), false);
  const gen = lc.generation;
  assert.equal(lc.advance(), true);
  assert.equal(lc.current, 'NEXT_QUESTION');
  assert.equal(lc.generation, gen + 1);
  assert.equal(lc.advance(), false);
  // A stale timer carrying the old generation cannot advance a new question.
  lc.reset();
  assert.equal(lc.generation, gen + 2);
  assert.equal(lc.is('QUESTION_PRESENTED'), true);

  // Skipping/advancing from an unanswered presented question is allowed.
  const skip = new QuestionLifecycle();
  skip.reset();
  const skipToken = skip.beginValidation();
  assert.notEqual(skipToken, null);
  assert.equal(skip.showFeedback(skipToken!, 'advance'), true);
  assert.equal(skip.advance(), true);

  // Restart returns to awaiting with a fresh token, invalidating in-flight work.
  const again = new QuestionLifecycle();
  again.reset();
  const t = again.beginValidation();
  const before = again.generation;
  again.restart();
  assert.equal(again.current, 'AWAITING_RESPONSE');
  assert.equal(again.generation, before + 1);
  assert.equal(again.showFeedback(t!, 'advance'), false);
});

test('database preserves tri-state correctness and saves retry rows separately', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S1');
  const assessmentId = 'assess-1';
  db.createAssessment({
    id: assessmentId,
    student_id: 'S1',
    question_set_id: 'set-1',
    folder_name: 'assess-1',
    folder_path: '/synthetic/S1/assess-1',
    status: 'in_progress',
  });
  const qId = db.createAssessmentQuestion({
    assessment_id: assessmentId,
    question_number: 1,
    activity_id: 'builtin-num-recognize',
    folder_path: '/synthetic/S1/assess-1/Question_01',
  });

  const first = db.startAttempt({
    assessment_question_id: qId,
    started_at: new Date().toISOString(),
  }) as Attempt;
  const savedFirst = db.completeAttempt({
    attempt_id: first.id,
    assessment_question_id: qId,
    attempt_number: first.attempt_number,
    completed_at: new Date().toISOString(),
    is_correct: false,
    response_text: '1',
    response_json: { selected: '1', answer_status: 'INCORRECT' },
  }) as Attempt;
  assert.equal(savedFirst.is_correct, 0);

  // Explicit null and undefined both mean ungraded, never incorrect.
  const second = db.startAttempt({ assessment_question_id: qId }) as Attempt;
  const savedSecond = db.completeAttempt({
    attempt_id: second.id,
    assessment_question_id: qId,
    attempt_number: second.attempt_number,
    completed_at: new Date().toISOString(),
    is_correct: true,
    response_text: '3',
    response_json: { selected: '3', answer_status: 'CORRECT' },
  }) as Attempt;
  assert.equal(savedSecond.is_correct, 1);

  const third = db.startAttempt({ assessment_question_id: qId }) as Attempt;
  const savedNull = db.completeAttempt({
    attempt_id: third.id,
    assessment_question_id: qId,
    attempt_number: third.attempt_number,
    completed_at: new Date().toISOString(),
    is_correct: null,
    response_json: { answer_status: 'PENDING_TEACHER_REVIEW' },
  }) as Attempt;
  assert.equal(savedNull.is_correct, null);

  const fourth = db.startAttempt({ assessment_question_id: qId }) as Attempt;
  const savedUndefined = db.completeAttempt({
    attempt_id: fourth.id,
    assessment_question_id: qId,
    attempt_number: fourth.attempt_number,
    completed_at: new Date().toISOString(),
    response_json: { answer_status: 'PENDING_TEACHER_REVIEW' },
  }) as Attempt;
  assert.equal(savedUndefined.is_correct, null);

  const attempts = db.listAttempts(qId) as Attempt[];
  assert.deepEqual(
    attempts.map((a) => [a.attempt_number, a.is_correct]),
    [
      [1, 0],
      [2, 1],
      [3, null],
      [4, null],
    ],
  );

  const csv = db.exportStudentCsv('S1');
  const lines = csv.split('\n');
  assert.ok(lines[0].includes('Result'));
  assert.ok(lines.some((line) => line.includes('Incorrect')));
  assert.ok(lines.some((line) => line.includes('Correct')));
  assert.ok(lines.some((line) => line.includes('Teacher review')));
});

test('question-set item config override is applied when an assessment is created', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S2');
  const set = db.createQuestionSet({
    name: 'Override set',
    items: [
      {
        activity_id: 'builtin-num-recognize',
        config: { answer: '5', prompt: 'Select number 5' },
      },
    ],
  });
  const itemId = set.items[0].id;
  db.createAssessment({
    id: 'assess-2',
    student_id: 'S2',
    question_set_id: set.id,
    question_set_name: set.name,
    folder_name: 'assess-2',
    folder_path: '/synthetic/S2/assess-2',
    status: 'in_progress',
  });
  db.createAssessmentQuestion({
    assessment_id: 'assess-2',
    question_number: 1,
    activity_id: 'builtin-num-recognize',
    question_set_item_id: itemId,
    folder_path: '/synthetic/S2/assess-2/Question_01',
  });
  const questions = db.getAssessmentQuestions('assess-2') as AssessmentQuestion[];
  assert.equal(questions.length, 1);
  assert.equal(questions[0].config.answer, '5');
  assert.equal(questions[0].config.prompt, 'Select number 5');
  // Base built-in fields are preserved.
  assert.equal(questions[0].config.mode, 'identify-number');
  assert.deepEqual(questions[0].config.options, ['1', '2', '3', '4', '5']);
  const evaluated = evaluateActivityResponse(questions[0], {
    response_json: { selected: '5' },
  });
  assert.equal(evaluated.status, 'CORRECT');
});

function reviewed(): Catalogue {
  const c = handbookDraft();
  const o = { ...c.objectives[0], isActive: true };
  const a = c.activities[0];
  o.validationStatus = 'APPROVED';
  o.supportedActivityTypes = ['Picture Matching & Identification'];
  a.validationStatus = 'APPROVED';
  for (const s of c.skills)
    if (o.primarySkillIds.includes(s.skillId)) s.validationStatus = 'APPROVED';
  return {
    ...c,
    objectives: [o, ...c.objectives.slice(1)],
    existingActivities: [
      { id: 'builtin-pic-match', category: o.supportedActivityTypes[0] },
    ],
    mappings: [
      {
        existingActivityId: 'builtin-pic-match',
        curriculumActivityId: a.curriculumActivityId,
        primaryObjectiveId: o.id,
        secondaryObjectiveIds: [],
        intendedSkillIds: o.primarySkillIds,
        mappingStatus: 'APPROVED',
        mappingSource: 'synthetic test only',
        version: '1',
        curriculumContentId: 'fixture',
      },
    ],
  };
}

const testSettings: Settings = {
  voiceNarration: true,
  language: 'both',
  narrationLanguage: 'both',
  musicEnabled: true,
  soundEffects: true,
  reduceMotion: false,
  teacherName: 'test',
  autoAdvance: true,
};

test('retry evidence records each attempt separately, including incorrect then correct', async () => {
  const c = reviewed();
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 's');
  const repo = db.getAdaptiveRepository();
  const assessment = db.createAssessment({
    id: 'a',
    student_id: 's',
    question_set_id: 'set',
    folder_name: 'test',
    folder_path: '/test',
    status: 'in_progress',
  }) as Assessment;
  repo.saveLearningProfile({
    studentId: 's',
    preferences: { profile4B: {} },
    teacherVerified: true,
  });
  const capture = new RunnerCapture(repo, 's', 'a');
  const service = new LiveSession(
    repo as unknown as Window['manovikas']['adaptive'],
    capture,
    c,
  );
  const qId = db.createAssessmentQuestion({
    assessment_id: 'a',
    question_number: 1,
    activity_id: 'builtin-pic-match',
    folder_path: '/q1',
  });
  const q = {
    id: qId,
    assessment_id: 'a',
    question_number: 1,
    activity_id: 'builtin-pic-match',
    config: {
      mode: 'identify',
      options: ['1', '2'],
      answer: '1',
      objectiveId: c.objectives[0].id,
      scope: 'OBJECTIVE_ASSESSMENT',
      mappingVersion: '1',
      curriculumContentId: 'fixture',
    },
  } as AssessmentQuestion;
  capture.begin(q, testSettings);
  const level = capture.current!;
  const plan = await service.prepare(q, level, testSettings);

  // Attempt 1: wrong answer, saved as its own row.
  const first = db.startAttempt({
    assessment_question_id: qId,
    started_at: new Date().toISOString(),
  }) as Attempt;
  level.beginAttempt(first, false);
  const savedFirst = db.completeAttempt({
    attempt_id: first.id,
    assessment_question_id: qId,
    attempt_number: first.attempt_number,
    completed_at: new Date().toISOString(),
    is_correct: false,
    response_text: '2',
    response_json: { selected: '2', answer_status: 'INCORRECT' },
  }) as Attempt;

  // Attempt 2: retry correct. The capture must accept a second attempt on the
  // same trial and keep both ids for evidence verification.
  const second = db.startAttempt({
    assessment_question_id: qId,
    started_at: new Date().toISOString(),
  }) as Attempt;
  level.beginAttempt(second, true);
  const savedSecond = db.completeAttempt({
    attempt_id: second.id,
    assessment_question_id: qId,
    attempt_number: second.attempt_number,
    completed_at: new Date().toISOString(),
    is_correct: true,
    response_text: '1',
    response_json: { selected: '1', answer_status: 'CORRECT' },
  }) as Attempt;

  level.finish(false);
  await service.close(
    plan,
    level,
    assessment,
    q,
    savedSecond,
    false,
    false,
    'NONE',
    [savedFirst],
  );

  const baseline = repo.getStudentBaseline('s', c.objectives[0].id);
  assert.equal(baseline?.sampleSize, 2);
  assert.equal(baseline?.successRate, 0.5);
  const trial = repo.getTrial(level.trialId);
  const meta = trial?.metadata as {
    attempts?: Array<{ id: string; attemptNumber: number }>;
  };
  assert.deepEqual(
    meta.attempts?.map((a) => [a.id, a.attemptNumber]),
    [
      [first.id, 1],
      [second.id, 2],
    ],
  );
});

test('skipped final attempt does not erase or relabel an earlier incorrect attempt', async () => {
  const c = reviewed();
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 's3');
  const repo = db.getAdaptiveRepository();
  const assessment = db.createAssessment({
    id: 'a3',
    student_id: 's3',
    question_set_id: 'set',
    folder_name: 'test3',
    folder_path: '/test3',
    status: 'in_progress',
  }) as Assessment;
  repo.saveLearningProfile({
    studentId: 's3',
    preferences: { profile4B: {} },
    teacherVerified: true,
  });
  const capture = new RunnerCapture(repo, 's3', 'a3');
  const service = new LiveSession(
    repo as unknown as Window['manovikas']['adaptive'],
    capture,
    c,
  );
  const qId = db.createAssessmentQuestion({
    assessment_id: 'a3',
    question_number: 1,
    activity_id: 'builtin-pic-match',
    folder_path: '/q3',
  });
  const q = {
    id: qId,
    assessment_id: 'a3',
    question_number: 1,
    activity_id: 'builtin-pic-match',
    config: {
      mode: 'identify',
      options: ['1', '2'],
      answer: '1',
      objectiveId: c.objectives[0].id,
      scope: 'OBJECTIVE_ASSESSMENT',
      mappingVersion: '1',
      curriculumContentId: 'fixture',
    },
  } as AssessmentQuestion;
  capture.begin(q, testSettings);
  const level = capture.current!;
  const plan = await service.prepare(q, level, testSettings);

  const first = db.startAttempt({
    assessment_question_id: qId,
    started_at: new Date().toISOString(),
  }) as Attempt;
  level.beginAttempt(first, false);
  const savedFirst = db.completeAttempt({
    attempt_id: first.id,
    assessment_question_id: qId,
    attempt_number: first.attempt_number,
    completed_at: new Date().toISOString(),
    is_correct: false,
    response_text: '2',
    response_json: { selected: '2', answer_status: 'INCORRECT' },
  }) as Attempt;

  const skippedAttempt = db.startAttempt({
    assessment_question_id: qId,
    started_at: new Date().toISOString(),
  }) as Attempt;
  level.beginAttempt(skippedAttempt, true);
  const savedSkipped = db.completeAttempt({
    attempt_id: skippedAttempt.id,
    assessment_question_id: qId,
    attempt_number: skippedAttempt.attempt_number,
    completed_at: new Date().toISOString(),
    response_json: { answer_status: 'SKIPPED' },
  }) as Attempt;
  assert.equal(savedSkipped.is_correct, null);

  level.finish(true);
  await service.close(
    plan,
    level,
    assessment,
    q,
    savedSkipped,
    true,
    false,
    'NONE',
    [savedFirst],
  );

  const baseline = repo.getStudentBaseline('s3', c.objectives[0].id);
  // The graded window contains the incorrect first attempt; the skip is not
  // counted as success or as a zero.
  assert.equal(baseline?.sampleSize, 1);
  assert.equal(baseline?.successRate, 0);
  const records = repo.getGradedWindow('s3', c.objectives[0].id, 10);
  assert.deepEqual(
    records.map((r) => [r.attemptNumber, r.outcome]),
    [[1, 'INCORRECT']],
  );
});
