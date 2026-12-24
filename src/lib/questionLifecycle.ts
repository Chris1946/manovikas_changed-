/**
 * Explicit per-question lifecycle used by the student runner.
 *
 * QUESTION_PRESENTED
 *   -> AWAITING_RESPONSE
 *   -> VALIDATING
 *   -> SHOWING_FEEDBACK
 *   -> RETRY_AVAILABLE -> AWAITING_RESPONSE (another attempt)
 *   -> READY_TO_ADVANCE -> NEXT_QUESTION
 *
 * Transitions outside this graph are rejected. Every validation/feedback
 * callback captures the generation token so a stale timer or callback from a
 * previous round/submission can be ignored safely.
 */
export const QUESTION_STAGES = [
  'QUESTION_PRESENTED',
  'AWAITING_RESPONSE',
  'VALIDATING',
  'SHOWING_FEEDBACK',
  'RETRY_AVAILABLE',
  'READY_TO_ADVANCE',
  'NEXT_QUESTION',
] as const;

export type QuestionStage = (typeof QUESTION_STAGES)[number];

const ALLOWED: Record<QuestionStage, readonly QuestionStage[]> = {
  QUESTION_PRESENTED: ['AWAITING_RESPONSE', 'NEXT_QUESTION'],
  AWAITING_RESPONSE: ['VALIDATING', 'NEXT_QUESTION'],
  VALIDATING: ['SHOWING_FEEDBACK', 'RETRY_AVAILABLE', 'READY_TO_ADVANCE', 'AWAITING_RESPONSE', 'NEXT_QUESTION'],
  SHOWING_FEEDBACK: ['RETRY_AVAILABLE', 'READY_TO_ADVANCE', 'AWAITING_RESPONSE', 'NEXT_QUESTION'],
  RETRY_AVAILABLE: ['AWAITING_RESPONSE', 'VALIDATING', 'READY_TO_ADVANCE', 'NEXT_QUESTION'],
  READY_TO_ADVANCE: ['NEXT_QUESTION', 'AWAITING_RESPONSE'],
  NEXT_QUESTION: ['QUESTION_PRESENTED'],
};

export class QuestionLifecycle {
  private stage: QuestionStage = 'QUESTION_PRESENTED';
  private token = 0;

  get current(): QuestionStage {
    return this.stage;
  }

  /** Increments whenever a new question/round or advance starts. */
  get generation(): number {
    return this.token;
  }

  is(next: QuestionStage): boolean {
    return this.stage === next;
  }

  canTransition(next: QuestionStage): boolean {
    return ALLOWED[this.stage].includes(next);
  }

  transition(next: QuestionStage): boolean {
    if (!this.canTransition(next)) return false;
    if (next === 'NEXT_QUESTION') this.token++;
    this.stage = next;
    return true;
  }

  /** Starts a fresh question at QUESTION_PRESENTED with a new token. */
  reset(): void {
    this.stage = 'QUESTION_PRESENTED';
    this.token++;
  }

  /** Resets the same question to a fresh response attempt (e.g. Try again). */
  restart(): void {
    this.stage = 'AWAITING_RESPONSE';
    this.token++;
  }

  markAwaiting(): boolean {
    if (this.stage === 'AWAITING_RESPONSE') return true;
    return this.transition('AWAITING_RESPONSE');
  }

  /**
   * Begins validating a response. Refuses double submissions unless the
   * previous feedback explicitly returned to RETRY_AVAILABLE/AWAITING.
   */
  beginValidation(): number | null {
    if (this.stage === 'QUESTION_PRESENTED') {
      if (!this.transition('AWAITING_RESPONSE')) return null;
    }
    if (this.stage === 'RETRY_AVAILABLE' || this.stage === 'SHOWING_FEEDBACK') {
      if (!this.transition('AWAITING_RESPONSE')) return null;
    }
    if (this.stage !== 'AWAITING_RESPONSE') return null;
    if (!this.transition('VALIDATING')) return null;
    return this.token;
  }

  showFeedback(token: number, outcome: 'retry' | 'advance' | 'unanswered'): boolean {
    if (token !== this.token || this.stage !== 'VALIDATING') return false;
    if (!this.transition('SHOWING_FEEDBACK')) return false;
    if (outcome === 'retry') return this.transition('RETRY_AVAILABLE');
    if (outcome === 'advance') return this.transition('READY_TO_ADVANCE');
    return this.transition('AWAITING_RESPONSE');
  }

  beginRetry(): boolean {
    if (this.stage === 'RETRY_AVAILABLE') return this.transition('AWAITING_RESPONSE');
    return this.stage === 'AWAITING_RESPONSE';
  }

  advance(): boolean {
    if (this.stage === 'NEXT_QUESTION') return false;
    if (this.stage !== 'READY_TO_ADVANCE') {
      if (!this.transition('READY_TO_ADVANCE')) return false;
    }
    return this.transition('NEXT_QUESTION');
  }
}
