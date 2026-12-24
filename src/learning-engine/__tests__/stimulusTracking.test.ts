import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../index';
import {
  AUDIO_CATEGORIES,
  AudioTracker,
  computeContrastRatio,
  DEFAULT_AUDIO_STIMULUS_SETTINGS,
  DEFAULT_STIMULUS_TRACKING_CONFIG,
  DEFAULT_VISUAL_STIMULUS_CONFIG,
  getStimulusAvailabilityTimestamp,
  InteractionTracker,
  isAudioStimulusAvailable,
  normaliseHexColour,
  PresentationTracker,
  resolveStimulusTrackingConfig,
  resolveVisualStimulusConfig,
  StimulusTracker,
  toInteractionEvent,
  type AudioCategory,
  type AudioConfigurationChangeInput,
  type AudioPlaybackDriver,
  type AudioPlaybackInput,
  type AudioPlaybackRequest,
  type AudioSfxName,
  type AudioStimulusRecord,
  type ConfigChangeSource,
  type NarrationLineLike,
  type NarrationModeLike,
  type PresentationConfigChange,
  type StimulusConfigurationChangeInput,
  type StimulusInteractionAssociation,
  type StimulusRecord,
  type StimulusTrackingContext,
  type TrackedInteractionEvent,
  type VisualConfigField,
  type VisualConfigurationChangeInput,
  type VisualStimulusConfigInput,
  type VisualStimulusRecord,
} from '../index';
import {
  audioCategoryForPhrase,
  audioCategoryForSfx,
  createAudioServiceDriver,
  phraseAudioInput,
  praiseAudioInput,
  sfxAudioInput,
  teacherConfiguredClipAudioInput,
} from '../integrations/audioNarrationAdapter';
import { TestClock } from './helpers/fakeDom';

const baseContext: StimulusTrackingContext = {
  studentId: 'TEST-STUDENT-A',
  sessionId: 'sess-test-1',
  trialId: 'trial-test-1',
  activityId: 'builtin-test',
  objectiveId: 'TEST-OBJ-01',
};

interface PendingNarration {
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
}

interface PendingClip {
  readonly resolve: (played: boolean) => void;
}

/** Simulated audio service: no Web Audio, speech or DOM is touched. */
class SimulatedAudioDriver implements AudioPlaybackDriver {
  readonly narrationCalls: {
    readonly line: NarrationLineLike;
    readonly mode: NarrationModeLike;
    readonly clipBase?: string;
  }[] = [];
  readonly clipCalls: { readonly url: string; readonly volume?: number }[] = [];
  readonly sfxCalls: AudioSfxName[] = [];
  cancelSpeechCount = 0;
  private readonly pendingNarrations: PendingNarration[] = [];
  private readonly pendingClips: PendingClip[] = [];

  narrate(
    line: NarrationLineLike,
    mode: NarrationModeLike,
    clipBase?: string,
  ): Promise<void> {
    this.narrationCalls.push({
      line,
      mode,
      ...(clipBase !== undefined ? { clipBase } : {}),
    });
    return new Promise<void>((resolve, reject) => {
      this.pendingNarrations.push({ resolve, reject });
    });
  }

  playClip(url: string, volume?: number): Promise<boolean> {
    this.clipCalls.push({
      url,
      ...(volume !== undefined ? { volume } : {}),
    });
    return new Promise<boolean>((resolve) => {
      this.pendingClips.push({ resolve });
    });
  }

  sfx(name: AudioSfxName): void {
    this.sfxCalls.push(name);
  }

  cancelSpeech(): void {
    this.cancelSpeechCount += 1;
  }

  finishNarration(outcome: 'resolve' | 'reject' = 'resolve'): void {
    const pending = this.pendingNarrations.shift();
    if (!pending) throw new Error('No pending narration playback.');
    if (outcome === 'resolve') pending.resolve();
    else pending.reject(new Error('Simulated speech failure'));
  }

  finishClip(played: boolean): void {
    const pending = this.pendingClips.shift();
    if (!pending) throw new Error('No pending clip playback.');
    pending.resolve(played);
  }

  get pendingNarrationCount(): number {
    return this.pendingNarrations.length;
  }

  get pendingClipCount(): number {
    return this.pendingClips.length;
  }
}

function createPresentation(
  clock: TestClock,
  driver: AudioPlaybackDriver,
  contextOverrides: Partial<StimulusTrackingContext> = {},
  recordBufferSize?: number,
): { presentation: PresentationTracker; nextStimulusId: () => string } {
  let stimulusSequence = 0;
  let changeSequence = 0;
  const nextStimulusId = (): string => `stim-${++stimulusSequence}`;
  const presentation = new PresentationTracker({
    context: { ...baseContext, ...contextOverrides },
    ...(recordBufferSize !== undefined
      ? { config: { recordBufferSize } }
      : {}),
    driver,
    dependencies: {
      nowMs: clock.nowMs,
      utcNow: clock.utcNow,
      generateStimulusId: nextStimulusId,
      generateChangeId: () => `cfg-${++changeSequence}`,
    },
  });
  return { presentation, nextStimulusId };
}

function createInteractionTracker(clock: TestClock): InteractionTracker {
  let sequence = 0;
  return new InteractionTracker({
    context: {
      studentId: baseContext.studentId,
      sessionId: baseContext.sessionId,
      trialId: baseContext.trialId,
      activityId: baseContext.activityId,
      objectiveId: baseContext.objectiveId,
    },
    dependencies: {
      nowMs: clock.nowMs,
      utcNow: clock.utcNow,
      generateEventId: () => `evt-assoc-${++sequence}`,
    },
  });
}

function associationsFor(
  list: readonly StimulusInteractionAssociation[],
  eventId: string,
): StimulusInteractionAssociation[] {
  return list.filter((item) => item.interactionEventId === eventId);
}

test('visual stimulus records capture all required visual fields and WCAG contrast', () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);

  const record = presentation.presentVisual({
    stimulusId: 'visual-full',
    backgroundColour: '#000',
    foregroundColour: '#fff',
    accentColour: '#4f9d94',
    themeId: 'teacher-theme',
    imageAssetId: 'asset-apple-1',
    imageRepresentation: 'ILLUSTRATION',
    imageWidth: 240,
    imageHeight: 180,
    imagePosition: { x: 0.25, y: 0.75 },
    visibleObjectCount: 3,
    targetPosition: { x: 0.5, y: 0.5 },
    targetSize: 96,
    layoutType: 'GRID',
    animationEnabled: true,
    animationType: 'FADE',
    textSize: 28,
    language: 'ml',
  });
  assert.ok(record);

  assert.equal(record.stimulusId, 'visual-full');
  assert.equal(record.studentId, 'TEST-STUDENT-A');
  assert.equal(record.sessionId, 'sess-test-1');
  assert.equal(record.trialId, 'trial-test-1');
  assert.equal(record.activityId, 'builtin-test');
  assert.equal(record.objectiveId, 'TEST-OBJ-01');
  assert.equal(record.presentationTimestamp, clock.utcNow());
  assert.equal(record.backgroundColour, '#000000');
  assert.equal(record.foregroundColour, '#FFFFFF');
  assert.equal(record.accentColour, '#4F9D94');
  assert.equal(record.contrastRatio, 21);
  assert.equal(record.themeId, 'teacher-theme');
  assert.equal(record.imageAssetId, 'asset-apple-1');
  assert.equal(record.imageRepresentation, 'ILLUSTRATION');
  assert.equal(record.imageWidth, 240);
  assert.equal(record.imageHeight, 180);
  assert.deepEqual(record.imagePosition, { x: 0.25, y: 0.75 });
  assert.equal(record.visibleObjectCount, 3);
  assert.deepEqual(record.targetPosition, { x: 0.5, y: 0.5 });
  assert.equal(record.targetSize, 96);
  assert.equal(record.layoutType, 'GRID');
  assert.equal(record.animationEnabled, true);
  assert.equal(record.animationType, 'FADE');
  assert.equal(record.textSize, 28);
  assert.equal(record.language, 'ml');

  const expectedKeys = [
    'accentColour',
    'activityId',
    'animationEnabled',
    'animationType',
    'backgroundColour',
    'contrastRatio',
    'foregroundColour',
    'imageAssetId',
    'imageHeight',
    'imagePosition',
    'imageRepresentation',
    'imageWidth',
    'language',
    'layoutType',
    'objectiveId',
    'presentationTimestamp',
    'sessionId',
    'stimulusId',
    'studentId',
    'targetPosition',
    'targetSize',
    'textSize',
    'themeId',
    'trialId',
    'visibleObjectCount',
  ];
  assert.deepEqual(Object.keys(record).sort(), expectedKeys);
  assert.equal('emotion' in record, false);
  assert.equal('preference' in record, false);
  assert.equal('liked' in record, false);

  assert.equal(presentation.getStimulusRecord('visual-full'), record);
  assert.equal(presentation.getStimulusRecord('missing-stimulus'), null);
  assert.equal(getStimulusAvailabilityTimestamp(record), record.presentationTimestamp);
});

