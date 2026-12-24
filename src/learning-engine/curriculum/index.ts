import type { CurriculumModuleId } from '../types/LearningObjective';
import { moduleTitles, responseMethods, type Catalogue } from './catalogue';
export * from './catalogue';

export function validateCurriculum(data: Catalogue) {
  const errors: string[] = [];
  const warnings: string[] = [];
  function check(ok: unknown, issue: string) {
    if (!ok) errors.push(issue);
  }
  function unique(ids: readonly string[], label: string) {
    check(
      ids.every((id) => id.trim()),
      'empty id ' + label,
    );
    check(new Set(ids).size === ids.length, 'duplicate ' + label);
  }
  function ml(value: string, id: string) {
    check(/[\u0D05-\u0D39]/u.test(value), 'missing Malayalam ' + id);
  }
  const modules = data.modules.map((m) => m.moduleId);
  const skills = new Set(data.skills.map((s) => s.skillId));
  const activities = new Map(
    data.activities.map((a) => [a.curriculumActivityId, a]),
  );
  const objectives = new Map(data.objectives.map((o) => [o.id, o]));
  unique(modules.map(String), 'module');
  unique(
    data.skills.map((s) => s.skillId),
    'skill',
  );
  unique(
    data.activities.map((a) => a.curriculumActivityId),
    'activity',
  );
  unique(
    data.objectives.map((o) => o.id),
    'objective',
  );
  unique(
    data.existingActivities.map((a) => a.id),
    'technical activity',
  );
  unique(
    data.mappings.map((m) =>
      JSON.stringify([
        m.existingActivityId,
        m.curriculumActivityId,
        m.primaryObjectiveId,
      ]),
    ),
    'mapping',
  );
  for (const key of Object.keys(moduleTitles))
    check(
      modules.some((id) => id === Number(key)),
      'missing module ' + key,
    );
  for (const m of data.modules) {
    check(
      Object.hasOwn(moduleTitles, m.moduleId),
      'unknown module ' + m.moduleId,
    );
    ml(m.nameMl, String(m.moduleId));
    unique(m.activityIds, String(m.moduleId));
    for (const id of m.activityIds)
      check(
        activities.get(id)?.moduleId === m.moduleId,
        'invalid activity ' + id,
      );
  }
  for (const a of data.activities) {
    const id = a.curriculumActivityId;
    ml(a.titleMl, id);
    check(
      data.modules.some(
        (m) => m.moduleId === a.moduleId && m.activityIds.includes(id),
      ),
      'module link ' + id,
    );
    unique(a.learningObjectiveIds, id);
    check(a.learningObjectiveIds.length, 'missing objective ' + id);
    for (const key of a.learningObjectiveIds)
      check(
        objectives.get(key)?.moduleId === a.moduleId,
        'objective link ' + key,
      );
    for (const step of a.teachingSteps) ml(step, id);
  }
  const visiting = new Set<string>(),
    done = new Set<string>();
  function visit(id: string): void {
    if (done.has(id)) return;
    if (visiting.has(id)) {
      errors.push('cycle ' + id);
      return;
    }
    const o = objectives.get(id);
    if (!o) {
      errors.push('unknown prerequisite ' + id);
      return;
    }
    visiting.add(id);
    o.prerequisiteObjectiveIds.forEach(visit);
    visiting.delete(id);
    done.add(id);
  }
  for (const o of data.objectives) {
    const id = o.id;
    ml(o.titleMl, id);
    check(modules.includes(o.moduleId), 'objective module ' + id);
    const refs = [...o.primarySkillIds, ...o.supportingSkillIds];
    unique(refs, id);
    check(
      o.primarySkillIds.length && refs.every((s) => skills.has(s)),
      'invalid skill ' + id,
    );
    check(
      o.supportedResponseMethods.length &&
        o.supportedResponseMethods.every((r) => responseMethods.includes(r)),
      'unsupported response ' + id,
    );
    check(
      o.observableCriteria.some((c) => c.trim()) &&
        o.evidenceRequirements.length,
      'missing evidence ' + id,
    );
    visit(id);
  }
  for (const m of data.mappings) {
    const id = m.existingActivityId;
    const technical = data.existingActivities.find((a) => a.id === id);
    const activity = activities.get(m.curriculumActivityId);
    check(technical && activity, 'unknown activity ' + id);
    const ids = [m.primaryObjectiveId, ...m.secondaryObjectiveIds];
    unique(ids, 'mapped objective ' + id);
    if (m.mappingStatus === 'APPROVED')
      check(
        m.intendedSkillIds.every((id) =>
          data.skills.some(
            (s) => s.skillId === id && s.validationStatus === 'APPROVED',
          ),
        ),
        'unreviewed skills ' + id,
      );
    const allowed = new Set<string>();
    for (const key of ids) {
      const o = objectives.get(key);
      check(
        activity?.learningObjectiveIds.includes(key),
        'objective not in activity ' + key,
      );
      // supportedActivityTypes is an explicit compatibility claim. An empty
      // list means "no technical activity type is compatible yet", so a
      // mapping against it is invalid rather than silently accepted.
      check(
        technical !== undefined &&
          o !== undefined &&
          o.supportedActivityTypes.includes(technical.category),
        'activity type not supported ' + key,
      );
      // Curriculum-specific content is required before claiming
      // objective compatibility from a technical activity.
      check(
        (m.curriculumContentId ?? '').trim().length > 0,
        'missing curriculum content ' + key,
      );
      o?.primarySkillIds.forEach((s) => allowed.add(s));
      o?.supportingSkillIds.forEach((s) => allowed.add(s));
      if (m.mappingStatus === 'APPROVED')
        check(
          o?.isActive &&
            o.validationStatus === 'APPROVED' &&
            activity?.validationStatus === 'APPROVED',
          'unreviewed mapping ' + key,
        );
    }
    check(
      m.intendedSkillIds.length &&
        m.intendedSkillIds.every((s) => allowed.has(s)),
      'unrelated skill ' + id,
    );
  }
  for (const a of data.existingActivities) {
    if (
      !data.mappings.some(
        (m) => m.existingActivityId === a.id && m.mappingStatus !== 'ARCHIVED',
      )
    )
      warnings.push('unmapped ' + a.id);
  }
  return { errors, warnings };
}

