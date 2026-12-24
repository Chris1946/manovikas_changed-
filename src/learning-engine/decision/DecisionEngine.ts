import { v4 as uuidv4 } from 'uuid';
import {
  DecisionHistory,
  type DecisionResolutionInput,
} from './DecisionHistory';
import {
  compareDecisionPriority,
  getRulePriority,
} from './DecisionPriority';
import {
  getRuleCooldownMs,
  resolveDecisionRuleConfig,
  type DecisionRuleConfig,
  type DecisionRuleConfigOverrides,
} from './DecisionRuleConfig';
import {
  createRuleEvaluationContext,
  evaluateDecisionRules,
  type DecisionInput,
  type RuleEvaluation,
} from './DecisionRules';
import {
  DECISION_RULE_IDS,
  RULE_VERSION,
  applyConfigurationChanges,
  clonePresentationSettings,
  getChangedVariables,
  type DecisionEvidence,
  type DecisionRecord,
  type DecisionResolution,
  type DecisionStatus,
  type DecisionRecordRuleId,
  type PresentationSettings,
  type RecommendedActionType,
  type TeacherResolutionStatus,
} from './DecisionTypes';

export interface DecisionEngineDependencies {
  /** UTC ISO-8601 clock used when `input.now` is omitted. */
  readonly utcNow?: () => string;
  /** Decision id generator; defaults to `dec_<uuid>`. */
  readonly generateDecisionId?: () => string;
  /** Resolution id generator; defaults to `res_<uuid>`. */
  readonly generateResolutionId?: () => string;
}

export interface DecisionEngineOptions {
  /** Global configurable thresholds/policy (per-evaluation overrides may add). */
  readonly config?: DecisionRuleConfigOverrides;
  readonly dependencies?: DecisionEngineDependencies;
  /** Optional pre-built history (useful for inspection/testing). */
  readonly history?: DecisionHistory;
}

export interface DecisionEvaluation {
  /**
   * The selected decision outcome for this evaluation: the highest-priority
   * eligible decision, an observation-only R013 record when it is the only
   * outcome, or a `NO_ACTION` fallback.
   */
  readonly primaryDecision: DecisionRecord;
  /** All decisions produced in this evaluation (primary, rejected, passive). */
  readonly decisions: readonly DecisionRecord[];
  readonly appliedDecisions: readonly DecisionRecord[];
  readonly proposedDecisions: readonly DecisionRecord[];
  readonly rejectedDecisions: readonly DecisionRecord[];
  readonly noActionDecisions: readonly DecisionRecord[];
  /**
   * Configuration after applying only `APPLIED` decisions. `PROPOSED`
   * (teacher-approval-required) changes are never included here.
   */
  readonly effectiveConfiguration: PresentationSettings;
  readonly timestamp: string;
}

interface EligibleCandidate {
  readonly evaluation: RuleEvaluation;
  readonly proposedConfiguration: PresentationSettings;
}

function buildDecisionRecord(
  input: DecisionInput,
  timestamp: string,
  previous: PresentationSettings,
  generateDecisionId: () => string,
  fields: {
    readonly evaluation: RuleEvaluation | null;
    readonly ruleId: DecisionRecordRuleId;
    readonly priority: number;
    readonly recommendedAction: RecommendedActionType;
    readonly reason: string;
    readonly evidence: DecisionEvidence;
    readonly proposedConfiguration: PresentationSettings;
    readonly requiresTeacherApproval: boolean;
    readonly decisionStatus: DecisionStatus;
    readonly evidenceKey: string | null;
  },
): DecisionRecord {
  return {
    decisionId: generateDecisionId(),
    ruleId: fields.ruleId,
    ruleVersion: fields.evaluation?.ruleVersion ?? RULE_VERSION,
    sessionId: input.session.id,
    trialId: input.currentTrial?.id ?? null,
    studentId: input.session.config.studentId,
    objectiveId: input.currentTrial?.objectiveId ?? null,
    timestamp,
    priority: fields.priority,
    recommendedAction: fields.recommendedAction,
    reason: fields.reason,
    evidence: fields.evidence,
    previousConfiguration: clonePresentationSettings(previous),
    proposedConfiguration: clonePresentationSettings(fields.proposedConfiguration),
    changedVariables: getChangedVariables(previous, fields.proposedConfiguration),
    requiresTeacherApproval: fields.requiresTeacherApproval,
    decisionStatus: fields.decisionStatus,
    evidenceKey: fields.evidenceKey,
  };
}

