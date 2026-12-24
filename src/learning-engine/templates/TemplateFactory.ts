import type {
  ActivityInstance,
  TemplateConfiguration,
} from './ActivityTemplate';
import { validateTemplateConfiguration } from './TemplateValidator';
import { createGuidedProgress } from './guided/GuidedActivityTemplate';

/**
 * Deterministic instance preparation (Task 1B.3B). Randomness is injectable
 * so tests and teacher previews are repeatable.
 */

/** Small seeded PRNG (mulberry32) for repeatable arrangements. */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates using the injected random source. */
export function shuffleWith<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export interface CreateInstanceOptions {
  rng?: () => number;
  instanceId?: string;
}

/**
 * Validates a configuration, then prepares a deterministic activity
 * instance. Invalid configurations are rejected rather than partially built.
 */
export function createActivityInstance(
  config: TemplateConfiguration,
  options: CreateInstanceOptions = {},
): ActivityInstance {
  const { errors } = validateTemplateConfiguration(config);
  if (errors.length) throw new Error(errors.join('\n'));
  const rng = options.rng ?? Math.random;
  let prepared: Record<string, unknown>;
  switch (config.kind) {
    case 'MATCHING': {
      const pairCount =
        config.difficultyConfiguration.pairCount ?? config.pairs.length;
      const pairs = config.pairs.slice(0, pairCount);
      const leftIds = new Set(pairs.map((p) => p.leftId));
      const rightIds = new Set(pairs.flatMap((p) => p.rightIds));
      prepared = {
        left: shuffleWith(
          config.leftItems.filter((i) => leftIds.has(i.id)),
          rng,
        ),
        right: shuffleWith(
          config.rightItems.filter((i) => rightIds.has(i.id)),
          rng,
        ),
        pairs,
      };
      break;
    }
    case 'SELECTION': {
      const optionCount =
        config.difficultyConfiguration.optionCount ?? config.options.length;
      const answers = config.options.filter((o) =>
        config.answerIds.includes(o.id),
      );
      const others = config.options.filter(
        (o) => !config.answerIds.includes(o.id),
      );
      const chosen = [
        ...answers,
        ...others.slice(0, Math.max(0, optionCount - answers.length)),
      ];
      prepared = { options: shuffleWith(chosen, rng) };
      break;
    }
    case 'SEQUENCING': {
      const ids = config.correctSequences[0] ?? [];
      prepared = {
        pool: shuffleWith(
          config.items.filter((i) => ids.includes(i.id)),
          rng,
        ),
      };
      break;
    }
    case 'GUIDED': {
      prepared = {
        steps: [...config.steps],
        progress: createGuidedProgress(config),
      };
      break;
    }
    default:
      throw new Error('Unknown template kind');
  }
  return {
    instanceId:
      options.instanceId ??
      `instance-${config.templateId}-${config.learningObjectiveId}`,
    templateId: config.templateId,
    kind: config.kind,
    curriculumModuleId: config.curriculumModuleId,
    curriculumActivityId: config.curriculumActivityId,
    learningObjectiveId: config.learningObjectiveId,
    activityPhase: config.activityPhase,
    validationStatus: config.validationStatus,
    prepared,
  };
}
