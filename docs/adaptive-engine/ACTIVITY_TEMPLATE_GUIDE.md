# Activity Template Guide (Task 1B.3B)

Reusable, configuration-driven educational activity templates live in
`src/learning-engine/templates/`. A template defines **how** an activity
operates; a curriculum configuration defines **what** the student is
learning. Templates are authoring infrastructure only: nothing here is
student-facing, and no configuration is approved automatically.

## Template types

| Template | ID | Kind | Purpose |
| --- | --- | --- | --- |
| Matching | `matching-template` | `MATCHING` | Pair left and right items (picture, word, habitat, sound, quantity, feature). |
| Selection | `selection-template` | `SELECTION` | Choose one or more options; includes unscored preference questions. |
| Sequencing | `sequencing-template` | `SEQUENCING` | Order pictures, words, numbers, story events, practical tasks or life-cycle stages. |
| Guided activity | `guided-activity-template` | `GUIDED` | Off-screen practical tasks with teacher demonstration and observation. |

Capabilities are declared per template and are **not** a claim that the
current renderer provides them (see Renderer limitations).

## Common configuration fields

Every configuration (`TemplateConfigBase`) supports:

| Field | Meaning |
| --- | --- |
| `templateId`, `templateVersion` | Template identity and version. |
| `curriculumModuleId` | One of the nine modules (1–9). |
| `curriculumActivityId` | Handbook activity, e.g. `M01A01`. |
| `learningObjectiveId` | Proposed objective, e.g. `M01A01-O01`. |
| `intendedSkillIds` | Draft developmental skills related to the objective. |
| `activityPhase` | `DEMONSTRATION`, `GUIDED_PRACTICE`, `INDEPENDENT_PRACTICE`, `REAL_WORLD_OBSERVATION` (reuses `types/ActivityTrial.ts`). |
| `titleMl`, `instructionsMl` | Student-facing Malayalam content (required). |
| `narrationAssetId` | Optional audio asset; must be listed in `requiredAssets`. |
| `difficultyConfiguration` | `pairCount`, `optionCount`, `sequenceLength`, `randomizeOrder`, `level`. |
| `presentationConfiguration` | `targetSize`, `targetSpacing`, `imageRepresentation`, `backgroundColour`, `contrast`, `animation`, `narrationEnabled`, `instructionRepetition`. |
| `interactionConfiguration` | `method` (`TAP` or `TAP_OR_DRAG`), `hintAvailability`, `retryAllowed`, `resetAllowed`, `undoAllowed`. Dragging is never required. |
| `assistanceConfiguration` | Demonstration, hints, cueing, teacher support, accommodations. |
| `feedbackConfiguration` | Malayalam correct/incorrect/retry messages; `showAnswerAfterAttempt`; `showAnswerBeforeResponse` is rejected. |
| `evidenceRequirements` | Typed evidence (`DIGITAL_RESPONSE`, `TEACHER_OBSERVATION`, `REAL_WORLD_PERFORMANCE`) with Malayalam descriptions. |
| `requiredAssets` | Asset IDs used by the configuration. |
| `validationStatus` | `DRAFT`, `PENDING_TEACHER_REVIEW`, `APPROVED`, `ARCHIVED`. |

## Template-specific fields

- **Matching**: `matchingMode`, `leftItems`, `rightItems`, `pairs`
  (`leftId`, `rightIds` where extra entries are alternative valid answers),
  `identicalLabelsAllowed`.
- **Selection**: `selectionMode` (`SINGLE`, `MULTIPLE`, `PICTURE`, `OBJECT`,
  `SOUND`, `PREFERENCE`), `promptMl`, `options`, `answerIds`,
  `alternativeResponseIds`, `scored`.
- **Sequencing**: `sequencingMode`, `items`, `correctSequences` (multiple
  accepted orderings), `demonstrateStepByStep`, `guidedAssistance`.
- **Guided**: `materials`, `steps` (`stepId`, Malayalam instructions,
  demonstration, expected action, `requiresTeacherObservation`), `allowSkip`,
  `allowPause`, `allowRepeat`.

## Supported interactions

- Matching: tap-based selection; dragging is optional only. Alternative
  accepted answers are supported per pair.
- Selection: single, multiple, picture/object/sound identification and
  unscored preference. Preference questions always evaluate to
  `{ scored: false, correct: null }`.
- Sequencing: tap ordering, undo, reset, guided next step, multiple accepted
  sequences.
- Guided: next, skip, pause/resume, repeat, reset; teacher observation
  recording with assistance level.

## Adaptation parameters

Adaptations from the existing decision engine are applied one at a time
through `applyAdaptation()`:

