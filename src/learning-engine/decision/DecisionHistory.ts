import { v4 as uuidv4 } from 'uuid';
import type { SessionId } from '../types/Identifiers';
import type {
  DecisionRecord,
  DecisionRecordRuleId,
  DecisionResolution,
  DecisionStatus,
  TeacherResolutionStatus,
} from './DecisionTypes';
import { TEACHER_RESOLUTION_STATUSES } from './DecisionTypes';

/**
 * Append-only in-memory decision history for the Task 4 decision engine.
 *
 * - Decisions are stored in the order they were produced.
 * - `PROPOSED` (awaiting teacher approval), `APPLIED`, `REJECTED` and
 *   `NO_ACTION` records are logged separately and can be queried by status.
 * - Fired evidence keys (`APPLIED` / `PROPOSED` only) prevent the same
 *   evidence from firing repeatedly.
 * - Per-rule cooldown timestamps are tracked from fired records.
 * - Teacher approvals/rejections are kept as separate resolution records so
 *   the original decision records are never mutated.
 *
 * Nothing is persisted to the database in Task 4.
 */

export interface DecisionHistoryDependencies {
  /** UTC ISO-8601 timestamp; defaults to new Date().toISOString(). */
  readonly utcNow?: () => string;
  /** Resolution id generator; defaults to `res_<uuid>`. */
  readonly generateResolutionId?: () => string;
}

export interface DecisionResolutionInput {
  readonly resolvedAt?: string;
  readonly reason?: string;
  readonly approvedBy?: string;
}

function parseTimeMs(value: string): number | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function evidenceStorageKey(ruleId: DecisionRecordRuleId, evidenceKey: string): string {
  return `${ruleId}::${evidenceKey}`;
}

export class DecisionHistory {
  private readonly decisions: DecisionRecord[] = [];
  private readonly resolutions: DecisionResolution[] = [];
  private readonly firedEvidenceKeys = new Set<string>();
  private readonly lastFiredAtMs = new Map<DecisionRecordRuleId, number>();
  private readonly utcNow: () => string;
  private readonly generateResolutionId: () => string;

  constructor(dependencies: DecisionHistoryDependencies = {}) {
    this.utcNow = dependencies.utcNow ?? (() => new Date().toISOString());
    this.generateResolutionId =
      dependencies.generateResolutionId ?? (() => `res_${uuidv4()}`);
  }

  /** Appends one decision and updates fired-evidence/cooldown indexes. */
  record(decision: DecisionRecord): void {
    this.decisions.push(decision);
    if (
      (decision.decisionStatus === 'APPLIED' ||
        decision.decisionStatus === 'PROPOSED') &&
      decision.evidenceKey !== null
    ) {
      this.firedEvidenceKeys.add(
        evidenceStorageKey(decision.ruleId, decision.evidenceKey),
      );
      const ms = parseTimeMs(decision.timestamp);
      if (ms !== null) {
        const previous = this.lastFiredAtMs.get(decision.ruleId);
        this.lastFiredAtMs.set(
          decision.ruleId,
          previous === undefined ? ms : Math.max(previous, ms),
        );
      }
    }
  }

  getAll(): readonly DecisionRecord[] {
    return [...this.decisions];
  }

  getDecisionsByStatus(status: DecisionStatus): readonly DecisionRecord[] {
    return this.decisions.filter(
      (decision) => decision.decisionStatus === status,
    );
  }

  getProposedDecisions(): readonly DecisionRecord[] {
    return this.getDecisionsByStatus('PROPOSED');
  }

  getAppliedDecisions(): readonly DecisionRecord[] {
    return this.getDecisionsByStatus('APPLIED');
  }

  getRejectedDecisions(): readonly DecisionRecord[] {
    return this.getDecisionsByStatus('REJECTED');
  }

  getNoActionDecisions(): readonly DecisionRecord[] {
    return this.getDecisionsByStatus('NO_ACTION');
  }

  getDecision(decisionId: string): DecisionRecord | null {
    return this.decisions.find((decision) => decision.decisionId === decisionId) ?? null;
  }

  hasFiredEvidence(
    ruleId: DecisionRecordRuleId,
    evidenceKey: string | null,
  ): boolean {
    if (evidenceKey === null) return false;
    return this.firedEvidenceKeys.has(evidenceStorageKey(ruleId, evidenceKey));
  }

  getLastFiredAtMs(ruleId: DecisionRecordRuleId): number | null {
    return this.lastFiredAtMs.get(ruleId) ?? null;
  }

  /**
   * True while the rule is still inside its cooldown window after a fired
   * (APPLIED or PROPOSED) decision.
   */
  isInCooldown(
    ruleId: DecisionRecordRuleId,
    nowMs: number,
    cooldownMs: number,
  ): boolean {
    if (cooldownMs <= 0) return false;
    const last = this.lastFiredAtMs.get(ruleId);
    if (last === undefined) return false;
    return nowMs - last < cooldownMs;
  }

  /**
   * Records a teacher approval/rejection for a PROPOSED decision. Returns
   * null when the decision does not exist, is not PROPOSED, or has already
   * been resolved. The original decision record is never mutated.
   */
  recordResolution(
    decisionId: string,
    status: TeacherResolutionStatus,
    input: DecisionResolutionInput = {},
  ): DecisionResolution | null {
    if (!(TEACHER_RESOLUTION_STATUSES as readonly string[]).includes(status)) {
      throw new RangeError(`Unsupported resolution status: ${String(status)}`);
    }
    const decision = this.getDecision(decisionId);
    if (!decision || decision.decisionStatus !== 'PROPOSED') return null;
    if (this.resolutions.some((item) => item.decisionId === decisionId)) {
      return null;
    }
    const resolution: DecisionResolution = {
      resolutionId: this.generateResolutionId(),
      decisionId,
      status,
      resolvedAt: input.resolvedAt ?? this.utcNow(),
      ...(input.reason !== undefined ? { reason: input.reason } : {}),
      ...(input.approvedBy !== undefined
        ? { approvedBy: input.approvedBy }
        : {}),
    };
    this.resolutions.push(resolution);
    return { ...resolution };
  }

  getResolutions(decisionId?: string): readonly DecisionResolution[] {
    const matching =
      decisionId === undefined
        ? this.resolutions
        : this.resolutions.filter((item) => item.decisionId === decisionId);
    return matching.map((item) => ({ ...item }));
  }

  /**
   * True when a teacher rejected a decision produced by `ruleId` in the given
   * session. Rejected rules are not proposed again in that session.
   */
  isRuleRejectedByTeacher(
    sessionId: SessionId,
    ruleId: DecisionRecordRuleId,
  ): boolean {
    return this.resolutions.some((resolution) => {
      if (resolution.status !== 'REJECTED') return false;
      const decision = this.getDecision(resolution.decisionId);
      return (
        decision !== null &&
        decision.sessionId === sessionId &&
        decision.ruleId === ruleId
      );
    });
  }

  /** Clears all in-memory history (intended for tests/demo reset). */
  clear(): void {
    this.decisions.length = 0;
    this.resolutions.length = 0;
    this.firedEvidenceKeys.clear();
    this.lastFiredAtMs.clear();
  }
}
