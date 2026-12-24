import type {
  LearningProfileRecord,
  LearningProfileRow,
  Settings,
} from '../../types';
import {
  COMMUNICATION_METHODS,
  INSTRUCTION_LANGUAGES,
  MOTION_PREFERENCES,
  SENSORY_PREFERENCES,
  type StudentLearningPreferences,
  type AccessibilityAccommodationType,
} from '../types/StudentLearningProfile';

const ternary = ['', 'yes', 'no'] as const;
export const choices = {
  communicationMethod: COMMUNICATION_METHODS,
  instructionLanguage: ['', ...INSTRUCTION_LANGUAGES],
  narrationEnabled: ternary,
  narrationLanguage: ['', ...INSTRUCTION_LANGUAGES],
  musicPreference: SENSORY_PREFERENCES,
  soundPreference: SENSORY_PREFERENCES,
  motionPreference: MOTION_PREFERENCES,
  contrast: ['', 'standard', 'high', 'soft'],
  spacing: ['', 'standard', 'wide'],
  interaction: ['', 'tap', 'drag', 'keyboard', 'point', 'switch', 'other'],
  largeTargets: ternary,
  singleTapAlternative: ternary,
  extendedResponseTime: ternary,
  repeatInstructions: ternary,
  visualDemonstration: ternary,
  prefersTimerHidden: ternary,
  iconSupport: ternary,
  calmMode: ternary,
  breaks: ['', 'onRequest', 'scheduled', 'both'],
  prompt: ['', 'verbal', 'visual', 'demonstration', 'none'],
} as const;
export const listFields = [
  'preferredColours',
  'preferredSounds',
  'preferredPictures',
  'preferredReinforcers',
] as const;
export type ChoiceKey = keyof typeof choices;
export type ProfileForm = {
  [K in ChoiceKey]: (typeof choices)[K][number];
} & Record<(typeof listFields)[number] | 'notes', string>;
export const keys = Object.keys(choices) as ChoiceKey[];
const supports = {
  largeTargets: 'LARGE_TARGETS',
  singleTapAlternative: 'SINGLE_TAP_ALTERNATIVE',
  repeatInstructions: 'REPEATED_INSTRUCTIONS',
  visualDemonstration: 'VISUAL_DEMONSTRATION',
  prefersTimerHidden: 'NO_TIMER',
  iconSupport: 'ICON_SUPPORT',
  calmMode: 'CALM_MODE',
  motionPreference: 'REDUCED_MOTION',
} as const satisfies Partial<Record<ChoiceKey, AccessibilityAccommodationType>>;
type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : {};
function valid<K extends ChoiceKey>(k: K, v: unknown): v is ProfileForm[K] {
  return (choices[k] as readonly unknown[]).includes(v);
}
function tri(v: unknown) {
  return v === true ? 'yes' : v === false ? 'no' : '';
}
function text(v: unknown) {
  return typeof v === 'string' ? v : '';
}
export function readForm(row: LearningProfileRow | null): ProfileForm {
  const p = bag(row?.preferences),
    a = row?.accessibility;
  const source: Bag = {
    ...p,
    ...bag(p.inputSupports),
    ...bag(p.promptSupports),
  };
  for (const [k, v] of Object.entries(supports)) {
    const entries = Array.isArray(a) ? a : bag(a).accommodations;
    const item = Array.isArray(entries)
      ? entries.find((x) => x?.type === v)
      : undefined;
    if (source[k] === undefined && typeof bag(a)[k] === 'boolean')
      source[k] = bag(a)[k];
    if (item && source[k] === undefined)
      source[k] =
        k === 'motionPreference'
          ? item.enabled
            ? 'REDUCED'
            : 'UNSPECIFIED'
          : item.enabled;
  }
  const saved = bag(p.profile4B);
  const values: Bag = {
    ...source,
    communicationMethod: row?.communicationMethod,
    instructionLanguage: row?.instructionLanguage,
    narrationEnabled: row?.narrationEnabled,
    narrationLanguage: row?.narrationLanguage,
  };
  // A blank research-ID placeholder has no personal language selection.
  if (
    row &&
    !row.teacherVerified &&
    row.instructionLanguage === 'both' &&
    Object.keys(p).length === 0 &&
    !row.notes &&
    row.communicationMethod === 'UNSPECIFIED'
  )
    values.instructionLanguage = '';
  const form = Object.fromEntries(
    keys.map((k) => {
      const v = Object.hasOwn(saved, k) ? saved[k] : values[k];
      return [
        k,
        valid(k, v)
          ? v
          : choices[k] === ternary
            ? tri(v)
            : valid(k, 'UNSPECIFIED')
              ? 'UNSPECIFIED'
              : '',
      ];
    }),
  ) as ProfileForm;
  for (const k of listFields) {
    const items = p[k];
    form[k] = Array.isArray(items)
      ? items.filter((v) => typeof v === 'string').join(', ')
      : text(items);
  }
  form.notes = text(row?.notes);
  return form;
}
type Defaults = Partial<
  Pick<
    Settings,
    | 'language'
    | 'narrationLanguage'
    | 'voiceNarration'
    | 'reduceMotion'
    | 'musicEnabled'
    | 'soundEffects'
  >
