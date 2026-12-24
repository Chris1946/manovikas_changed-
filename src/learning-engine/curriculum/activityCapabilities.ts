/**
 * Explicit compatibility metadata for the 28 existing built-in software
 * activities (Task 1B.3A). Categories mirror the seeded activity definitions
 * in electron/lib/db.ts. Capability tags describe what the current renderer
 * can do; they never claim curriculum objective coverage.
 */

export type TechnicalCategory =
  | 'Computer Awareness'
  | 'Mouse Operations'
  | 'Keyboard Operations'
  | 'Colour Activities'
  | 'Picture Matching & Identification'
  | 'Number Activities'
  | 'English Letters & Words'
  | 'Drawing & Colouring';

export interface ActivityCompatibility {
  activityId: string;
  category: TechnicalCategory;
  /** Renderer controls this activity actually offers. */
  capabilities: readonly string[];
  /**
   * Objective compatibility can never be claimed from a built-in activity
   * alone: curriculum-specific content must be authored and reviewed first.
   */
  requiresCurriculumContent: true;
}

const entry = (
  activityId: string,
  category: TechnicalCategory,
  capabilities: readonly string[],
): ActivityCompatibility => ({
  activityId,
  category,
  capabilities,
  requiresCurriculumContent: true,
});

export const ACTIVITY_COMPATIBILITY: readonly ActivityCompatibility[] = [
  entry('builtin-ca-identify-parts', 'Computer Awareness', ['tap-select']),
  entry('builtin-ca-match-parts', 'Computer Awareness', ['match-pairs']),
  entry('builtin-mouse-single-click', 'Mouse Operations', ['single-click']),
  entry('builtin-mouse-double-click', 'Mouse Operations', ['double-click']),
  entry('builtin-mouse-right-click', 'Mouse Operations', ['right-click']),
  entry('builtin-mouse-group-select', 'Mouse Operations', ['multi-select']),
  entry('builtin-kb-type-name', 'Keyboard Operations', ['type-text']),
  entry('builtin-kb-type-number', 'Keyboard Operations', ['type-target']),
  entry('builtin-kb-space', 'Keyboard Operations', ['type-target']),
  entry('builtin-kb-enter', 'Keyboard Operations', ['press-enter']),
  entry('builtin-kb-backspace', 'Keyboard Operations', ['edit-text']),
  entry('builtin-kb-small-word', 'Keyboard Operations', ['type-target']),
  entry('builtin-color-identify', 'Colour Activities', ['identify-colour']),
  entry('builtin-color-hunt', 'Colour Activities', ['hunt-colour']),
  entry('builtin-color-match', 'Colour Activities', ['match-colours']),
  entry('builtin-color-picture', 'Colour Activities', ['identify-picture']),
  entry('builtin-color-fill-heart', 'Colour Activities', ['colour-shape']),
  entry('builtin-pic-match', 'Picture Matching & Identification', ['match-pictures']),
  entry('builtin-pic-identify', 'Picture Matching & Identification', ['identify-object']),
  entry('builtin-num-recognize', 'Number Activities', ['select-number']),
  entry('builtin-num-count', 'Number Activities', ['count-objects']),
  entry('builtin-num-order', 'Number Activities', ['order-numbers']),
  entry('builtin-alpha-recognize', 'English Letters & Words', ['select-letter']),
  entry('builtin-alpha-match-case', 'English Letters & Words', ['match-case']),
  entry('builtin-alpha-order', 'English Letters & Words', ['order-letters']),
  entry('builtin-word-type', 'English Letters & Words', ['type-target']),
  entry('builtin-draw-free', 'Drawing & Colouring', ['free-draw']),
  entry('builtin-draw-color-shape', 'Drawing & Colouring', ['colour-shape']),
];

export const BUILTIN_ACTIVITY_IDS: readonly string[] = ACTIVITY_COMPATIBILITY.map(
  (a) => a.activityId,
);

export const TECHNICAL_CATEGORIES: readonly TechnicalCategory[] = [
  'Computer Awareness',
  'Mouse Operations',
  'Keyboard Operations',
  'Colour Activities',
  'Picture Matching & Identification',
  'Number Activities',
  'English Letters & Words',
  'Drawing & Colouring',
];

/** Backward-compatible capability view. */
export const ACTIVITY_CAPABILITIES: Record<string, readonly string[]> =
  Object.fromEntries(
    ACTIVITY_COMPATIBILITY.map((a) => [a.activityId, a.capabilities]),
  );

export function getActivityCompatibility(activityId: string): ActivityCompatibility {
  const found = ACTIVITY_COMPATIBILITY.find((a) => a.activityId === activityId);
  if (!found) {
    throw new Error(`Unknown activity id: ${activityId}`);
  }
  return found;
}

export function getActivityCapabilities(activityId: string): readonly string[] {
  return getActivityCompatibility(activityId).capabilities;
}

export function getActivityCategory(activityId: string): TechnicalCategory {
  return getActivityCompatibility(activityId).category;
}

export function getActivitiesByCategory(category: TechnicalCategory): string[] {
  return ACTIVITY_COMPATIBILITY.filter((a) => a.category === category).map(
    (a) => a.activityId,
  );
}
