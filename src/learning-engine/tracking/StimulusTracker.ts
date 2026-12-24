import { v4 as uuidv4 } from 'uuid';
import {
  DEFAULT_VISUAL_STIMULUS_CONFIG,
  resolveStimulusTrackingConfig,
  type StimulusTrackingConfig,
} from '../config/StimulusTrackingConfig';
import {
  ANIMATION_TYPES,
  CONFIG_CHANGE_SOURCES,
  IMAGE_REPRESENTATIONS,
  VISUAL_CONFIG_FIELDS,
  VISUAL_LAYOUT_TYPES,
  type AnimationType,
  type ImageRepresentation,
  type PresentationConfigChange,
  type StimulusConfigValue,
  type StimulusPosition,
  type StimulusTrackingContext,
  type StimulusTrackingDependencies,
  type VisualConfigField,
  type VisualConfigurationChangeInput,
  type VisualStimulusConfig,
  type VisualStimulusConfigInput,
  type VisualStimulusInput,
  type VisualStimulusRecord,
} from '../types/StimulusTracking';
import {
  INSTRUCTION_LANGUAGES,
  type InstructionLanguage,
} from '../types/StudentLearningProfile';
import { EventBuffer } from './EventBuffer';

/**
 * In-memory visual stimulus tracker (Task 3).
 *
 * Records the visual attributes of a stimulus at the moment it actually
 * becomes available. It never infers preferences, emotions or ability from
 * colours/images, and never invents experimental colours or motion: every
 * value is either a neutral app default or an explicit teacher-configured
 * value supplied to the tracker.
 */

export interface StimulusTrackerOptions {
  readonly context: StimulusTrackingContext;
  readonly config?: Partial<StimulusTrackingConfig>;
  /** Initial teacher-configured visual settings (defaults otherwise). */
  readonly visualConfig?: VisualStimulusConfigInput;
  readonly onRecord?: (record: VisualStimulusRecord) => void;
  readonly onConfigChange?: (change: PresentationConfigChange) => void;
  readonly onBufferEvict?: (record: VisualStimulusRecord) => void;
  readonly dependencies?: StimulusTrackingDependencies;
}

const HEX_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Validates and normalises `#RGB`/`#RRGGBB` to uppercase `#RRGGBB`. */
export function normaliseHexColour(value: string): string {
  if (typeof value !== 'string') {
    throw new RangeError('Colour must be a hex string.');
  }
  const match = HEX_PATTERN.exec(value.trim());
  if (!match) {
    throw new RangeError(`Invalid hex colour: ${String(value)}`);
  }
  const hex = (match[1] ?? '').toUpperCase();
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((char) => char + char)
          .join('')
      : hex;
  return `#${full}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const value = normaliseHexColour(hex).slice(1);
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = [r, g, b].map((channel) => {
    const sRGB = channel / 255;
    return sRGB <= 0.03928
      ? sRGB / 12.92
      : Math.pow((sRGB + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

/**
 * WCAG contrast ratio between two hex colours (1–21, 2 decimal places).
 * This is a descriptive numeric field only; no pass/fail or preference
 * classification is derived from it.
 */
export function computeContrastRatio(
  foregroundColour: string,
  backgroundColour: string,
): number {
  const foreground = relativeLuminance(foregroundColour);
  const background = relativeLuminance(backgroundColour);
  const lighter = Math.max(foreground, background);
  const darker = Math.min(foreground, background);
  return roundTo((lighter + 0.05) / (darker + 0.05), 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rejects fields outside the documented schema (no experimental options). */
export function assertKnownKeys(
  value: unknown,
  allowed: readonly string[],
  name: string,
): void {
  if (!isRecord(value)) {
    throw new RangeError(`${name} must be an object.`);
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new RangeError(`Unknown ${name} field: ${key}`);
    }
  }
}

function validatePosition(value: unknown, fieldName: string): StimulusPosition {
  if (!isRecord(value)) {
    throw new RangeError(`${fieldName} must be a normalized position {x, y}.`);
  }
  const { x, y } = value;
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < 0 ||
    x > 1 ||
    y < 0 ||
    y > 1
  ) {
    throw new RangeError(
      `${fieldName} coordinates must be finite numbers between 0 and 1.`,
    );
  }
  return { x, y };
}

function validatePositiveNumber(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${fieldName} must be a positive number.`);
  }
  return value;
}

function validateNullablePositiveNumber(
  value: unknown,
  fieldName: string,
): number | null {
  if (value === null) return null;
  return validatePositiveNumber(value, fieldName);
}

function validateNullableString(value: unknown, fieldName: string): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RangeError(`${fieldName} must be null or a non-empty string.`);
  }
  return value.trim();
}