test('visual stimulus defaults are neutral app defaults and include context hash', () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver, {
    effectiveConfigHash: 'config-hash-1',
  });

  assert.deepEqual(presentation.getVisualConfiguration(), DEFAULT_VISUAL_STIMULUS_CONFIG);
  assert.deepEqual(
    resolveVisualStimulusConfig(),
    DEFAULT_VISUAL_STIMULUS_CONFIG,
  );

  const record = presentation.presentVisual({ stimulusId: 'visual-default' });
  assert.ok(record);
  assert.equal(record.backgroundColour, '#FBF6EF');
  assert.equal(record.foregroundColour, '#2F3A3A');
  assert.equal(record.accentColour, '#F2C98A');
  assert.equal(record.themeId, 'app-default');
  assert.equal(record.imageAssetId, null);
  assert.equal(record.imageRepresentation, null);
  assert.equal(record.imageWidth, null);
  assert.equal(record.imageHeight, null);
  assert.equal(record.imagePosition, null);
  assert.equal(record.visibleObjectCount, 0);
  assert.equal(record.targetPosition, null);
  assert.equal(record.targetSize, null);
  assert.equal(record.layoutType, 'UNKNOWN');
  assert.equal(record.animationEnabled, false);
  assert.equal(record.animationType, 'NONE');
  assert.equal(record.textSize, 16);
  assert.equal(record.language, 'both');
  assert.equal(record.effectiveConfigHash, 'config-hash-1');
  assert.equal(
    record.contrastRatio,
    computeContrastRatio('#2F3A3A', '#FBF6EF'),
  );

  assert.equal(normaliseHexColour('#abc'), '#AABBCC');
  assert.equal(normaliseHexColour(' #123456 '), '#123456');
  assert.equal(computeContrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(computeContrastRatio('#FFFFFF', '#000000'), 21);
  assert.equal(computeContrastRatio('#FFFFFF', '#FFFFFF'), 1);
  assert.equal(computeContrastRatio('#000', '#fff'), 21);
});

test('visual stimulus validation rejects malformed and experimental configuration', () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);

  assert.throws(
    () => presentation.presentVisual({ backgroundColour: 'red' }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        foregroundColour: '#12',
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        targetPosition: { x: 1.1, y: 0.5 },
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        targetPosition: { x: Number.NaN, y: 0.5 },
      }),
    RangeError,
  );
  assert.throws(
    () => presentation.presentVisual({ visibleObjectCount: -1 }),
    RangeError,
  );
  assert.throws(
    () => presentation.presentVisual({ visibleObjectCount: 1.5 }),
    RangeError,
  );
  assert.throws(() => presentation.presentVisual({ targetSize: 0 }), RangeError);
  assert.throws(
    () =>
      presentation.presentVisual({
        animationEnabled: 'yes' as unknown as boolean,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        layoutType: 'EXPERIMENTAL' as unknown as VisualStimulusRecord['layoutType'],
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        animationType: 'FLASH' as unknown as VisualStimulusRecord['animationType'],
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        imageRepresentation:
          'HOLOGRAM' as unknown as VisualStimulusRecord['imageRepresentation'],
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        language: 'fr' as unknown as VisualStimulusRecord['language'],
      }),
    RangeError,
  );
  assert.throws(
    () => presentation.presentVisual({ textSize: 0 }),
    RangeError,
  );
  assert.throws(
    () => presentation.presentVisual({ themeId: '   ' }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        experimentalStimulus: true,
      } as unknown as VisualStimulusConfigInput),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.presentVisual({
        language: 'en',
        imagePosition: { x: 0.5, y: 2 },
      }),
    RangeError,
  );
  assert.equal(presentation.getVisualRecords().length, 0);
  assert.deepEqual(presentation.getPendingVisualPresentations(), []);

  assert.throws(
    () =>
      resolveStimulusTrackingConfig({
        recordBufferSize: 0,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      resolveStimulusTrackingConfig({
        associationWindowMs: -1,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      resolveStimulusTrackingConfig({
        stimulusIdPrefix: ' ',
      }),
    RangeError,
  );
  assert.deepEqual(
    resolveStimulusTrackingConfig(),
    DEFAULT_STIMULUS_TRACKING_CONFIG,
  );
  assert.throws(
    () =>
      new StimulusTracker({
        context: { ...baseContext, sessionId: '' },
      }),
    RangeError,
  );
  assert.throws(
    () =>
      new StimulusTracker({
        context: { ...baseContext, trialId: '   ' },
      }),
    RangeError,
  );
  assert.throws(
    () => new StimulusTracker({ context: { ...baseContext, studentId: '' } }),
    RangeError,
  );
  assert.throws(
    () => new StimulusTracker({ context: { ...baseContext, activityId: '' } }),
    RangeError,
  );
  assert.throws(
    () =>
      new StimulusTracker({
        context: { ...baseContext, objectiveId: '' },
      }),
    RangeError,
  );
});

test('prepared visual stimuli are only recorded when actually available', () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);

  const prepared = presentation.prepareVisual({
    stimulusId: 'visual-prepared',
    backgroundColour: '#101010',
    foregroundColour: '#F0F0F0',
    layoutType: 'GRID',
    targetPosition: { x: 0.25, y: 0.75 },
    animationEnabled: true,
    animationType: 'PULSE',
    language: 'ml',
  });
  assert.ok(prepared);
  assert.equal(prepared.stimulusId, 'visual-prepared');
  assert.equal(prepared.preparedAt, clock.utcNow());
  assert.equal(prepared.configuration.backgroundColour, '#101010');
  assert.equal(presentation.getVisualRecords().length, 0);
  assert.equal(presentation.getPendingVisualPresentations().length, 1);
  assert.equal(
    presentation.prepareVisual({ stimulusId: 'visual-prepared' }),
    null,
  );

  // A configuration change while pending does not alter the prepared snapshot.
  clock.advance(100);
  const change = presentation.recordConfigurationChange({
    scope: 'VISUAL',
    field: 'backgroundColour',
    newValue: '#000000',
    source: 'TEACHER_SETTING',
  });
  assert.ok(change);
  assert.equal(presentation.getVisualRecords().length, 0);
  assert.equal(presentation.getPendingVisualPresentations().length, 1);

  clock.advance(400);
  const availableAt = clock.utcNow();
  const record = presentation.markVisualAvailable('visual-prepared');
  assert.ok(record);
  assert.equal(record.presentationTimestamp, availableAt);
  assert.notEqual(record.presentationTimestamp, prepared.preparedAt);
  assert.equal(record.backgroundColour, '#101010');
  assert.equal(record.foregroundColour, '#F0F0F0');
  assert.equal(record.layoutType, 'GRID');
  assert.deepEqual(record.targetPosition, { x: 0.25, y: 0.75 });
  assert.equal(record.animationEnabled, true);
  assert.equal(record.animationType, 'PULSE');
  assert.equal(record.language, 'ml');
  assert.equal(presentation.getVisualRecords().length, 1);
  assert.equal(presentation.getPendingVisualPresentations().length, 0);
  assert.equal(presentation.markVisualAvailable('visual-prepared'), null);

  // The change applies to the next presentation.
  const next = presentation.presentVisual({ stimulusId: 'visual-next' });
  assert.ok(next);
  assert.equal(next.backgroundColour, '#000000');

  // Cancelled pending presentations are never recorded.
  const cancelled = presentation.prepareVisual({ stimulusId: 'visual-cancel' });
  assert.ok(cancelled);
  assert.equal(presentation.cancelVisual('visual-cancel'), true);
  assert.equal(presentation.cancelVisual('visual-cancel'), false);
  assert.equal(presentation.markVisualAvailable('visual-cancel'), null);
  assert.equal(presentation.getVisualRecords().length, 2);

  // Generated identifiers are used when the caller supplies none.
  const generated = presentation.prepareVisual();
  assert.ok(generated);
  assert.equal(generated.stimulusId, 'stim-1');
  assert.equal(presentation.cancelVisual('stim-1'), true);
});

