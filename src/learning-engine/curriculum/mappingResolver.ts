import { draftCatalogue } from './catalogue';
import { handbookDraft } from './handbook';
import { ACTIVITY_MAPPINGS } from './activityMappings';
import type { ActivityObjectiveMapping } from './catalogue';
import { BUILTIN_ACTIVITY_IDS } from './activityCapabilities';
import {
  OBJECTIVE_CLASSIFICATIONS,
  getObjectiveClassification,
  hasObjectiveClassification,
} from './objectiveClassifications';
import type { ObjectiveClassification } from './objectiveClassifications';
import type { ObjectiveId } from '../types/Identifiers';

const base = draftCatalogue();
const handbook = handbookDraft();

const allObjectives: readonly ObjectiveId[] = [
  ...base.objectives.map((o) => o.id),
  ...handbook.objectives.map((o) => o.id),
];
const allActivities: readonly string[] = BUILTIN_ACTIVITY_IDS;
const allSkills: readonly string[] = base.skills.map((s) => s.skillId);

function assertKnownId(id: string, known: readonly string[], label: string): void {
  if (!known.includes(id)) {
    throw new Error(`Unknown ${label}: ${id}`);
  }
}

function mappedObjectiveIds(): Set<string> {
  const set = new Set<string>();
  for (const m of ACTIVITY_MAPPINGS) {
    set.add(m.primaryObjectiveId);
    for (const id of m.secondaryObjectiveIds) set.add(id);
  }
  return set;
}

function mappedActivityIds(): Set<string> {
  const set = new Set<string>();
  for (const m of ACTIVITY_MAPPINGS) set.add(m.existingActivityId);
  return set;
}

export function getCompatibleActivitiesForObjective(
  objectiveId: string,
): ActivityObjectiveMapping[] {
  assertKnownId(objectiveId, allObjectives, 'objective id');
  return ACTIVITY_MAPPINGS.filter(
    (m) =>
      m.primaryObjectiveId === objectiveId ||
      m.secondaryObjectiveIds.includes(objectiveId),
  );
}

export function getObjectivesForActivity(activityId: string): ObjectiveId[] {
  assertKnownId(activityId, allActivities, 'activity id');
  const result: ObjectiveId[] = [];
  for (const m of ACTIVITY_MAPPINGS) {
    if (m.existingActivityId === activityId) {
      result.push(m.primaryObjectiveId);
      for (const id of m.secondaryObjectiveIds) result.push(id);
    }
  }
  return result;
}

function moduleOfCurriculumActivity(curriculumActivityId: string): number | null {
  const match = /^M(\d{2})A/.exec(curriculumActivityId);
  return match ? Number(match[1]) : null;
}

export function getActivitiesForModule(moduleId: number): string[] {
  if (!Number.isInteger(moduleId) || moduleId < 1 || moduleId > 9) {
    throw new Error(`Unknown module id: ${moduleId}`);
  }
  const seen = new Set<string>();
  for (const m of ACTIVITY_MAPPINGS) {
    const mod = moduleOfCurriculumActivity(m.curriculumActivityId);
    if (mod === moduleId) seen.add(m.existingActivityId);
  }
  return [...seen];
}

export function getActivitiesForSkill(skillId: string): string[] {
  assertKnownId(skillId, allSkills, 'skill id');
  const seen = new Set<string>();
  for (const m of ACTIVITY_MAPPINGS) {
    if (m.intendedSkillIds.includes(skillId)) seen.add(m.existingActivityId);
  }
  return [...seen];
}

/** Objectives without an explicit reviewed classification. */
export function getUnmappedObjectives(): ObjectiveId[] {
  return allObjectives.filter((id) => !hasObjectiveClassification(id));
}

export function getTeacherObservedObjectives(): ObjectiveId[] {
  return allObjectives.filter((id) => {
    const c = getObjectiveClassification(id);
    return c !== undefined && c.delivery === 'TEACHER_OBSERVED';
  });
}

export function getObjectivesRequiringNewRenderers(): ObjectiveId[] {
  return allObjectives.filter((id) => {
    const c = getObjectiveClassification(id);
    return c !== undefined && c.delivery === 'NEW_RENDERER';
  });
}

export function getUnmappedActivities(): string[] {
  const mapped = mappedActivityIds();
  return allActivities.filter((id) => !mapped.has(id));
}

export type MappingSuitability =
  | 'DIRECT'
  | 'CONFIGURABLE'
  | 'SKILL_PRACTICE'
  | 'TEACHER_OBSERVED'
  | 'NEW_RENDERER_REQUIRED'
  | 'UNMAPPED';

/**
 * Authoring-only suitability for one objective. DIRECT is reserved for an
 * approved activity mapping whose configured content evidences the objective.
 * This never feeds student-facing activity selection.
 */
export function getMappingSuitability(objectiveId: string): MappingSuitability {
  assertKnownId(objectiveId, allObjectives, 'objective id');
  if (mappedObjectiveIds().has(objectiveId)) return 'DIRECT';
  const c = getObjectiveClassification(objectiveId);
  if (c === undefined) return 'UNMAPPED';
  if (c.delivery === 'TEACHER_OBSERVED') return 'TEACHER_OBSERVED';
  if (c.delivery === 'NEW_RENDERER') return 'NEW_RENDERER_REQUIRED';
  return c.evidences === 'OBJECTIVE_ASSESSMENT'
    ? 'CONFIGURABLE'
    : 'SKILL_PRACTICE';
}

export function getMappingCoverageReport(): {
  totalObjectives: number;
  mappedObjectives: number;
  directObjectives: number;
  configurableObjectives: number;
  skillPracticeObjectives: number;
  teacherObservedObjectives: number;
  newRendererObjectives: number;
  unmappedObjectives: number;
  totalActivities: number;
  mappedActivities: number;
  coveragePercent: number;
} {
  const totalObjectives = allObjectives.length;
  const mapped = mappedObjectiveIds();
  const by = (predicate: (c: ObjectiveClassification) => boolean) =>
    OBJECTIVE_CLASSIFICATIONS.filter(predicate).length;
  return {
    totalObjectives,
    mappedObjectives: mapped.size,
    directObjectives: 0,
    configurableObjectives: by(
      (c) =>
        c.delivery === 'CONFIGURABLE_TEMPLATE' &&
        c.evidences === 'OBJECTIVE_ASSESSMENT',
    ),
    skillPracticeObjectives: by(
      (c) =>
        c.delivery === 'CONFIGURABLE_TEMPLATE' &&
        c.evidences === 'SKILL_PRACTICE',
    ),
    teacherObservedObjectives: by((c) => c.delivery === 'TEACHER_OBSERVED'),
    newRendererObjectives: by((c) => c.delivery === 'NEW_RENDERER'),
    unmappedObjectives: getUnmappedObjectives().length,
    totalActivities: allActivities.length,
    mappedActivities: mappedActivityIds().size,
    coveragePercent:
      totalObjectives === 0
        ? 0
        : Math.round((mapped.size / totalObjectives) * 1000) / 10,
  };
}