/**
 * Deterministic, explainable, rule-based adaptive decision engine (Task 4).
 *
 * Pure rule functions (`DecisionRules.ts`) evaluate a snapshot; this class
 * applies priority conflict resolution, one-adaptation-variable-at-a-time
 * gating, duplicate-evidence prevention, cooldowns, teacher-approval policy
 * and status logging. It is independent of React, Electron, DOM and the
 * database. Nothing is persisted or auto-applied to any UI/DB in Task 4.
 */
export class DecisionEngine {
  readonly history: DecisionHistory;
  private readonly baseConfig: DecisionRuleConfig;
  private readonly utcNow: () => string;
  private readonly generateDecisionId: () => string;

  constructor(options: DecisionEngineOptions = {}) {
    this.baseConfig = resolveDecisionRuleConfig(options.config ?? {});
    const dependencies = options.dependencies ?? {};
    this.utcNow = dependencies.utcNow ?? (() => new Date().toISOString());
    this.generateDecisionId =
      dependencies.generateDecisionId ?? (() => `dec_${uuidv4()}`);
    this.history =
      options.history ??
      new DecisionHistory({
        ...(dependencies.utcNow ? { utcNow: dependencies.utcNow } : {}),
        ...(dependencies.generateResolutionId
          ? { generateResolutionId: dependencies.generateResolutionId }
          : {}),
      });
  }

  /** Returns the resolved global config (per-evaluation overrides not included). */
  getConfig(): DecisionRuleConfig {
    return this.baseConfig;
  }

  getHistory(): DecisionHistory {
    return this.history;
  }