test('configuration changes require teacher-controlled sources and affect only future stimuli', () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);
  const subscribedRecords: StimulusRecord[] = [];
  const subscribedChanges: PresentationConfigChange[] = [];
  const unsubscribeRecords = presentation.subscribe((record) =>
    subscribedRecords.push(record),
  );
  const unsubscribeChanges = presentation.subscribeConfigChanges((change) =>
    subscribedChanges.push(change),
  );

  assert.deepEqual(
    presentation.getAudioConfiguration(),
    DEFAULT_AUDIO_STIMULUS_SETTINGS,
  );

  const first = presentation.presentVisual({ stimulusId: 'visual-1' });
  assert.ok(first);
  assert.equal(first.backgroundColour, '#FBF6EF');

  const backgroundChange = presentation.recordConfigurationChange({
    scope: 'VISUAL',
    field: 'backgroundColour',
    newValue: '#000',
    source: 'TEACHER_SETTING',
  });
  assert.ok(backgroundChange);
  assert.equal(backgroundChange.changeId, 'cfg-1');
  assert.equal(backgroundChange.scope, 'VISUAL');
  assert.equal(backgroundChange.field, 'backgroundColour');
  assert.equal(backgroundChange.previousValue, '#FBF6EF');
  assert.equal(backgroundChange.newValue, '#000000');
  assert.equal(backgroundChange.source, 'TEACHER_SETTING');
  assert.equal(backgroundChange.teacherConfigured, true);
  assert.equal(backgroundChange.studentId, 'TEST-STUDENT-A');
  assert.equal(backgroundChange.sessionId, 'sess-test-1');
  assert.equal(backgroundChange.trialId, 'trial-test-1');
  assert.equal(backgroundChange.activityId, 'builtin-test');
  assert.equal(backgroundChange.objectiveId, 'TEST-OBJ-01');
  assert.equal(backgroundChange.timestamp, clock.utcNow());
  assert.equal(backgroundChange.stimulusId, undefined);

  // Setting the same value is a no-op.
  assert.equal(
    presentation.recordConfigurationChange({
      scope: 'VISUAL',
      field: 'backgroundColour',
      newValue: '#000000',
      source: 'TEACHER_SETTING',
    }),
    null,
  );

  clock.advance(10);
  const foregroundChange = presentation.recordConfigurationChange({
    scope: 'VISUAL',
    field: 'foregroundColour',
    newValue: '#FFFFFF',
    source: 'ACTIVITY_CONFIGURATION',
    stimulusId: 'visual-1',
  });
  assert.ok(foregroundChange);
  assert.equal(foregroundChange.changeId, 'cfg-2');
  assert.equal(foregroundChange.previousValue, '#2F3A3A');
  assert.equal(foregroundChange.newValue, '#FFFFFF');
  assert.equal(foregroundChange.source, 'ACTIVITY_CONFIGURATION');
  assert.equal(foregroundChange.stimulusId, 'visual-1');

  const accentChange = presentation.recordConfigurationChange({
    scope: 'VISUAL',
    field: 'accentColour',
    newValue: '#111111',
    source: 'TEACHER_APPROVED_ADAPTATION',
  });
  assert.ok(accentChange);
  assert.equal(accentChange.changeId, 'cfg-3');
  assert.equal(accentChange.source, 'TEACHER_APPROVED_ADAPTATION');

  const volumeChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'configuredVolume',
    newValue: 0.5,
    source: 'TEACHER_SETTING',
  });
  assert.ok(volumeChange);
  assert.equal(volumeChange.changeId, 'cfg-4');
  assert.equal(volumeChange.scope, 'AUDIO');
  assert.equal(volumeChange.previousValue, 0.9);
  assert.equal(volumeChange.newValue, 0.5);
  assert.equal(volumeChange.source, 'TEACHER_SETTING');

  const mutedChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'muted',
    newValue: true,
    source: 'TEACHER_SETTING',
  });
  assert.ok(mutedChange);
  assert.equal(mutedChange.changeId, 'cfg-5');
  assert.equal(mutedChange.previousValue, false);

  const rateChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'playbackRate',
    newValue: 1.25,
    source: 'ACTIVITY_CONFIGURATION',
  });
  assert.ok(rateChange);
  assert.equal(rateChange.changeId, 'cfg-6');
  assert.equal(rateChange.previousValue, 1);

  const narrationChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'narrationEnabled',
    newValue: false,
    source: 'TEACHER_APPROVED_ADAPTATION',
  });
  assert.ok(narrationChange);
  assert.equal(narrationChange.changeId, 'cfg-7');
  assert.equal(narrationChange.previousValue, true);

  assert.equal(presentation.getConfigurationChanges().length, 7);
  assert.deepEqual(subscribedChanges, presentation.getConfigurationChanges());

  // The already-recorded visual snapshot is immutable.
  assert.equal(first.backgroundColour, '#FBF6EF');
  assert.equal(first.foregroundColour, '#2F3A3A');
  assert.equal(first.accentColour, '#F2C98A');
  assert.equal(
    presentation.getVisualRecords()[0]?.backgroundColour,
    '#FBF6EF',
  );

  // Future presentations use the changed configuration.
  const second = presentation.presentVisual({ stimulusId: 'visual-2' });
  assert.ok(second);
  assert.equal(second.backgroundColour, '#000000');
  assert.equal(second.foregroundColour, '#FFFFFF');
  assert.equal(second.accentColour, '#111111');
  assert.equal(second.contrastRatio, 21);
  assert.equal(second.stimulusId, 'visual-2');
  assert.equal(subscribedRecords.length, 2);

  // Rejected changes do not mutate configuration or emit records.
  const changeCount = presentation.getConfigurationChanges().length;
  const visualBefore = presentation.getVisualConfiguration();
  const audioBefore = presentation.getAudioConfiguration();

  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'VISUAL',
        field: 'backgroundColour',
        newValue: '#000000',
        source: 'STUDENT_PREFERENCE' as unknown as ConfigChangeSource,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'VISUAL',
        field: 'unknownField' as unknown as VisualConfigField,
        newValue: '#000000',
        source: 'TEACHER_SETTING',
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'VISUAL',
        field: 'backgroundColour',
        newValue: 'green',
        source: 'TEACHER_SETTING',
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'VISUAL',
        field: 'backgroundColour',
        newValue: '#222222',
        source: 'TEACHER_SETTING',
        experimentalVariant: true,
      } as unknown as StimulusConfigurationChangeInput),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'AUDIO',
        field: 'configuredVolume',
        newValue: 2,
        source: 'TEACHER_SETTING',
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'AUDIO',
        field: 'playbackRate',
        newValue: 0,
        source: 'TEACHER_SETTING',
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'AUDIO',
        field: 'muted',
        newValue: 'yes' as unknown as boolean,
        source: 'TEACHER_SETTING',
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.recordConfigurationChange({
        scope: 'EXPERIMENTAL',
        field: 'backgroundColour',
        newValue: '#222222',
        source: 'TEACHER_SETTING',
      } as unknown as StimulusConfigurationChangeInput),
    RangeError,
  );
  assert.throws(
    () =>
      new StimulusTracker({
        context: baseContext,
        visualConfig: {
          backgroundColour: '#000000',
          experimentalColour: '#FF0000',
        } as unknown as VisualStimulusConfigInput,
      }),
    RangeError,
  );

  assert.equal(presentation.getConfigurationChanges().length, changeCount);
  assert.deepEqual(presentation.getVisualConfiguration(), visualBefore);
  assert.deepEqual(presentation.getAudioConfiguration(), audioBefore);

  unsubscribeRecords();
  unsubscribeChanges();
  const third = presentation.presentVisual({ stimulusId: 'visual-3' });
  assert.ok(third);
  assert.equal(subscribedRecords.length, 2);
  const eighth = presentation.recordConfigurationChange({
    scope: 'VISUAL',
    field: 'backgroundColour',
    newValue: '#202020',
    source: 'TEACHER_SETTING',
  });
  assert.ok(eighth);
  assert.equal(subscribedChanges.length, 7);
});