// Authoring lookups include drafts. Never use this as a publication gate.
export function createRegistry(input: Catalogue) {
  const data = structuredClone(input);
  const { errors, warnings } = validateCurriculum(data);
  if (errors.length) throw new Error(errors.join('\n'));
  const mapped = (id: string) =>
    data.mappings
      .filter((m) => m.existingActivityId === id)
      .flatMap((m) => [m.primaryObjectiveId, ...m.secondaryObjectiveIds]);
  return {
    warnings,
    getAllModules: () => structuredClone(data.modules),
    getModuleById: (id: CurriculumModuleId) =>
      structuredClone(data.modules.find((m) => m.moduleId === id)),
    getActivitiesByModule: (id: CurriculumModuleId) =>
      structuredClone(data.activities.filter((a) => a.moduleId === id)),
    getObjectiveById: (id: string) =>
      structuredClone(data.objectives.find((o) => o.id === id)),
    getObjectivesByModule: (id: CurriculumModuleId) =>
      structuredClone(data.objectives.filter((o) => o.moduleId === id)),
    getSkillsByObjective(id: string) {
      const o = data.objectives.find((o) => o.id === id);
      return structuredClone(
        data.skills.filter(
          (s) =>
            o?.primarySkillIds.includes(s.skillId) ||
            o?.supportingSkillIds.includes(s.skillId),
        ),
      );
    },
    getObjectivesByActivity(id: string) {
      const keys = new Set(mapped(id));
      return structuredClone(data.objectives.filter((o) => keys.has(o.id)));
    },
    getActivitiesByObjective: (id: string) =>
      structuredClone(
        data.existingActivities.filter((a) => mapped(a.id).includes(id)),
      ),
  };
}
export * from './handbook';
export * from './activityMappings';
export * from './activityCapabilities';
export * from './objectiveClassifications';
export * from './mappingResolver';