function validateNullablePosition(
  value: unknown,
  fieldName: string,
): StimulusPosition | null {
  if (value === null) return null;
  return validatePosition(value, fieldName);
}

function validateEnumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fieldName: string,
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new RangeError(`${fieldName} has an unsupported value.`);
  }
  return value as T;
}

/** Validates and normalises one visual configuration field value. */
export function validateVisualConfigField(
  field: VisualConfigField,
  value: unknown,
): StimulusConfigValue {
  switch (field) {
    case 'backgroundColour':
    case 'foregroundColour':
    case 'accentColour':
      if (typeof value !== 'string') {
        throw new RangeError(`${field} must be a hex colour string.`);
      }
      return normaliseHexColour(value);
    case 'themeId': {
      if (typeof value !== 'string' || value.trim().length === 0) {
        throw new RangeError('themeId must be a non-empty string.');
      }
      return value.trim();
    }
    case 'imageAssetId':
      return validateNullableString(value, field);
    case 'imageRepresentation': {
      if (value === null) return null;
      return validateEnumValue<ImageRepresentation>(
        value,
        IMAGE_REPRESENTATIONS,
        field,
      );
    }
    case 'imageWidth':
    case 'imageHeight':
      return validateNullablePositiveNumber(value, field);
    case 'imagePosition':
    case 'targetPosition':
      return validateNullablePosition(value, field);
    case 'visibleObjectCount': {
      if (!Number.isInteger(value) || (value as number) < 0) {
        throw new RangeError('visibleObjectCount must be a non-negative integer.');
      }
      return value as number;
    }
    case 'targetSize':
      return validateNullablePositiveNumber(value, field);
    case 'layoutType':
      return validateEnumValue(value, VISUAL_LAYOUT_TYPES, field);
    case 'animationEnabled': {
      if (typeof value !== 'boolean') {
        throw new RangeError('animationEnabled must be a boolean.');
      }
      return value;
    }
    case 'animationType':
      return validateEnumValue<AnimationType>(value, ANIMATION_TYPES, field);
    case 'textSize':
      return validatePositiveNumber(value, field);
    case 'language':
      return validateEnumValue<InstructionLanguage>(
        value,
        INSTRUCTION_LANGUAGES,
        field,
      );
  }
}

/** Merges overrides onto a base visual configuration and validates all fields. */
export function resolveVisualStimulusConfig(
  overrides: VisualStimulusConfigInput = {},
  base: VisualStimulusConfig = DEFAULT_VISUAL_STIMULUS_CONFIG,
): VisualStimulusConfig {
  assertKnownKeys(overrides, VISUAL_CONFIG_FIELDS, 'visual configuration');
  const pick = (field: VisualConfigField): unknown =>
    overrides[field] !== undefined ? overrides[field] : base[field];

  return {
    backgroundColour: validateVisualConfigField(
      'backgroundColour',
      pick('backgroundColour'),
    ) as string,
    foregroundColour: validateVisualConfigField(
      'foregroundColour',
      pick('foregroundColour'),
    ) as string,
    accentColour: validateVisualConfigField(
      'accentColour',
      pick('accentColour'),
    ) as string,
    themeId: validateVisualConfigField('themeId', pick('themeId')) as string,
    imageAssetId: validateVisualConfigField(
      'imageAssetId',
      pick('imageAssetId'),
    ) as string | null,
    imageRepresentation: validateVisualConfigField(
      'imageRepresentation',
      pick('imageRepresentation'),
    ) as ImageRepresentation | null,
    imageWidth: validateVisualConfigField(
      'imageWidth',
      pick('imageWidth'),
    ) as number | null,
    imageHeight: validateVisualConfigField(
      'imageHeight',
      pick('imageHeight'),
    ) as number | null,
    imagePosition: validateVisualConfigField(
      'imagePosition',
      pick('imagePosition'),
    ) as StimulusPosition | null,
    visibleObjectCount: validateVisualConfigField(
      'visibleObjectCount',
      pick('visibleObjectCount'),
    ) as number,
    targetPosition: validateVisualConfigField(
      'targetPosition',
      pick('targetPosition'),
    ) as StimulusPosition | null,
    targetSize: validateVisualConfigField(
      'targetSize',
      pick('targetSize'),
    ) as number | null,
    layoutType: validateVisualConfigField(
      'layoutType',
      pick('layoutType'),
    ) as VisualStimulusConfig['layoutType'],
    animationEnabled: validateVisualConfigField(
      'animationEnabled',
      pick('animationEnabled'),
    ) as boolean,
    animationType: validateVisualConfigField(
      'animationType',
      pick('animationType'),
    ) as AnimationType,
    textSize: validateVisualConfigField(
      'textSize',
      pick('textSize'),
    ) as number,
    language: validateVisualConfigField(
      'language',
      pick('language'),
    ) as InstructionLanguage,
  };
}