`TARGET_SIZE`, `TARGET_SPACING`, `CHOICE_COUNT`, `PAIR_COUNT`,
`SEQUENCE_LENGTH`, `IMAGE_REPRESENTATION`, `BACKGROUND_COLOUR`, `CONTRAST`,
`NARRATION`, `ANIMATION`, `INTERACTION_METHOD`, `HINT_AVAILABILITY`,
`INSTRUCTION_REPETITION`.

High-impact adaptations (`CHOICE_COUNT`, `PAIR_COUNT`, `SEQUENCE_LENGTH`,
`IMAGE_REPRESENTATION`, `NARRATION`, `INTERACTION_METHOD`) require explicit
approval. Adaptations never change the learning objective, template or
curriculum references, never remove evidence requirements, never require
dragging and never reveal answers. The adapted configuration is revalidated.

## Evidence requirements

- Digital responses evidence only what the interaction shows: a correct tap
  is not spoken communication, reading comprehension or real-world
  completion.
- Guided activities require a `REAL_WORLD_PERFORMANCE` evidence requirement.
  Completing digital instructions leaves `independentCompletion` as `null`;
  only `recordTeacherObservation()` can record independence, with the
  assistance level kept separately.
- Preference selections are not evidence of correctness.

## Renderer limitations

The current `ActivityRenderer.tsx` is unchanged and supports only a subset of
template capabilities (`getRendererCompatibility()`):

Renderer-supported: `TAP_SELECTION`, `MATCHING`, `SINGLE_SELECTION`,
`MULTIPLE_SELECTION`, `SEQUENCING` (text), `RESET`, `IMAGE_ITEMS` (except
sequencing).

Not available: optional dragging, alternative answers, unscored preference,
multiple accepted sequences, undo, demonstration, hints, retry,
randomisation, narration, sound prompts, guided steps, materials list,
teacher demonstration/observation, assistance recording, skip, pause and
repeat. Image sequencing needs renderer support because the order mode
renders text only.

## Example synthetic configurations

```ts
// Matching: word to picture with an alternative accepted answer
{
  ...base('M01A01-O01'),
  kind: 'MATCHING',
  templateId: 'matching-template',
  matchingMode: 'WORD_PICTURE',
  leftItems: [{ id: 'l-cat', labelMl: 'പൂച്ച' }],
  rightItems: [{ id: 'r-cat', symbol: '🐈' }, { id: 'r-cat-alt', symbol: '🐱' }],
  pairs: [{ leftId: 'l-cat', rightIds: ['r-cat', 'r-cat-alt'] }],
}

// Selection: unscored preference
{
  ...base('M04A02-O03'),
  kind: 'SELECTION',
  templateId: 'selection-template',
  selectionMode: 'PREFERENCE',
  promptMl: 'ഏത് പ്രവർത്തനം ഇഷ്ടമാണ്?',
  options: [{ id: 'a', labelMl: 'നടക്കുക' }, { id: 'b', labelMl: 'വരയ്ക്കുക' }],
  answerIds: [],
  scored: false,
}

// Sequencing: life cycle with two accepted orderings
{
  ...base('M01A01-O04'),
  kind: 'SEQUENCING',
  templateId: 'sequencing-template',
  sequencingMode: 'LIFE_CYCLE',
  items: [{ id: 'egg', labelMl: 'മുട്ട' }, { id: 'chick', labelMl: 'കോഴിക്കുഞ്ഞ്' }, { id: 'hen', labelMl: 'കോഴി' }],
  correctSequences: [['egg', 'chick', 'hen'], ['egg', 'hen', 'chick']],
}

// Guided: off-screen craft step with teacher observation
{
  ...base('M05A01-O01'),
  kind: 'GUIDED',
  templateId: 'guided-activity-template',
  materials: ['ത്രെഡ്', 'മണി'],
  steps: [{ stepId: 's1', instructionsMl: 'ത്രെഡ് എടുക്കുക', expectedActionMl: 'ത്രെഡ് എടുത്തു', requiresTeacherObservation: true }],
  allowSkip: true,
  allowPause: true,
  allowRepeat: true,
  evidenceRequirements: [{ kind: 'REAL_WORLD_PERFORMANCE', descriptionMl: 'യഥാർത്ഥ പ്രവർത്തനം', required: true }],
}
```

`base(objectiveId)` is a test helper that fills the common fields from
`handbookDraft()`.

## Draft isolation

- All configurations default to `DRAFT`; nothing is approved.
- `getPublishedTemplates()` returns nothing.
- Authoring lookups are separate from student-facing activity selection.
- `getTemplatesForObjective()` only suggests a template for objectives
  explicitly classified as `CONFIGURABLE_TEMPLATE`; teacher-observed and
  new-renderer objectives return none.
