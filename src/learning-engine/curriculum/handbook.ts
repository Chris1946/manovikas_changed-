import rows from './handbook.json';
import { CURRICULUM_MODULES } from '../types/LearningObjective';
import {
  draftCatalogue,
  type Catalogue,
  type CatalogueObjective,
  type CurriculumActivity,
  type ResponseMethod,
} from './catalogue';

export const handbookDocument = 'Secondary Module word Final.pdf';
export const handbookHours = Object.fromEntries(
  rows.map((row) => [row.id, row.hours]),
) as Readonly<Record<string, number>>;

// Suggested ways to demonstrate the selected objective. A teacher reviews these
// before use. Practical tasks need observation of the action itself.
function methods(skill: string, id: string): ResponseMethod[] {
  if (['M01A01-O02', 'M01A04-O04'].includes(id))
    return ['KEYBOARD', 'PRACTICAL_ACTION'];
  if (['fine', 'gross', 'digital', 'cooperation'].includes(skill))
    return ['PRACTICAL_ACTION'];
  if (skill === 'creative')
    return ['PRACTICAL_ACTION', 'GESTURE', 'SPEECH', 'AAC'];
  return ['POINT', 'TAP', 'AAC', 'SPEECH', 'GESTURE'];
}

/** Authoring data only. No technical activity mappings or student publication. */
export function handbookDraft(): Catalogue {
  const base = draftCatalogue();
  const activities: CurriculumActivity[] = [];
  const objectives: CatalogueObjective[] = [];
  for (const row of rows) {
    const module = CURRICULUM_MODULES.find((m) => m.id === row.moduleId);
    if (!module) throw new Error('Unknown handbook module for ' + row.id);
    const goals = [{ ...row, suffix: 'O01' }, ...row.additional];
    const pages = Array.from(
      { length: row.last - row.first + 1 },
      (_, i) => row.first + i,
    );
    activities.push({
      curriculumActivityId: row.id,
      moduleId: module.id,
      titleMl: row.titleMl,
      titleEn: row.titleEn,
      sourcePages: { document: handbookDocument, pages },
      learningObjectiveIds: goals.map((g) => row.id + '-' + g.suffix),
      teachingSteps: [...row.steps],
      requiredMaterials: [...row.materials],
      validationStatus: 'DRAFT',
    });
    for (const goal of goals) {
      const id = row.id + '-' + goal.suffix;
      objectives.push({
        id,
        moduleId: module.id,
        titleEn: goal.objectiveEn,
        titleMl: goal.objectiveMl,
        description: goal.objectiveEn,
        observableCriteria: [goal.criterion],
        orderIndex: objectives.length,
        isActive: false,
        primarySkillIds: [goal.skill],
        supportingSkillIds: [],
        prerequisiteObjectiveIds: [],
        supportedActivityTypes: [],
        supportedResponseMethods: methods(goal.skill, id),
        evidenceRequirements: [goal.criterion],
        realWorldApplication: goal.transfer,
        validationStatus: 'DRAFT',
      });
    }
  }
  return {
    ...base,
    activities,
    objectives,
    modules: base.modules.map((m) => ({
      ...m,
      activityIds: activities
        .filter((a) => a.moduleId === m.moduleId)
        .map((a) => a.curriculumActivityId),
    })),
  };
}

// Teacher-facing reference material only. Bullet numbers are one-based.
export function handbookReviewNotes() {
  return rows.map((row) => ({
    activityId: row.id,
    objectivePage: row.first,
    bulletCount: row.bulletCount,
    followUpPage: row.last,
    followUpMl: row.followUpMl,
    familyMl: row.familyMl,
    references: [
      { suffix: 'O01', objectiveBullet: row.objectiveBullet },
      ...row.additional,
    ].map((goal) => ({
      objectiveId: row.id + '-' + goal.suffix,
      bullet: goal.objectiveBullet,
    })),
  }));
}