function clonePosition(position: StimulusPosition): StimulusPosition {
  return { x: position.x, y: position.y };
}

function cloneConfigValue(value: StimulusConfigValue): StimulusConfigValue {
  if (typeof value === 'object' && value !== null) return clonePosition(value);
  return value;
}

function configValuesEqual(
  left: StimulusConfigValue,
  right: StimulusConfigValue,
): boolean {
  if (
    typeof left === 'object' &&
    left !== null &&
    typeof right === 'object' &&
    right !== null
  ) {
    return left.x === right.x && left.y === right.y;
  }
  return left === right;
}

function cloneVisualConfig(config: VisualStimulusConfig): VisualStimulusConfig {
  return {
    ...config,
    imagePosition: config.imagePosition
      ? clonePosition(config.imagePosition)
      : null,
    targetPosition: config.targetPosition
      ? clonePosition(config.targetPosition)
      : null,
  };
}

function assertNonEmptyString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RangeError(`${name} must be a non-empty string.`);
  }
  return value;
}

function assertConfigSource(source: unknown): void {
  if (
    typeof source !== 'string' ||
    !(CONFIG_CHANGE_SOURCES as readonly string[]).includes(source)
  ) {
    throw new RangeError(
      'Configuration changes require a teacher-configured source.',
    );
  }
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export class StimulusTracker {
  private readonly context: StimulusTrackingContext;
  private readonly config: StimulusTrackingConfig;
  private currentConfig: VisualStimulusConfig;
  private readonly buffer: EventBuffer<VisualStimulusRecord>;
  private readonly onRecord?: (record: VisualStimulusRecord) => void;
  private readonly onConfigChange?: (change: PresentationConfigChange) => void;
  private readonly listeners = new Set<(record: VisualStimulusRecord) => void>();
  private readonly configChangeListeners = new Set<
    (change: PresentationConfigChange) => void
  >();
  private readonly emittedIds = new Set<string>();
  private readonly configChanges: PresentationConfigChange[] = [];
  private readonly generateStimulusId: () => string;
  private readonly generateChangeId: () => string;
  private readonly utcNow: () => string;
  private disposed = false;

  constructor(options: StimulusTrackerOptions) {
    assertNonEmptyString(options.context.studentId, 'studentId');
    assertNonEmptyString(options.context.sessionId, 'sessionId');
    assertNonEmptyString(options.context.trialId, 'trialId');
    assertNonEmptyString(options.context.activityId, 'activityId');
    if (options.context.objectiveId !== undefined) {
      assertNonEmptyString(options.context.objectiveId, 'objectiveId');
    }
    this.context = { ...options.context };
    this.config = resolveStimulusTrackingConfig(options.config);
    this.currentConfig = resolveVisualStimulusConfig(options.visualConfig);
    this.buffer = new EventBuffer<VisualStimulusRecord>({
      capacity: this.config.recordBufferSize,
      ...(options.onBufferEvict ? { onEvict: options.onBufferEvict } : {}),
    });
    this.onRecord = options.onRecord;
    this.onConfigChange = options.onConfigChange;

    const dependencies = options.dependencies ?? {};
    this.utcNow = dependencies.utcNow ?? (() => new Date().toISOString());
    this.generateStimulusId =
      dependencies.generateStimulusId ??
      (() => `${this.config.stimulusIdPrefix}_${uuidv4()}`);
    this.generateChangeId =
      dependencies.generateChangeId ??
      (() => `${this.config.configChangeIdPrefix}_${uuidv4()}`);
  }

  getContext(): StimulusTrackingContext {
    return { ...this.context };
  }

  /** Returns a copy of the active visual configuration. */
  getConfiguration(): VisualStimulusConfig {
    return cloneVisualConfig(this.currentConfig);
  }

  /** Resolves overrides against the active configuration without recording. */
  resolveConfiguration(
    input: VisualStimulusConfigInput = {},
  ): VisualStimulusConfig {
    return cloneVisualConfig(
      resolveVisualStimulusConfig(input, this.currentConfig),
    );
  }

  /** True when this tracker has emitted (or is using) the given id. */
  hasStimulusId(stimulusId: string): boolean {
    return this.emittedIds.has(stimulusId);
  }

  /**
   * Records a visual stimulus that is available now (at `utcNow()`).
   * Returns null when disposed or when an explicit stimulusId was already
   * used in this tracker.
   */
  present(input: VisualStimulusInput = {}): VisualStimulusRecord | null {
    if (this.disposed) return null;
    assertKnownKeys(
      input,
      ['stimulusId', ...VISUAL_CONFIG_FIELDS],
      'visual stimulus',
    );
    const { stimulusId: explicitId, ...overrides } = input;
    const stimulusId = assertNonEmptyString(
      explicitId ?? this.generateStimulusId(),
      'stimulusId',
    );
    if (this.emittedIds.has(stimulusId)) return null;

    const config = resolveVisualStimulusConfig(overrides, this.currentConfig);
    const record: VisualStimulusRecord = {
      studentId: this.context.studentId,
      stimulusId,
      sessionId: this.context.sessionId,
      trialId: this.context.trialId,
      activityId: this.context.activityId,
      ...(this.context.objectiveId !== undefined
        ? { objectiveId: this.context.objectiveId }
        : {}),
      ...(this.context.effectiveConfigHash !== undefined
        ? { effectiveConfigHash: this.context.effectiveConfigHash }
        : {}),
      presentationTimestamp: this.utcNow(),
      ...config,
      contrastRatio: computeContrastRatio(
        config.foregroundColour,
        config.backgroundColour,
      ),
    };

    this.emittedIds.add(stimulusId);
    this.buffer.push(record);
    this.onRecord?.(record);
    for (const listener of [...this.listeners]) listener(record);
    return record;
  }

  /**
   * Applies a teacher-configured visual configuration change for future
   * presentations and records it. Returns null when disposed or unchanged.
   */
  applyConfigurationChange(
    input: VisualConfigurationChangeInput,
  ): PresentationConfigChange | null {
    if (this.disposed) return null;
    assertKnownKeys(
      input,
      ['scope', 'field', 'newValue', 'source', 'stimulusId'],
      'configuration change',
    );
    if (input.scope !== 'VISUAL') {
      throw new RangeError('StimulusTracker only accepts VISUAL changes.');
    }
    if (
      typeof input.field !== 'string' ||
      !(VISUAL_CONFIG_FIELDS as readonly string[]).includes(input.field)
    ) {
      throw new RangeError(`Unknown visual configuration field: ${String(input.field)}`);
    }
    assertConfigSource(input.source);
    if (input.stimulusId !== undefined) {
      assertNonEmptyString(input.stimulusId, 'stimulusId');
    }

    const previousValue = cloneConfigValue(
      this.currentConfig[input.field as VisualConfigField],
    );
    const newValue = validateVisualConfigField(
      input.field as VisualConfigField,
      input.newValue,
    );
    if (configValuesEqual(previousValue, newValue)) return null;

    this.currentConfig = {
      ...this.currentConfig,
      [input.field]: newValue,
    } as VisualStimulusConfig;

    const change: PresentationConfigChange = {
      changeId: assertNonEmptyString(this.generateChangeId(), 'changeId'),
      scope: 'VISUAL',
      field: input.field as VisualConfigField,
      previousValue,
      newValue,
      source: input.source,
      teacherConfigured: true,
      studentId: this.context.studentId,
      sessionId: this.context.sessionId,
      trialId: this.context.trialId,
      activityId: this.context.activityId,
      ...(this.context.objectiveId !== undefined
        ? { objectiveId: this.context.objectiveId }
        : {}),
      timestamp: this.utcNow(),
      ...(input.stimulusId !== undefined
        ? { stimulusId: input.stimulusId }
        : {}),
    };

    this.configChanges.push(change);
    this.onConfigChange?.(change);
    for (const listener of [...this.configChangeListeners]) listener(change);
    return change;
  }

  subscribe(listener: (record: VisualStimulusRecord) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeConfigChanges(
    listener: (change: PresentationConfigChange) => void,
  ): () => void {
    this.configChangeListeners.add(listener);
    return () => {
      this.configChangeListeners.delete(listener);
    };
  }

  getRecords(): readonly VisualStimulusRecord[] {
    return this.buffer.toArray();
  }

  drainRecords(): VisualStimulusRecord[] {
    return this.buffer.drain();
  }

  clearBuffer(): void {
    this.buffer.clear();
  }

  getBufferStats(): { capacity: number; size: number; evictedCount: number } {
    return {
      capacity: this.buffer.capacity,
      size: this.buffer.size,
      evictedCount: this.buffer.evictedCount,
    };
  }

  getConfigChanges(): readonly PresentationConfigChange[] {
    return [...this.configChanges];
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.clear();
    this.configChangeListeners.clear();
    this.buffer.clear();
  }
}
