import { audio } from '../../lib/audio';
import {
  PHRASES,
  clipBaseFor,
  praiseLine,
  roundNarration,
  roundTitle,
} from '../../lib/narration';
import type { AssessmentQuestion } from '../../types';
import type {
  AudioCategory,
  AudioPlaybackDriver,
  AudioPlaybackInput,
  AudioPlaybackSettingsInput,
  AudioSfxName,
  NarrationLineLike,
  NarrationModeLike,
} from '../types/StimulusTracking';

/**
 * Optional adapter between the Task 3 audio tracker and the existing
 * audio/narration services (`src/lib/audio.ts`, `src/lib/narration.ts`).
 *
 * This file is intentionally NOT exported from the pure engine barrel
 * (`src/learning-engine/index.ts`), so the core tracking layer stays free of
 * DOM/runtime imports. The existing `audio` singleton satisfies
 * `AudioPlaybackDriver` structurally; the factory below simply binds it.
 * Calling code remains responsible for when playback happens (no production
 * activity wiring is added by Task 3).
 */

export function createAudioServiceDriver(
  service: AudioPlaybackDriver = audio,
): AudioPlaybackDriver {
  return {
    narrate: (line, mode, clipBase) => service.narrate(line, mode, clipBase),
    playClip: (url, volume) => service.playClip(url, volume),
    sfx: (name) => service.sfx(name),
    cancelSpeech: () => service.cancelSpeech(),
  };
}

export const POSITIVE_FEEDBACK_SFX: readonly AudioSfxName[] = [
  'correct',
  'star',
  'cheer',
  'levelup',
  'complete',
  'sparkle',
];

const POSITIVE_FEEDBACK_PHRASES: readonly (keyof typeof PHRASES)[] = [
  'greatJob',
  'wellDone',
  'super',
  'allDone',
];

/** Maps the already-supported sound effects to the five audio categories. */
export function audioCategoryForSfx(name: AudioSfxName): AudioCategory {
  return POSITIVE_FEEDBACK_SFX.includes(name)
    ? 'POSITIVE_FEEDBACK'
    : 'GENERAL_FEEDBACK';
}

export function audioCategoryForPhrase(
  lineId: keyof typeof PHRASES,
): AudioCategory {
  return POSITIVE_FEEDBACK_PHRASES.includes(lineId)
    ? 'POSITIVE_FEEDBACK'
    : 'NARRATION';
}

function toNarrationLineLike(line: {
  readonly ml: string;
  readonly en: string;
  readonly roman?: string;
}): NarrationLineLike {
  return {
    ml: line.ml,
    en: line.en,
    ...(line.roman !== undefined ? { roman: line.roman } : {}),
  };
}

/** Builds a Task 3 audio playback input for an existing supported SFX name. */
export function sfxAudioInput(
  name: AudioSfxName,
  settings: AudioPlaybackSettingsInput = {},
): AudioPlaybackInput {
  return {
    audioAssetId: `sfx:${name}`,
    audioCategory: audioCategoryForSfx(name),
    playback: { kind: 'SFX', name },
    ...settings,
  };
}

/**
 * Builds the instruction-narration input using the existing
 * `roundNarration()` helper and `clipBaseFor()` clip convention.
 */
export function roundInstructionAudioInput(
  question: AssessmentQuestion,
  mode: NarrationModeLike,
  settings: AudioPlaybackSettingsInput = {},
): AudioPlaybackInput {
  return {
    audioAssetId: `narration:round:${question.activity_id}`,
    audioCategory: 'INSTRUCTION',
    playback: {
      kind: 'NARRATION',
      line: toNarrationLineLike(roundNarration(question)),
      mode,
      clipBase: clipBaseFor(question.activity_id),
    },
    ...settings,
  };
}

/** Builds the round-title narration input using the existing `roundTitle()`. */
export function roundTitleAudioInput(
  question: AssessmentQuestion,
  mode: NarrationModeLike,
  settings: AudioPlaybackSettingsInput = {},
): AudioPlaybackInput {
  return {
    audioAssetId: `narration:title:${question.activity_id}`,
    audioCategory: 'NARRATION',
    playback: {
      kind: 'NARRATION',
      line: toNarrationLineLike(roundTitle(question)),
      mode,
      clipBase: clipBaseFor(question.activity_id),
    },
    ...settings,
  };
}

/** Builds a friendly phrase input from the existing `PHRASES` catalogue. */
export function phraseAudioInput(
  lineId: keyof typeof PHRASES,
  mode: NarrationModeLike,
  settings: AudioPlaybackSettingsInput = {},
  categoryOverride?: AudioCategory,
): AudioPlaybackInput {
  return {
    audioAssetId: `narration:phrase:${lineId}`,
    audioCategory: categoryOverride ?? audioCategoryForPhrase(lineId),
    playback: {
      kind: 'NARRATION',
      line: toNarrationLineLike(PHRASES[lineId]),
      mode,
    },
    ...settings,
  };
}

/** Builds the existing positive-feedback praise phrase input. */
export function praiseAudioInput(
  mode: NarrationModeLike,
  settings: AudioPlaybackSettingsInput = {},
): AudioPlaybackInput {
  return {
    audioAssetId: 'narration:phrase:greatJob',
    audioCategory: 'POSITIVE_FEEDBACK',
    playback: {
      kind: 'NARRATION',
      line: toNarrationLineLike(praiseLine()),
      mode,
    },
    ...settings,
  };
}

/**
 * Builds a clip input for a teacher-configured asset (including
 * `ANIMAL_SOUND`). The caller must supply the asset id and local URL; this
 * helper never invents or downloads experimental sounds.
 */
export function teacherConfiguredClipAudioInput(
  audioAssetId: string,
  audioCategory: AudioCategory,
  url: string,
  settings: AudioPlaybackSettingsInput = {},
): AudioPlaybackInput {
  return {
    audioAssetId,
    audioCategory,
    playback: { kind: 'CLIP', url },
    ...settings,
  };
}