test('StimulusTracker buffers records, supports subscriptions and disposes safely', () => {
  const clock = new TestClock();
  const records: VisualStimulusRecord[] = [];
  const changes: PresentationConfigChange[] = [];
  const evicted: VisualStimulusRecord[] = [];
  const live: string[] = [];
  const liveChanges: string[] = [];
  let sequence = 0;

  const tracker = new StimulusTracker({
    context: baseContext,
    config: { recordBufferSize: 2 },
    visualConfig: { backgroundColour: '#000' },
    onRecord: (record) => records.push(record),
    onConfigChange: (change) => changes.push(change),
    onBufferEvict: (record) => evicted.push(record),
    dependencies: {
      utcNow: clock.utcNow,
      generateStimulusId: () => `gen-${++sequence}`,
    },
  });

  assert.equal(tracker.getConfiguration().backgroundColour, '#000000');
  const unsubscribeLive = tracker.subscribe((record) => live.push(record.stimulusId));
  const unsubscribeLiveChanges = tracker.subscribeConfigChanges((change) =>
    liveChanges.push(change.changeId),
  );

  const accent = tracker.applyConfigurationChange({
    scope: 'VISUAL',
    field: 'accentColour',
    newValue: '#4f9d94',
    source: 'ACTIVITY_CONFIGURATION',
  });
  assert.ok(accent);
  assert.equal(accent.previousValue, '#F2C98A');
  assert.equal(accent.newValue, '#4F9D94');
  assert.equal(changes.length, 1);
  assert.equal(liveChanges.length, 1);
  assert.match(accent.changeId, /^cfg_/);

  const first = tracker.present();
  assert.ok(first);
  assert.equal(first.stimulusId, 'gen-1');
  assert.equal(first.backgroundColour, '#000000');
  assert.equal(first.accentColour, '#4F9D94');
  assert.equal(first.contrastRatio, computeContrastRatio('#2F3A3A', '#000000'));
  unsubscribeLive();
  unsubscribeLiveChanges();

  const second = tracker.present({ stimulusId: 'explicit-2' });
  const third = tracker.present();
  assert.ok(second);
  assert.ok(third);
  assert.equal(third.stimulusId, 'gen-2');
  assert.deepEqual(live, ['gen-1']);
  assert.equal(records.length, 3);
  assert.deepEqual(evicted.map((record) => record.stimulusId), ['gen-1']);
  assert.equal(tracker.getBufferStats().size, 2);
  assert.equal(tracker.getBufferStats().capacity, 2);
  assert.equal(tracker.getBufferStats().evictedCount, 1);
  assert.deepEqual(
    tracker.getRecords().map((record) => record.stimulusId),
    ['explicit-2', 'gen-2'],
  );

  // Duplicate explicit ids are rejected even after draining the buffer.
  assert.equal(tracker.present({ stimulusId: 'explicit-2' }), null);
  const drained = tracker.drainRecords();
  assert.equal(drained.length, 2);
  assert.equal(tracker.getRecords().length, 0);
  assert.equal(tracker.present({ stimulusId: 'explicit-2' }), null);
  tracker.clearBuffer();
  assert.equal(tracker.getBufferStats().size, 0);

  const revert = tracker.applyConfigurationChange({
    scope: 'VISUAL',
    field: 'accentColour',
    newValue: '#F2C98A',
    source: 'TEACHER_SETTING',
  });
  assert.ok(revert);
  assert.equal(changes.length, 2);
  assert.equal(liveChanges.length, 1);

  tracker.dispose();
  tracker.dispose();
  assert.equal(tracker.isDisposed(), true);
  assert.equal(tracker.present(), null);
  assert.equal(
    tracker.applyConfigurationChange({
      scope: 'VISUAL',
      field: 'textSize',
      newValue: 20,
      source: 'TEACHER_SETTING',
    }),
    null,
  );
  assert.equal(tracker.getRecords().length, 0);
});

test('audio tracker records all five audio categories with actual playback timing', async () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver, {
    effectiveConfigHash: 'audio-hash',
  });
  assert.deepEqual(
    presentation.getAudioConfiguration(),
    DEFAULT_AUDIO_STIMULUS_SETTINGS,
  );

  const records: AudioStimulusRecord[] = [];
  for (const [index, category] of AUDIO_CATEGORIES.entries()) {
    const startIso = clock.utcNow();
    const pending = presentation.playAudio({
      stimulusId: `audio-category-${index}`,
      audioAssetId: `clip:category-${index}`,
      audioCategory: category,
      configuredVolume: 0.6,
      playbackRate: 1.1,
      playback: { kind: 'CLIP', url: `/audio/category-${index}.mp3` },
    });
    assert.equal(presentation.getActiveAudioPlaybacks().length, 1);
    assert.equal(
      presentation.getActiveAudioPlaybacks()[0]?.stimulusId,
      `audio-category-${index}`,
    );
    assert.equal(driver.pendingClipCount, 1);
    clock.advance(125);
    driver.finishClip(true);
    const record = await pending;
    assert.ok(record);
    records.push(record);

    assert.equal(record.stimulusId, `audio-category-${index}`);
    assert.equal(record.studentId, 'TEST-STUDENT-A');
    assert.equal(record.sessionId, 'sess-test-1');
    assert.equal(record.trialId, 'trial-test-1');
    assert.equal(record.activityId, 'builtin-test');
    assert.equal(record.objectiveId, 'TEST-OBJ-01');
    assert.equal(record.effectiveConfigHash, 'audio-hash');
    assert.equal(record.audioAssetId, `clip:category-${index}`);
    assert.equal(record.audioCategory, category);
    assert.equal(record.playbackStart, startIso);
    assert.equal(record.playbackEnd, clock.utcNow());
    assert.equal(record.playbackDurationMs, 125);
    assert.equal(record.configuredVolume, 0.6);
    assert.equal(record.playbackRate, 1.1);
    assert.equal(record.replayCount, 0);
    assert.equal(record.muted, false);
    assert.equal(record.interrupted, false);
    assert.equal(record.narrationEnabled, true);
    assert.equal(isAudioStimulusAvailable(record), true);
    assert.equal(
      getStimulusAvailabilityTimestamp(record),
      record.playbackStart,
    );
    assert.equal(presentation.getActiveAudioPlaybacks().length, 0);
  }
  assert.equal(records.length, 5);
  assert.equal(presentation.getAudioRecords().length, 5);
  assert.equal(driver.clipCalls.length, 5);
  assert.equal(driver.clipCalls[0]?.volume, 0.6);
  assert.equal(driver.clipCalls[0]?.url, '/audio/category-0.mp3');

  // Narration line/mode/clipBase are forwarded unchanged to the driver.
  const narrationStart = clock.utcNow();
  const narrationPending = presentation.playAudio({
    stimulusId: 'audio-narration',
    audioAssetId: 'narration:round:test',
    audioCategory: 'INSTRUCTION',
    playback: {
      kind: 'NARRATION',
      line: { ml: 'വായിക്കുക', en: 'Read', roman: 'vaayikkuka' },
      mode: 'both',
      clipBase: '/audio/rounds/test',
    },
  });
  assert.equal(driver.narrationCalls.length, 1);
  assert.deepEqual(driver.narrationCalls[0], {
    line: { ml: 'വായിക്കുക', en: 'Read', roman: 'vaayikkuka' },
    mode: 'both',
    clipBase: '/audio/rounds/test',
  });
  clock.advance(300);
  driver.finishNarration();
  const narrationRecord = await narrationPending;
  assert.ok(narrationRecord);
  assert.equal(narrationRecord.audioCategory, 'INSTRUCTION');
  assert.equal(narrationRecord.playbackStart, narrationStart);
  assert.equal(narrationRecord.playbackEnd, clock.utcNow());
  assert.equal(narrationRecord.playbackDurationMs, 300);
  assert.equal(narrationRecord.interrupted, false);
  assert.equal(narrationRecord.configuredVolume, 0.9);
  assert.equal(narrationRecord.playbackRate, 1);

  // Supported SFX names complete on the existing audio service immediately.
  const sfxRecord = await presentation.playAudio({
    stimulusId: 'audio-sfx',
    audioAssetId: 'sfx:click',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'SFX', name: 'click' },
  });
  assert.ok(sfxRecord);
  assert.deepEqual(driver.sfxCalls, ['click']);
  assert.equal(sfxRecord.audioCategory, 'GENERAL_FEEDBACK');
  assert.equal(sfxRecord.playbackDurationMs, 0);
  assert.equal(sfxRecord.playbackStart, sfxRecord.playbackEnd);
  assert.equal(sfxRecord.interrupted, false);
  assert.equal(isAudioStimulusAvailable(sfxRecord), true);
});

