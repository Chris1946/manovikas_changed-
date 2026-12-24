import type {
  ActivityTemplateDefinition,
  RendererCompatibility,
  TemplateCapability,
  TemplateKind,
} from './ActivityTemplate';
import { getObjectiveClassification } from '../curriculum/objectiveClassifications';
import { MATCHING_CAPABILITIES } from './matching/MatchingTemplate';
import { SELECTION_CAPABILITIES } from './selection/SelectionTemplate';
import { SEQUENCING_CAPABILITIES } from './sequencing/SequencingTemplate';
import { GUIDED_CAPABILITIES } from './guided/GuidedActivityTemplate';

/**
 * Template registry (Task 1B.3B). Authoring only: registering a template never
 * publishes it for student use.
 */

export const TEMPLATE_DEFINITIONS: readonly ActivityTemplateDefinition[] = [
  {
    templateId: 'matching-template',
    templateVersion: '1.0.0',
    kind: 'MATCHING',
    capabilities: MATCHING_CAPABILITIES,
  },
  {
    templateId: 'selection-template',
    templateVersion: '1.0.0',
    kind: 'SELECTION',
    capabilities: SELECTION_CAPABILITIES,
  },
  {
    templateId: 'sequencing-template',
    templateVersion: '1.0.0',
    kind: 'SEQUENCING',
    capabilities: SEQUENCING_CAPABILITIES,
  },
  {
    templateId: 'guided-activity-template',
    templateVersion: '1.0.0',
    kind: 'GUIDED',
    capabilities: GUIDED_CAPABILITIES,
  },
];

const registry: ActivityTemplateDefinition[] = [...TEMPLATE_DEFINITIONS];

export function registerTemplate(definition: ActivityTemplateDefinition): void {
  if (!definition.templateId.trim()) throw new Error('Missing template id');
  if (!definition.templateVersion.trim()) throw new Error('Missing template version');
  if (!definition.capabilities.length) {
    throw new Error(`Template ${definition.templateId} has no capabilities`);
  }
  if (registry.some((t) => t.templateId === definition.templateId)) {
    throw new Error(`Duplicate template ${definition.templateId}`);
  }
  registry.push(definition);
}

export function getTemplateById(
  templateId: string,
): ActivityTemplateDefinition | undefined {
  return registry.find((t) => t.templateId === templateId);
}

export function getSupportedTemplates(): ActivityTemplateDefinition[] {
  return [...registry];
}

/** Only approved templates may ever be published; none are approved yet. */
export function getPublishedTemplates(): ActivityTemplateDefinition[] {
  return [];
}

/**
 * Template kinds suggested by an objective's explicit DRAFT classification.
 * Teacher-observed and new-renderer objectives return no digital template.
 */
export function getTemplatesForObjective(
  objectiveId: string,
): ActivityTemplateDefinition[] {
  const classification = getObjectiveClassification(objectiveId);
  if (!classification || classification.delivery !== 'CONFIGURABLE_TEMPLATE') {
    return [];
  }
  const kind: TemplateKind =
    classification.route === 'MATCH'
      ? 'MATCHING'
      : classification.route === 'CHOICE'
        ? 'SELECTION'
        : 'SEQUENCING';
  return registry.filter((t) => t.kind === kind);
}

export function getTemplateCapabilities(
  templateId: string,
): readonly TemplateCapability[] {
  const template = getTemplateById(templateId);
  if (!template) throw new Error(`Unknown template: ${templateId}`);
  return template.capabilities;
}

/**
 * Capabilities the current ActivityRenderer.tsx actually provides. This is
 * derived from its implemented modes (identify/match/order/counting/
 * group-select/typing/drawing); it is not a statement about educational
 * suitability.
 */
export const RENDERER_SUPPORTED_CAPABILITIES: readonly TemplateCapability[] = [
  'TAP_SELECTION',
  'MATCHING',
  'SINGLE_SELECTION',
  'MULTIPLE_SELECTION',
  'SEQUENCING',
  'RESET',
  'IMAGE_ITEMS',
];

function rendererSupports(
  capability: TemplateCapability,
  kind: TemplateKind,
): boolean {
  // The order mode renders text strings only, so image sequencing needs
  // renderer support even though other modes can show pictures.
  if (kind === 'SEQUENCING' && capability === 'IMAGE_ITEMS') return false;
  return RENDERER_SUPPORTED_CAPABILITIES.includes(capability);
}

export function getRendererCompatibility(
  templateId: string,
): RendererCompatibility {
  const template = getTemplateById(templateId);
  if (!template) throw new Error(`Unknown template: ${templateId}`);
  const supportedCapabilities = template.capabilities.filter((c) =>
    rendererSupports(c, template.kind),
  );
  const missingCapabilities = template.capabilities.filter(
    (c) => !rendererSupports(c, template.kind),
  );
  return {
    templateId,
    renderer: 'ActivityRenderer.tsx',
    supportedCapabilities,
    missingCapabilities,
    compatible: missingCapabilities.length === 0,
  };
}