>;
export function effectiveDefaults(settings: Defaults) {
  return {
    instructionLanguage: settings.language ?? 'ml',
    narrationLanguage: settings.narrationLanguage ?? 'ml',
    narrationEnabled: settings.voiceNarration ?? true,
    reduceMotion: settings.reduceMotion ?? false,
    music: settings.musicEnabled ?? true,
    sounds: settings.soundEffects ?? true,
  };
}
export function validateForm(form: ProfileForm) {
  for (const key of keys)
    if (!valid(key, form[key]))
      throw Error('Please check the selected options.');
  if (typeof form.notes !== 'string' || form.notes.length > 1500)
    throw Error('Keep notes within 1,500 characters.');
  for (const k of listFields)
    if (typeof form[k] !== 'string' || form[k].length > 400)
      throw Error('Keep each list within 400 characters.');
}
function list(value: string) {
  return [
    ...new Set(
      value
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}
export interface ProfilePort {
  getLearningProfile(
    id: string,
  ): Promise<LearningProfileRow | null> | LearningProfileRow | null;
  saveLearningProfile(
    record: LearningProfileRecord,
  ): Promise<LearningProfileRow> | LearningProfileRow;
}
export async function loadProfile(port: ProfilePort, id: string) {
  if (!id.trim()) throw Error('Student required.');
  const row = await port.getLearningProfile(id);
  if (row && row.studentId !== id) throw Error('Student mismatch.');
  return { studentId: id, row, form: readForm(row) };
}
export type Snapshot = Awaited<ReturnType<typeof loadProfile>>;
export async function saveProfile(
  port: ProfilePort,
  snapshot: Snapshot,
  f: ProfileForm,
  settings: Defaults,
  confirmed: boolean,
) {
  if (confirmed !== true) throw Error('Teacher confirmation required.');
  validateForm(f);
  const { studentId, row } = snapshot;
  const latest = await loadProfile(port, studentId);
  if (JSON.stringify(latest.row) !== JSON.stringify(row))
    throw Error('The saved profile changed. Reload before editing.');
  const p = bag(row?.preferences);
  if (
    row &&
    (!row.preferences ||
      Array.isArray(row.preferences) ||
      typeof row.preferences !== 'object' ||
      !row.accessibility ||
      typeof row.accessibility !== 'object')
  )
    throw Error('Unrecognized legacy data. Profile unchanged.');
  const preferences: StudentLearningPreferences = {
    instructionLanguage:
      f.instructionLanguage || effectiveDefaults(settings).instructionLanguage,
    narrationLanguage: f.narrationLanguage || null,
    narrationEnabled:
      f.narrationEnabled === '' ? null : f.narrationEnabled === 'yes',
    musicPreference: f.musicPreference,
    soundPreference: f.soundPreference,
    motionPreference: f.motionPreference,
    prefersTimerHidden: f.prefersTimerHidden === 'yes',
    preferredColours: list(f.preferredColours),
    preferredSounds: list(f.preferredSounds),
    preferredPictures: list(f.preferredPictures),
    preferredReinforcers: list(f.preferredReinforcers),
    inputSupports: {
      ...bag(p.inputSupports),
      largeTargets: f.largeTargets === 'yes',
      singleTapAlternative: f.singleTapAlternative === 'yes',
      extendedResponseTime: f.extendedResponseTime === 'yes',
    },
    promptSupports: {
      ...bag(p.promptSupports),
      repeatInstructions: f.repeatInstructions === 'yes',
      visualDemonstration: f.visualDemonstration === 'yes',
    },
  };
  const original = row?.accessibility;
  const old = Array.isArray(original)
    ? original
    : Array.isArray(bag(original).accommodations)
      ? (bag(original).accommodations as unknown[])
      : [];
  const types = new Set<string>(Object.values(supports));
  const accommodations = old.filter((x) => !types.has(String(bag(x).type)));
  for (const k of Object.keys(supports) as (keyof typeof supports)[]) {
    const v = f[k],
      type = supports[k];
    if (v === '' || v === 'UNSPECIFIED') continue;
    accommodations.push({
      ...bag(old.find((x) => bag(x).type === type)),
      type,
      enabled: v === 'yes' || v === 'REDUCED',
      teacherVerified: true,
    });
  }
  const accessibility =
    original && !Array.isArray(original) && Object.keys(bag(original)).length
      ? { ...bag(original), accommodations }
      : accommodations;
  const profile4B = {
    ...bag(p.profile4B),
    ...Object.fromEntries(keys.map((k) => [k, f[k]])),
  };
  const saved = await port.saveLearningProfile({
    studentId,
    communicationMethod: f.communicationMethod,
    instructionLanguage: preferences.instructionLanguage,
    narrationEnabled: preferences.narrationEnabled,
    narrationLanguage: preferences.narrationLanguage,
    preferences: { ...p, ...preferences, profile4B },
    accessibility,
    teacherVerified: true,
    notes: f.notes.trim() || null,
  });
  if (saved?.studentId !== studentId || !saved.teacherVerified)
    throw Error('Could not verify the saved profile.');
  return { studentId, row: saved, form: readForm(saved) };
}