test('audio replay counts, duplicate ids and invalid inputs are handled', async () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);

  for (let index = 0; index < 3; index += 1) {
    const pending = presentation.playAudio({
      stimulusId: `replay-${index}`,
      audioAssetId: 'clip:apple',
      audioCategory: 'GENERAL_FEEDBACK',
      playback: { kind: 'CLIP', url: '/audio/apple.mp3' },
    });
    clock.advance(100);
    driver.finishClip(true);
    const record = await pending;
    assert.ok(record);
    assert.equal(record.replayCount, index);
    assert.equal(record.playbackDurationMs, 100);
  }

  const differentAsset = presentation.playAudio({
    stimulusId: 'other-asset',
    audioAssetId: 'clip:ball',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'CLIP', url: '/audio/ball.mp3' },
  });
  clock.advance(100);
  driver.finishClip(true);
  const otherRecord = await differentAsset;
  assert.ok(otherRecord);
  assert.equal(otherRecord.replayCount, 0);

  // Replays are scoped to the session and trial.
  const otherTrial = createPresentation(clock, driver, {
    trialId: 'trial-other',
  }).presentation;
  const otherTrialPending = otherTrial.playAudio({
    stimulusId: 'other-trial-apple',
    audioAssetId: 'clip:apple',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'CLIP', url: '/audio/apple.mp3' },
  });
  clock.advance(100);
  driver.finishClip(true);
  const otherTrialRecord = await otherTrialPending;
  assert.ok(otherTrialRecord);
  assert.equal(otherTrialRecord.replayCount, 0);

  // Duplicate ids are rejected across visual/audio and while audio is active.
  const duplicateDriver = new SimulatedAudioDriver();
  const duplicateClock = new TestClock();
  const duplicate = createPresentation(duplicateClock, duplicateDriver).presentation;
  assert.ok(duplicate.presentVisual({ stimulusId: 'taken-id' }));
  assert.equal(
    await duplicate.playAudio({
      stimulusId: 'taken-id',
      audioAssetId: 'clip:duplicate-visual',
      audioCategory: 'GENERAL_FEEDBACK',
      playback: { kind: 'CLIP', url: '/duplicate.mp3' },
    }),
    null,
  );
  const activePromise = duplicate.playAudio({
    stimulusId: 'active-id',
    audioAssetId: 'clip:active',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'CLIP', url: '/active.mp3' },
  });
  duplicateClock.advance(50);
  assert.equal(
    await duplicate.playAudio({
      stimulusId: 'active-id',
      audioAssetId: 'clip:active',
      audioCategory: 'GENERAL_FEEDBACK',
      playback: { kind: 'CLIP', url: '/active.mp3' },
    }),
    null,
  );
  assert.equal(duplicateDriver.pendingClipCount, 1);
  duplicateDriver.finishClip(true);
  const activeRecord = await activePromise;
  assert.ok(activeRecord);
  assert.equal(
    await duplicate.playAudio({
      stimulusId: 'active-id',
      audioAssetId: 'clip:active',
      audioCategory: 'GENERAL_FEEDBACK',
    }),
    null,
  );
  assert.equal(duplicateDriver.clipCalls.length, 1);

  // Invalid categories, settings, playback requests and extra fields throw.
  const invalidDriver = new SimulatedAudioDriver();
  const invalid = createPresentation(clock, invalidDriver).presentation;
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'EXPERIMENTAL' as unknown as AudioCategory,
        playback: { kind: 'CLIP', url: '/x.mp3' },
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'GENERAL_FEEDBACK',
        configuredVolume: 1.2,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'GENERAL_FEEDBACK',
        configuredVolume: -0.1,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'GENERAL_FEEDBACK',
        playbackRate: 0,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: '',
        audioCategory: 'GENERAL_FEEDBACK',
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'GENERAL_FEEDBACK',
        playback: {
          kind: 'SFX',
          name: 'experimental' as unknown as AudioSfxName,
        },
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'GENERAL_FEEDBACK',
        playback: {
          kind: 'CLIP',
          url: '/x.mp3',
          experimental: true,
        } as unknown as AudioPlaybackRequest,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'GENERAL_FEEDBACK',
        playback: {
          kind: 'NARRATION',
          line: { ml: 'x', en: 'y' },
          mode: 'fr',
        } as unknown as AudioPlaybackRequest,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      invalid.playAudio({
        audioAssetId: 'clip:x',
        audioCategory: 'GENERAL_FEEDBACK',
        experimental: true,
      } as unknown as AudioPlaybackInput),
    RangeError,
  );
  assert.equal(invalid.getActiveAudioPlaybacks().length, 0);
  assert.equal(invalid.getAudioRecords().length, 0);
  assert.equal(invalidDriver.clipCalls.length, 0);
});

test('muted and narration-disabled audio is recorded as suppressed and unavailable', async () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);

  const mutedStart = clock.utcNow();
  const mutedRecord = await presentation.playAudio({
    stimulusId: 'audio-muted',
    audioAssetId: 'clip:muted',
    audioCategory: 'GENERAL_FEEDBACK',
    muted: true,
    configuredVolume: 0.7,
    playbackRate: 1,
    playback: { kind: 'CLIP', url: '/audio/muted.mp3' },
  });
  assert.ok(mutedRecord);
  assert.equal(mutedRecord.muted, true);
  assert.equal(mutedRecord.narrationEnabled, true);
  assert.equal(mutedRecord.playbackStart, mutedStart);
  assert.equal(mutedRecord.playbackEnd, mutedStart);
  assert.equal(mutedRecord.playbackDurationMs, 0);
  assert.equal(mutedRecord.interrupted, false);
  assert.equal(mutedRecord.replayCount, 0);
  assert.equal(isAudioStimulusAvailable(mutedRecord), false);
  assert.equal(driver.clipCalls.length, 0);
  assert.equal(driver.pendingClipCount, 0);

  // Instruction and narration are suppressed when narration is disabled.
  for (const [index, category] of (
    ['INSTRUCTION', 'NARRATION'] as const
  ).entries()) {
    const record = await presentation.playAudio({
      stimulusId: `audio-suppressed-${index}`,
      audioAssetId: `narration:suppressed-${index}`,
      audioCategory: category,
      narrationEnabled: false,
      playback: {
        kind: 'NARRATION',
        line: { ml: 'നിർദ്ദേശം', en: 'Instruction' },
        mode: 'both',
      },
    });
    assert.ok(record);
    assert.equal(record.audioCategory, category);
    assert.equal(record.muted, false);
    assert.equal(record.narrationEnabled, false);
    assert.equal(record.playbackDurationMs, 0);
    assert.equal(record.playbackStart, record.playbackEnd);
    assert.equal(record.interrupted, false);
    assert.equal(isAudioStimulusAvailable(record), false);
  }
  assert.equal(driver.narrationCalls.length, 0);
  assert.equal(driver.pendingNarrationCount, 0);

  // Non-speech categories still play with narration disabled.
  for (const [index, category] of (
    ['ANIMAL_SOUND', 'POSITIVE_FEEDBACK', 'GENERAL_FEEDBACK'] as const
  ).entries()) {
    const recordPromise = presentation.playAudio({
      stimulusId: `audio-played-${index}`,
      audioAssetId: `clip:played-${index}`,
      audioCategory: category,
      narrationEnabled: false,
      playback: { kind: 'CLIP', url: `/audio/played-${index}.mp3` },
    });
    clock.advance(60);
    driver.finishClip(true);
    const record = await recordPromise;
    assert.ok(record);
    assert.equal(record.audioCategory, category);
    assert.equal(record.muted, false);
    assert.equal(record.narrationEnabled, false);
    assert.equal(record.playbackDurationMs, 60);
    assert.equal(record.interrupted, false);
    assert.equal(isAudioStimulusAvailable(record), true);
  }
  assert.equal(driver.clipCalls.length, 3);
});

test('interrupted audio captures actual duration and delegates speech cancellation', async () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);

  const startIso = clock.utcNow();
  const pending = presentation.playAudio({
    stimulusId: 'audio-interrupt',
    audioAssetId: 'narration:instruction:interrupt',
    audioCategory: 'INSTRUCTION',
    playback: {
      kind: 'NARRATION',
      line: { ml: 'വിശദീകരണം', en: 'Instruction' },
      mode: 'both',
    },
  });
  assert.equal(presentation.getActiveAudioPlaybacks().length, 1);
  clock.advance(420);
  const interruptedRecords = presentation.interruptAudio('audio-interrupt');
  assert.equal(interruptedRecords.length, 1);
  const record = await pending;
  assert.ok(record);
  assert.equal(record, interruptedRecords[0]);
  assert.equal(record.interrupted, true);
  assert.equal(record.playbackStart, startIso);
  assert.equal(record.playbackEnd, clock.utcNow());
  assert.equal(record.playbackDurationMs, 420);
  assert.equal(driver.cancelSpeechCount, 1);
  assert.equal(presentation.getActiveAudioPlaybacks().length, 0);
  assert.deepEqual(presentation.interruptAudio('audio-interrupt'), []);
  assert.deepEqual(presentation.interruptAudio('missing'), []);

  // interruptAudio() with no id interrupts every active playback at one instant.
  const narrationPromise = presentation.playAudio({
    stimulusId: 'audio-all-1',
    audioAssetId: 'narration:instruction:all',
    audioCategory: 'INSTRUCTION',
    playback: {
      kind: 'NARRATION',
      line: { ml: 'നിർദ്ദേശം', en: 'Instruction' },
      mode: 'en',
    },
  });
  const clipPromise = presentation.playAudio({
    stimulusId: 'audio-all-2',
    audioAssetId: 'clip:all',
    audioCategory: 'ANIMAL_SOUND',
    playback: { kind: 'CLIP', url: '/audio/all.mp3' },
  });
  assert.equal(presentation.getActiveAudioPlaybacks().length, 2);
  clock.advance(250);
  const endIso = clock.utcNow();
  const allRecords = presentation.interruptAudio();
  assert.equal(allRecords.length, 2);
  const narrationRecord = await narrationPromise;
  const clipRecord = await clipPromise;
  assert.ok(narrationRecord);
  assert.ok(clipRecord);
  assert.deepEqual(
    allRecords.map((item) => item.stimulusId).sort(),
    ['audio-all-1', 'audio-all-2'],
  );
  assert.equal(narrationRecord.interrupted, true);
  assert.equal(clipRecord.interrupted, true);
  assert.equal(narrationRecord.playbackEnd, endIso);
  assert.equal(clipRecord.playbackEnd, endIso);
  assert.equal(narrationRecord.playbackDurationMs, 250);
  assert.equal(clipRecord.playbackDurationMs, 250);
  assert.equal(driver.cancelSpeechCount, 2);
  assert.equal(presentation.getActiveAudioPlaybacks().length, 0);
});