  /**
   * Evaluates all rules for one snapshot and logs every produced decision.
   * The method does not mutate session/trial/input objects.
   */
  evaluate(input: DecisionInput): DecisionEvaluation {
    const timestamp = input.now ?? this.utcNow();
    const config = resolveDecisionRuleConfig(
      input.thresholds ?? {},
      this.baseConfig,
    );
    const context = createRuleEvaluationContext(input, config, timestamp);
    const previous = clonePresentationSettings(context.presentationSettings);
    const evaluations = evaluateDecisionRules(context);

    const decisions: DecisionRecord[] = [];
    const passiveRecords: DecisionRecord[] = [];
    const eligible: EligibleCandidate[] = [];

    const pushRejected = (
      evaluation: RuleEvaluation,
      reason: string,
      evidence: DecisionEvidence = evaluation.evidence,
    ): void => {
      decisions.push(
        buildDecisionRecord(input, timestamp, previous, this.generateDecisionId, {
          evaluation,
          ruleId: evaluation.ruleId,
          priority: evaluation.priority,
          recommendedAction: evaluation.recommendedAction,
          reason,
          evidence,
          proposedConfiguration: previous,
          requiresTeacherApproval: evaluation.requiresTeacherApproval,
          decisionStatus: 'REJECTED',
          evidenceKey: evaluation.evidenceKey,
        }),
      );
    };

    for (const evaluation of evaluations) {
      const ruleId = evaluation.ruleId;

      if (evaluation.status === 'NOT_APPLICABLE' || evaluation.status === 'INSUFFICIENT_DATA') {
        continue;
      }

      if (evaluation.status === 'REJECTED') {
        decisions.push(
          buildDecisionRecord(input, timestamp, previous, this.generateDecisionId, {
            evaluation,
            ruleId,
            priority: evaluation.priority,
            recommendedAction: evaluation.recommendedAction,
            reason: evaluation.reason,
            evidence: evaluation.evidence,
            proposedConfiguration: previous,
            requiresTeacherApproval: evaluation.requiresTeacherApproval,
            decisionStatus: 'REJECTED',
            evidenceKey: evaluation.evidenceKey,
          }),
        );
        continue;
      }

      if (evaluation.status === 'PASSIVE') {
        if (evaluation.changes.length > 0) {
          pushRejected(
            evaluation,
            'Observation-only rule attempted a configuration change; no change was applied.',
          );
          continue;
        }
        if (this.history.isRuleRejectedByTeacher(input.session.id, ruleId)) {
          pushRejected(
            evaluation,
            `Teacher rejected ${ruleId} for this session; not recorded again.`,
          );
          continue;
        }
        if (this.history.hasFiredEvidence(ruleId, evaluation.evidenceKey)) {
          pushRejected(
            evaluation,
            `Same evidence already evaluated for ${ruleId}; repeated firing prevented.`,
          );
          continue;
        }
        const cooldownMs = getRuleCooldownMs(config, ruleId);
        if (this.history.isInCooldown(ruleId, context.nowMs, cooldownMs)) {
          pushRejected(
            evaluation,
            `Rule ${ruleId} is in cooldown (${cooldownMs} ms).`,
          );
          continue;
        }
        const record = buildDecisionRecord(
          input,
          timestamp,
          previous,
          this.generateDecisionId,
          {
            evaluation,
            ruleId,
            priority: evaluation.priority,
            recommendedAction: evaluation.recommendedAction,
            reason: evaluation.reason,
            evidence: evaluation.evidence,
            proposedConfiguration: previous,
            requiresTeacherApproval: evaluation.requiresTeacherApproval,
            decisionStatus: 'APPLIED',
            evidenceKey: evaluation.evidenceKey,
          },
        );
        decisions.push(record);
        passiveRecords.push(record);
        continue;
      }

      // CANDIDATE
      if (this.history.isRuleRejectedByTeacher(input.session.id, ruleId)) {
        pushRejected(
          evaluation,
          `Teacher rejected ${ruleId} for this session; not proposed again.`,
        );
        continue;
      }
      if (this.history.hasFiredEvidence(ruleId, evaluation.evidenceKey)) {
        pushRejected(
          evaluation,
          `Same evidence already evaluated for ${ruleId}; repeated firing prevented.`,
        );
        continue;
      }
      const cooldownMs = getRuleCooldownMs(config, ruleId);
      if (this.history.isInCooldown(ruleId, context.nowMs, cooldownMs)) {
        const lastFired = this.history.getLastFiredAtMs(ruleId);
        const remainingMs =
          lastFired === null ? cooldownMs : Math.max(0, cooldownMs - (context.nowMs - lastFired));
        pushRejected(
          evaluation,
          `Rule ${ruleId} is in cooldown; ${remainingMs} ms remaining.`,
          { ...evaluation.evidence, cooldownRemainingMs: remainingMs },
        );
        continue;
      }

      // Global one-adaptation-variable-at-a-time gate. Immediate student
      // controls (R001/R002) may carry more changes if ever required.
      if (
        evaluation.changes.length > 1 &&
        ruleId !== 'R001' &&
        ruleId !== 'R002'
      ) {
        pushRejected(
          evaluation,
          'Decision changes multiple adaptation variables; only one adaptation variable may change at a time.',
          {
            ...evaluation.evidence,
            requestedVariables: evaluation.changes.map((change) => change.variable),
          },
        );
        continue;
      }

      const proposed = applyConfigurationChanges(previous, evaluation.changes);
      const changed = getChangedVariables(previous, proposed);
      if (evaluation.changes.length === 0 && changed.length > 0) {
        pushRejected(
          evaluation,
          'Decision produced an unexplained configuration difference.',
        );
        continue;
      }
      eligible.push({ evaluation, proposedConfiguration: proposed });
    }

    const sortedEligible = [...eligible].sort((a, b) =>
      compareDecisionPriority(
        { priority: a.evaluation.priority, ruleId: a.evaluation.ruleId },
        { priority: b.evaluation.priority, ruleId: b.evaluation.ruleId },
      ),
    );

    let effectiveConfiguration = previous;
    let primaryDecision: DecisionRecord;

    if (sortedEligible.length > 0) {
      const selected = sortedEligible[0];
      if (!selected) {
        throw new Error('Decision selection failed: no candidate available.');
      }
      const selectedEval = selected.evaluation;
      const proposed = selected.proposedConfiguration;
      const status: DecisionStatus = selectedEval.requiresTeacherApproval
        ? 'PROPOSED'
        : 'APPLIED';
      if (status === 'APPLIED') {
        effectiveConfiguration = proposed;
      }
      const primary = buildDecisionRecord(
        input,
        timestamp,
        previous,
        this.generateDecisionId,
        {
          evaluation: selectedEval,
          ruleId: selectedEval.ruleId,
          priority: selectedEval.priority,
          recommendedAction: selectedEval.recommendedAction,
          reason: selectedEval.reason,
          evidence: selectedEval.evidence,
          proposedConfiguration: proposed,
          requiresTeacherApproval: selectedEval.requiresTeacherApproval,
          decisionStatus: status,
          evidenceKey: selectedEval.evidenceKey,
        },
      );
      decisions.push(primary);
      primaryDecision = primary;

      for (const deferred of sortedEligible.slice(1)) {
        const deferredEval = deferred.evaluation;
        decisions.push(
          buildDecisionRecord(
            input,
            timestamp,
            previous,
            this.generateDecisionId,
            {
              evaluation: deferredEval,
              ruleId: deferredEval.ruleId,
              priority: deferredEval.priority,
              recommendedAction: deferredEval.recommendedAction,
              reason: `Suppressed by higher-priority rule ${selectedEval.ruleId} (${selectedEval.recommendedAction}); only one adaptation variable may change at a time.`,
              evidence: {
                ...deferredEval.evidence,
                suppressedByRuleId: selectedEval.ruleId,
                suppressedByDecisionId: primary.decisionId,
              },
              proposedConfiguration: previous,
              requiresTeacherApproval: deferredEval.requiresTeacherApproval,
              decisionStatus: 'REJECTED',
              evidenceKey: deferredEval.evidenceKey,
            },
          ),
        );
      }
    } else if (passiveRecords.length > 0) {
      const firstPassive = passiveRecords[0];
      if (!firstPassive) {
        throw new Error('Decision selection failed: no passive record available.');
      }
      primaryDecision = firstPassive;
    } else {
      const insufficientDataRules = evaluations
        .filter((evaluation) => evaluation.status === 'INSUFFICIENT_DATA')
        .map((evaluation) => evaluation.ruleId);
      const reason =
        insufficientDataRules.length > 0
          ? `No action: insufficient data for ${insufficientDataRules.join(', ')} and no other rule condition was met.`
          : 'No action: no decision rule condition was met.';
      const fallback: DecisionRecord = {
        decisionId: this.generateDecisionId(),
        ruleId: 'NO_ACTION',
        ruleVersion: RULE_VERSION,
        sessionId: input.session.id,
        trialId: input.currentTrial?.id ?? null,
        studentId: input.session.config.studentId,
        objectiveId: input.currentTrial?.objectiveId ?? null,
        timestamp,
        priority: getRulePriority('NO_ACTION'),
        recommendedAction: 'NO_ACTION',
        reason,
        evidence: {
          evaluatedRules: [...DECISION_RULE_IDS],
          insufficientDataRules,
          appliedAnyChange: false,
        },
        previousConfiguration: clonePresentationSettings(previous),
        proposedConfiguration: clonePresentationSettings(previous),
        changedVariables: [],
        requiresTeacherApproval: false,
        decisionStatus: 'NO_ACTION',
        evidenceKey: null,
      };
      decisions.push(fallback);
      primaryDecision = fallback;
    }

    const orderedDecisions = [...decisions].sort((a, b) =>
      compareDecisionPriority(
        { priority: a.priority, ruleId: a.ruleId },
        { priority: b.priority, ruleId: b.ruleId },
      ),
    );
    for (const record of orderedDecisions) {
      this.history.record(record);
    }

    return {
      primaryDecision,
      decisions: orderedDecisions,
      appliedDecisions: orderedDecisions.filter(
        (record) => record.decisionStatus === 'APPLIED',
      ),
      proposedDecisions: orderedDecisions.filter(
        (record) => record.decisionStatus === 'PROPOSED',
      ),
      rejectedDecisions: orderedDecisions.filter(
        (record) => record.decisionStatus === 'REJECTED',
      ),
      noActionDecisions: orderedDecisions.filter(
        (record) => record.decisionStatus === 'NO_ACTION',
      ),
      effectiveConfiguration: clonePresentationSettings(effectiveConfiguration),
      timestamp,
    };
  }

  /** Records teacher approval for a PROPOSED decision (does not mutate it). */
  approveDecision(
    decisionId: string,
    input: DecisionResolutionInput = {},
  ): DecisionResolution | null {
    return this.history.recordResolution(decisionId, 'APPROVED', input);
  }

  /**
   * Records teacher rejection for a PROPOSED decision. The same rule is not
   * proposed again in that session.
   */
  rejectDecision(
    decisionId: string,
    input: DecisionResolutionInput = {},
  ): DecisionResolution | null {
    return this.history.recordResolution(decisionId, 'REJECTED', input);
  }

  /** Generic alias for `DecisionHistory.recordResolution`. */
  resolveDecision(
    decisionId: string,
    status: TeacherResolutionStatus,
    input: DecisionResolutionInput = {},
  ): DecisionResolution | null {
    return this.history.recordResolution(decisionId, status, input);
  }
}