test('audio driver failures mark playback interrupted and settings changes are forward-only', async () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);
  const changes: PresentationConfigChange[] = [];
  const unsubscribe = presentation.subscribeConfigChanges((change) =>
    changes.push(change),
  );

  const activePromise = presentation.playAudio({
    stimulusId: 'stim-active',
    audioAssetId: 'narration:active',
    audioCategory: 'INSTRUCTION',
    playback: {
      kind: 'NARRATION',
      line: { ml: 'പഠിക്കാം', en: 'Let us learn' },
      mode: 'ml',
    },
  });
  assert.equal(presentation.getActiveAudioPlaybacks()[0]?.configuredVolume, 0.9);
  assert.equal(presentation.getActiveAudioPlaybacks()[0]?.playbackRate, 1);

  const volumeChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'configuredVolume',
    newValue: 0.4,
    source: 'TEACHER_SETTING',
  });
  assert.ok(volumeChange);
  assert.equal(volumeChange.changeId, 'cfg-1');
  assert.equal(volumeChange.previousValue, 0.9);
  assert.equal(volumeChange.newValue, 0.4);

  assert.equal(
    presentation.recordConfigurationChange({
      scope: 'AUDIO',
      field: 'configuredVolume',
      newValue: 0.4,
      source: 'TEACHER_SETTING',
    }),
    null,
  );

  const rateChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'playbackRate',
    newValue: 1.5,
    source: 'TEACHER_APPROVED_ADAPTATION',
    stimulusId: 'stim-active',
  });
  assert.ok(rateChange);
  assert.equal(rateChange.changeId, 'cfg-2');
  assert.equal(rateChange.stimulusId, 'stim-active');

  // Active playback keeps the settings captured at its start.
  clock.advance(200);
  driver.finishNarration();
  const activeRecord = await activePromise;
  assert.ok(activeRecord);
  assert.equal(activeRecord.configuredVolume, 0.9);
  assert.equal(activeRecord.playbackRate, 1);
  assert.equal(activeRecord.playbackDurationMs, 200);
  assert.equal(activeRecord.replayCount, 0);

  // Future playback uses the updated configured volume and rate.
  const nextPromise = presentation.playAudio({
    stimulusId: 'audio-next',
    audioAssetId: 'clip:next',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'CLIP', url: '/audio/next.mp3' },
  });
  assert.equal(driver.clipCalls.length, 1);
  assert.equal(driver.clipCalls[0]?.volume, 0.4);
  clock.advance(80);
  driver.finishClip(true);
  const nextRecord = await nextPromise;
  assert.ok(nextRecord);
  assert.equal(nextRecord.configuredVolume, 0.4);
  assert.equal(nextRecord.playbackRate, 1.5);
  assert.equal(nextRecord.playbackDurationMs, 80);

  // Configuring mute suppresses future playback and is recorded.
  const muteChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'muted',
    newValue: true,
    source: 'ACTIVITY_CONFIGURATION',
  });
  assert.ok(muteChange);
  assert.equal(muteChange.changeId, 'cfg-3');
  const suppressedRecord = await presentation.playAudio({
    stimulusId: 'audio-suppressed',
    audioAssetId: 'clip:suppressed',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'CLIP', url: '/audio/suppressed.mp3' },
  });
  assert.ok(suppressedRecord);
  assert.equal(suppressedRecord.muted, true);
  assert.equal(suppressedRecord.playbackDurationMs, 0);
  assert.equal(isAudioStimulusAvailable(suppressedRecord), false);
  assert.equal(driver.clipCalls.length, 1);

  const unmuteChange = presentation.recordConfigurationChange({
    scope: 'AUDIO',
    field: 'muted',
    newValue: false,
    source: 'ACTIVITY_CONFIGURATION',
  });
  assert.ok(unmuteChange);
  assert.equal(unmuteChange.changeId, 'cfg-4');
  assert.equal(changes.length, 4);
  assert.deepEqual(presentation.getConfigurationChanges(), changes);
  unsubscribe();

  // Driver-reported failures/interruption are captured with actual duration.
  const clipFailPromise = presentation.playAudio({
    stimulusId: 'clip-fail',
    audioAssetId: 'clip:fail',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'CLIP', url: '/audio/fail.mp3' },
  });
  clock.advance(110);
  driver.finishClip(false);
  const clipFail = await clipFailPromise;
  assert.ok(clipFail);
  assert.equal(clipFail.interrupted, true);
  assert.equal(clipFail.playbackDurationMs, 110);

  const narrationFailPromise = presentation.playAudio({
    stimulusId: 'narration-fail',
    audioAssetId: 'narration:fail',
    audioCategory: 'NARRATION',
    playback: {
      kind: 'NARRATION',
      line: { ml: 'വായന', en: 'Reading' },
      mode: 'en',
    },
  });
  clock.advance(75);
  driver.finishNarration('reject');
  const narrationFail = await narrationFailPromise;
  assert.ok(narrationFail);
  assert.equal(narrationFail.interrupted, true);
  assert.equal(narrationFail.playbackDurationMs, 75);
  assert.equal(narrationFail.audioCategory, 'NARRATION');

  // Direct trackers reject changes for the wrong scope or an unknown source.
  const visualTracker = new StimulusTracker({ context: baseContext });
  assert.throws(
    () =>
      visualTracker.applyConfigurationChange({
        scope: 'AUDIO',
        field: 'configuredVolume',
        newValue: 0.5,
        source: 'TEACHER_SETTING',
      } as unknown as VisualConfigurationChangeInput),
    RangeError,
  );
  visualTracker.dispose();

  const audioTracker = new AudioTracker({ context: baseContext, driver });
  assert.throws(
    () =>
      audioTracker.applyConfigurationChange({
        scope: 'VISUAL',
        field: 'backgroundColour',
        newValue: '#000000',
        source: 'TEACHER_SETTING',
      } as unknown as AudioConfigurationChangeInput),
    RangeError,
  );
  assert.throws(
    () =>
      audioTracker.applyConfigurationChange({
        scope: 'AUDIO',
        field: 'configuredVolume',
        newValue: 0.5,
        source: 'UNKNOWN' as unknown as ConfigChangeSource,
      }),
    RangeError,
  );
  audioTracker.dispose();
});

test('audio tracker without a driver records immediately; disposal finalises active playback', async () => {
  const clock = new TestClock();
  const offlineRecords: AudioStimulusRecord[] = [];
  const offline = new AudioTracker({
    context: baseContext,
    onRecord: (record) => offlineRecords.push(record),
    dependencies: { nowMs: clock.nowMs, utcNow: clock.utcNow },
  });
  const offlineRecord = await offline.play({
    stimulusId: 'offline-clip',
    audioAssetId: 'clip:offline',
    audioCategory: 'ANIMAL_SOUND',
    playback: { kind: 'CLIP', url: '/audio/offline.mp3' },
  });
  assert.ok(offlineRecord);
  assert.equal(offlineRecord.playbackDurationMs, 0);
  assert.equal(offlineRecord.interrupted, false);
  assert.equal(offlineRecord.muted, false);
  assert.equal(isAudioStimulusAvailable(offlineRecord), true);
  assert.equal(offlineRecords.length, 1);
  offline.dispose();

  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);
  const pending = presentation.playAudio({
    stimulusId: 'dispose-active',
    audioAssetId: 'clip:dispose',
    audioCategory: 'GENERAL_FEEDBACK',
    playback: { kind: 'CLIP', url: '/audio/dispose.mp3' },
  });
  clock.advance(40);
  presentation.dispose();
  const record = await pending;
  assert.ok(record);
  assert.equal(record.interrupted, true);
  assert.equal(record.playbackDurationMs, 40);
  assert.equal(presentation.isDisposed(), true);
  assert.equal(presentation.presentVisual(), null);
  assert.equal(
    await presentation.playAudio({
      stimulusId: 'after-dispose',
      audioAssetId: 'clip:after',
      audioCategory: 'GENERAL_FEEDBACK',
    }),
    null,
  );
  assert.equal(
    presentation.recordConfigurationChange({
      scope: 'AUDIO',
      field: 'muted',
      newValue: true,
      source: 'TEACHER_SETTING',
    }),
    null,
  );
  assert.deepEqual(presentation.getVisualRecords(), []);
  assert.deepEqual(presentation.getAudioRecords(), []);
  assert.deepEqual(presentation.getConfigurationChanges(), []);
  assert.deepEqual(presentation.interruptAudio(), []);
  presentation.dispose();
});

test('presentation tracker bounds buffers and notifies eviction hooks', () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver, {}, 2);
  assert.ok(presentation.presentVisual({ stimulusId: 'bounded-1' }));
  assert.ok(presentation.presentVisual({ stimulusId: 'bounded-2' }));
  assert.ok(presentation.presentVisual({ stimulusId: 'bounded-3' }));
  assert.equal(presentation.getVisualRecords().length, 2);
  assert.deepEqual(
    presentation.getVisualRecords().map((record) => record.stimulusId),
    ['bounded-2', 'bounded-3'],
  );
  const stats = presentation.getBufferStats();
  assert.equal(stats.visual.capacity, 2);
  assert.equal(stats.visual.size, 2);
  assert.equal(stats.visual.evictedCount, 1);
  assert.equal(stats.audio.capacity, 2);
  assert.equal(stats.audio.size, 0);
  assert.equal(stats.audio.evictedCount, 0);
});

test('presentation tracker associates stimuli with interactions through trialId, stimulusId and timestamps without causal inference', async () => {
  const clock = new TestClock();
  const driver = new SimulatedAudioDriver();
  const { presentation } = createPresentation(clock, driver);
  const interactions = createInteractionTracker(clock);
  assert.ok(interactions.startActivity());
  clock.advance(100);

  // t = 1100 prepare, t = 1300 actually available.
  assert.ok(
    presentation.prepareVisual({
      stimulusId: 'v-explicit',
      backgroundColour: '#FFFFFF',
    }),
  );
  clock.advance(200);
  const explicitVisual = presentation.markVisualAvailable('v-explicit');
  assert.ok(explicitVisual);

  // Audio starts at t = 1350 and finishes at t = 1400.
  clock.advance(50);
  const clipPending = presentation.playAudio({
    stimulusId: 'a-clip',
    audioAssetId: 'clip:association',
    audioCategory: 'ANIMAL_SOUND',
    playback: { kind: 'CLIP', url: '/audio/cow.mp3' },
  });
  clock.advance(50);
  driver.finishClip(true);
  const audioRecord = await clipPending;
  assert.ok(audioRecord);
  assert.equal(audioRecord.playbackStart, new Date(clock.epochMs + 1350).toISOString());
  assert.equal(audioRecord.playbackEnd, new Date(clock.epochMs + 1400).toISOString());

  // Explicit stimulusId at t = 1450 (150 ms after visual availability).
  clock.advance(50);
  const explicitEvent = interactions.recordTargetSelected({
    stimulusId: 'v-explicit',
    targetId: 't-explicit',
  });
  assert.ok(explicitEvent);
  assert.equal(explicitEvent.timestamp, new Date(clock.epochMs + 1450).toISOString());

  // Muted audio at t = 1500 is recorded but excluded from associations.
  clock.advance(50);
  const mutedAudio = await presentation.playAudio({
    stimulusId: 'a-muted',
    audioAssetId: 'clip:muted-association',
    audioCategory: 'INSTRUCTION',
    muted: true,
    playback: { kind: 'CLIP', url: '/audio/muted-association.mp3' },
  });
  assert.ok(mutedAudio);
  assert.equal(isAudioStimulusAvailable(mutedAudio), false);

  // Implicit interaction at t = 1550.
  clock.advance(50);
  const implicitEvent = interactions.recordTargetSelected({
    targetId: 't-implicit',
  });
  assert.ok(implicitEvent);

  // Explicitly naming muted audio does not associate it.
  clock.advance(50);
  const mutedExplicitEvent = interactions.recordTargetSelected({
    stimulusId: 'a-muted',
    targetId: 't-muted-explicit',
  });
  assert.ok(mutedExplicitEvent);

  // A visual prepared at t = 1650 but only available at t = 1750.
  clock.advance(50);
  assert.ok(presentation.prepareVisual({ stimulusId: 'v-later' }));
  clock.advance(50);
  const explicitBeforeEvent = interactions.recordTargetSelected({
    stimulusId: 'v-later',
    targetId: 't-before-explicit',
  });
  assert.ok(explicitBeforeEvent);
  const implicitBeforeEvent = interactions.recordTargetSelected({
    targetId: 't-before-implicit',
  });
  assert.ok(implicitBeforeEvent);
  clock.advance(50);
  const laterVisual = presentation.markVisualAvailable('v-later');
  assert.ok(laterVisual);

  // Unknown explicit stimulus at t = 1850.
  clock.advance(100);
  const unknownExplicitEvent = interactions.recordTargetSelected({
    stimulusId: 'missing-id',
    targetId: 't-unknown',
  });
  assert.ok(unknownExplicitEvent);

  // Different trial at t = 1900.
  clock.advance(50);
  const otherTrialEvent = interactions.recordTargetSelected({
    trialId: 'trial-other',
    targetId: 't-other-trial',
  });
  assert.ok(otherTrialEvent);

  // Different session clone (same clock timestamp as implicitEvent).
  const otherSessionEvent: TrackedInteractionEvent = {
    ...implicitEvent,
    eventId: 'evt-other-session',
    sessionId: 'sess-other',
  };

  // Far later (t = 62900), beyond the default 60 s window.
  clock.advance(61_000);
  const oldImplicitEvent = interactions.recordTargetSelected({
    targetId: 't-old',
  });
  assert.ok(oldImplicitEvent);
  const oldExplicitEvent = interactions.recordTargetSelected({
    stimulusId: 'v-explicit',
    targetId: 't-old-explicit',
  });
  assert.ok(oldExplicitEvent);

  const allEvents: TrackedInteractionEvent[] = [
    explicitEvent,
    implicitEvent,
    mutedExplicitEvent,
    explicitBeforeEvent,
    implicitBeforeEvent,
    unknownExplicitEvent,
    otherTrialEvent,
    oldImplicitEvent,
    oldExplicitEvent,
  ];
  const associations = presentation.associateInteractions(allEvents);

  // Explicit link only to the named available stimulus (not a-clip).
  const explicitLinks = associationsFor(associations, explicitEvent.eventId);
  assert.equal(explicitLinks.length, 1);
  const explicitLink = explicitLinks[0];
  assert.ok(explicitLink);
  assert.deepEqual(Object.keys(explicitLink).sort(), [
    'associationBasis',
    'causalInference',
    'elapsedSinceAvailabilityMs',
    'interactionEventId',
    'interactionTimestamp',
    'interactionType',
    'sessionId',
    'stimulusAvailableAt',
    'stimulusId',
    'stimulusKind',
    'trialId',
  ]);
  assert.equal(explicitLink.interactionEventId, explicitEvent.eventId);
  assert.equal(explicitLink.interactionType, 'TARGET_SELECTED');
  assert.equal(explicitLink.stimulusId, 'v-explicit');
  assert.equal(explicitLink.stimulusKind, 'VISUAL');
  assert.equal(explicitLink.sessionId, 'sess-test-1');
  assert.equal(explicitLink.trialId, 'trial-test-1');
  assert.equal(
    explicitLink.stimulusAvailableAt,
    explicitVisual.presentationTimestamp,
  );
  assert.equal(explicitLink.interactionTimestamp, explicitEvent.timestamp);
  assert.equal(explicitLink.elapsedSinceAvailabilityMs, 150);
  assert.equal(explicitLink.associationBasis, 'EXPLICIT_STIMULUS_ID');
  assert.equal(explicitLink.causalInference, false);
  assert.equal('emotion' in explicitLink, false);
  assert.equal('preference' in explicitLink, false);
  assert.equal('liked' in explicitLink, false);

  // Implicit link: all available same-trial stimuli within the window,
  // excluding muted audio, ordered by availability.
  const implicitLinks = associationsFor(associations, implicitEvent.eventId);
  assert.equal(implicitLinks.length, 2);
  assert.deepEqual(
    implicitLinks.map((item) => item.stimulusId),
    ['v-explicit', 'a-clip'],
  );
  assert.equal(implicitLinks[0]?.stimulusKind, 'VISUAL');
  assert.equal(implicitLinks[0]?.elapsedSinceAvailabilityMs, 250);
  assert.equal(implicitLinks[0]?.associationBasis, 'SAME_TRIAL_TIME_WINDOW');
  assert.equal(implicitLinks[1]?.stimulusKind, 'AUDIO');
  assert.equal(implicitLinks[1]?.elapsedSinceAvailabilityMs, 200);
  assert.equal(implicitLinks[1]?.stimulusAvailableAt, audioRecord.playbackStart);
  assert.equal(implicitLinks[1]?.associationBasis, 'SAME_TRIAL_TIME_WINDOW');
  assert.equal(implicitLinks[1]?.causalInference, false);

  // Muted audio never associates, even when explicitly named.
  assert.deepEqual(associationsFor(associations, mutedExplicitEvent.eventId), []);

  // A stimulus that is not yet available cannot be associated.
  assert.deepEqual(associationsFor(associations, explicitBeforeEvent.eventId), []);
  const implicitBeforeLinks = associationsFor(
    associations,
    implicitBeforeEvent.eventId,
  );
  assert.deepEqual(
    implicitBeforeLinks.map((item) => item.stimulusId),
    ['v-explicit', 'a-clip'],
  );
  assert.equal(implicitBeforeLinks[0]?.elapsedSinceAvailabilityMs, 400);
  assert.equal(implicitBeforeLinks[1]?.elapsedSinceAvailabilityMs, 350);
  assert.equal(
    implicitBeforeLinks.some((item) => item.stimulusId === 'v-later'),
    false,
  );

  // Unknown explicit id, other trial, other session and stale interactions
  // produce no associations.
  assert.deepEqual(associationsFor(associations, unknownExplicitEvent.eventId), []);
  assert.deepEqual(associationsFor(associations, otherTrialEvent.eventId), []);
  assert.deepEqual(associationsFor(associations, otherSessionEvent.eventId), []);
  assert.deepEqual(associationsFor(associations, oldImplicitEvent.eventId), []);
  assert.equal(associationsFor(associations, otherSessionEvent.eventId).length, 0);

  // Explicit links still work beyond the implicit time window.
  const oldExplicitLinks = associationsFor(associations, oldExplicitEvent.eventId);
  assert.equal(oldExplicitLinks.length, 1);
  assert.equal(oldExplicitLinks[0]?.stimulusId, 'v-explicit');
  assert.equal(oldExplicitLinks[0]?.associationBasis, 'EXPLICIT_STIMULUS_ID');
  assert.equal(oldExplicitLinks[0]?.elapsedSinceAvailabilityMs, 61_600);

  // Window overrides only affect implicit links and validate their input.
  const narrow = presentation.associateInteractions([implicitEvent], {
    associationWindowMs: 100,
  });
  assert.deepEqual(narrow, []);
  const exact = presentation.associateInteractions([implicitEvent], {
    associationWindowMs: 200,
  });
  assert.deepEqual(
    exact.map((item) => item.stimulusId),
    ['a-clip'],
  );
  assert.throws(
    () =>
      presentation.associateInteractions([implicitEvent], {
        associationWindowMs: -1,
      }),
    RangeError,
  );
  assert.throws(
    () =>
      presentation.associateInteractions([implicitEvent], {
        associationWindowMs: Number.NaN,
      }),
    RangeError,
  );

  // Buffer record overview remains ordered by actual availability.
  assert.deepEqual(
    presentation.getAllRecords().map((record) => record.stimulusId),
    ['v-explicit', 'a-clip', 'a-muted', 'v-later'],
  );

  interactions.dispose();
});

test('Task 2 interaction tracking carries an optional stimulusId for association', () => {
  const clock = new TestClock();
  const tracker = createInteractionTracker(clock);
  assert.ok(tracker.startActivity());

  tracker.setCurrentStimulusId('stim-reference');
  clock.advance(100);
  const selected = tracker.recordTargetSelected({ targetId: 'target-red' });
  assert.ok(selected);
  assert.equal(selected.stimulusId, 'stim-reference');
  assert.equal(toInteractionEvent(selected).payload.stimulusId, 'stim-reference');

  // Per-event override wins over the current stimulus.
  const submitted = tracker.recordAnswerSubmitted({
    stimulusId: 'stim-override',
    outcome: 'CORRECT',
  });
  assert.ok(submitted);
  assert.equal(submitted.stimulusId, 'stim-override');
  assert.equal(toInteractionEvent(submitted).payload.stimulusId, 'stim-override');

  tracker.setCurrentStimulusId(undefined);
  const plain = tracker.recordTargetSelected({ targetId: 'target-blue' });
  assert.ok(plain);
  assert.equal(plain.stimulusId, undefined);
  assert.equal(toInteractionEvent(plain).payload.stimulusId, undefined);
  assert.equal('stimulusId' in toInteractionEvent(plain).payload, false);

  assert.throws(() => tracker.setCurrentStimulusId('   '), RangeError);
  assert.throws(
    () => tracker.recordTargetSelected({ stimulusId: '' }),
    RangeError,
  );
  tracker.dispose();
});

test('audio/narration adapter reuses existing contracts outside the pure engine barrel', async () => {
  assert.equal('createAudioServiceDriver' in engine, false);
  assert.equal('audioCategoryForSfx' in engine, false);

  const clock = new TestClock();
  const fakeAudio = new SimulatedAudioDriver();
  const tracker = new AudioTracker({
    context: baseContext,
    driver: createAudioServiceDriver(fakeAudio),
    dependencies: { nowMs: clock.nowMs, utcNow: clock.utcNow },
  });

  assert.equal(audioCategoryForSfx('correct'), 'POSITIVE_FEEDBACK');
  assert.equal(audioCategoryForSfx('levelup'), 'POSITIVE_FEEDBACK');
  assert.equal(audioCategoryForSfx('click'), 'GENERAL_FEEDBACK');
  assert.equal(audioCategoryForSfx('whoosh'), 'GENERAL_FEEDBACK');
  assert.equal(audioCategoryForPhrase('greatJob'), 'POSITIVE_FEEDBACK');
  assert.equal(audioCategoryForPhrase('wellDone'), 'POSITIVE_FEEDBACK');
  assert.equal(audioCategoryForPhrase('listen'), 'NARRATION');

  const listenInput = phraseAudioInput('listen', 'ml');
  assert.equal(listenInput.audioCategory, 'NARRATION');
  assert.equal(listenInput.audioAssetId, 'narration:phrase:listen');
  assert.equal(listenInput.playback?.kind, 'NARRATION');
  const listenPromise = tracker.play(listenInput);
  assert.equal(fakeAudio.narrationCalls.length, 1);
  assert.equal(fakeAudio.narrationCalls[0]?.mode, 'ml');
  assert.equal(fakeAudio.narrationCalls[0]?.line.en, 'Listen carefully.');
  clock.advance(150);
  fakeAudio.finishNarration();
  const listenRecord = await listenPromise;
  assert.ok(listenRecord);
  assert.equal(listenRecord.audioCategory, 'NARRATION');
  assert.equal(listenRecord.playbackDurationMs, 150);

  const praisePromise = tracker.play(praiseAudioInput('both'));
  assert.equal(fakeAudio.narrationCalls.length, 2);
  assert.equal(fakeAudio.narrationCalls[1]?.mode, 'both');
  clock.advance(90);
  fakeAudio.finishNarration();
  const praiseRecord = await praisePromise;
  assert.ok(praiseRecord);
  assert.equal(praiseRecord.audioCategory, 'POSITIVE_FEEDBACK');
  assert.equal(praiseRecord.audioAssetId, 'narration:phrase:greatJob');

  const sfxInput = sfxAudioInput('correct');
  assert.equal(sfxInput.audioAssetId, 'sfx:correct');
  assert.equal(sfxInput.audioCategory, 'POSITIVE_FEEDBACK');
  const sfxRecord = await tracker.play(sfxInput);
  assert.ok(sfxRecord);
  assert.deepEqual(fakeAudio.sfxCalls, ['correct']);
  assert.equal(sfxRecord.playbackDurationMs, 0);

  const clipInput = teacherConfiguredClipAudioInput(
    'animal:cow',
    'ANIMAL_SOUND',
    '/audio/cow.mp3',
    { configuredVolume: 0.6 },
  );
  assert.equal(clipInput.audioAssetId, 'animal:cow');
  assert.equal(clipInput.audioCategory, 'ANIMAL_SOUND');
  const clipPromise = tracker.play(clipInput);
  assert.equal(fakeAudio.clipCalls[0]?.url, '/audio/cow.mp3');
  assert.equal(fakeAudio.clipCalls[0]?.volume, 0.6);
  clock.advance(120);
  fakeAudio.finishClip(true);
  const clipRecord = await clipPromise;
  assert.ok(clipRecord);
  assert.equal(clipRecord.audioCategory, 'ANIMAL_SOUND');
  assert.equal(clipRecord.configuredVolume, 0.6);
  assert.equal(clipRecord.playbackDurationMs, 120);
  tracker.dispose();
});
