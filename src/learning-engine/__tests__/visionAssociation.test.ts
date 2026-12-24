import test from 'node:test';
import assert from 'node:assert/strict';
import { associateObservationToStimulus, associateObservations, observationWindowForStimulus } from '../vision/StimulusAssociation';
import { resolveVisionConfig } from '../vision/VisionConfig';
import type { ObservationRecord, StimulusEventRef } from '../vision/VisionTypes';

function makeObservation(windowStart: number, windowEnd: number): ObservationRecord {
  return {
    observationId: 'obs-1',
    sessionId: 's1',
    trialId: null,
    activityId: null,
    researchParticipantId: null,
    stimulusId: null,
    windowStart,
    windowEnd,
    validSampleCount: 1,
    missingSampleCount: 0,
    meanYaw: 0,
    meanPitch: 0,
    meanRoll: 0,
    orientationChange: null,
    movementMagnitude: null,
    movementFrequency: null,
    relativeFaceSizeChange: null,
    trackingQuality: 'GOOD',
    observationStatus: 'VALID',
    configurationVersion: 'task8b-v1',
  };
}

test('observation window for a stimulus uses configured before/after windows', () => {
  const stimulus: StimulusEventRef = { stimulusId: 'st-1', stimulusType: 'NARRATION', timestamp: 10000 };
  const cfg = resolveVisionConfig({ windowMs: { beforeMs: 1000, afterMs: 2000 } });
  const w = observationWindowForStimulus(stimulus, cfg);
  assert.equal(w.start, 9000);
  assert.equal(w.end, 12000);
});

test('overlapping observation matches the stimulus', () => {
  const stimulus: StimulusEventRef = { stimulusId: 'st-1', stimulusType: 'NARRATION', timestamp: 10000 };
  const obs = makeObservation(9500, 10500);
  const assoc = associateObservationToStimulus(obs, stimulus);
  assert.ok(assoc);
  assert.equal(assoc.stimulusId, 'st-1');
  assert.equal(assoc.observationId, 'obs-1');
  assert.equal(assoc.temporalRelation, 'OVERLAP');
  assert.equal(assoc.windowStart, 9500);
  assert.equal(assoc.windowEnd, 10500);
});

test('non-overlapping observation does not match', () => {
  const stimulus: StimulusEventRef = { stimulusId: 'st-1', stimulusType: 'NARRATION', timestamp: 10000 };
  const obs = makeObservation(0, 500);
  assert.equal(associateObservationToStimulus(obs, stimulus), null);
});

test('associateObservations returns all matches', () => {
  const stimulus: StimulusEventRef = { stimulusId: 'st-1', stimulusType: 'NARRATION', timestamp: 10000 };
  const obs = makeObservation(9500, 10500);
  const list = associateObservations([obs], [stimulus]);
  assert.equal(list.length, 1);
  assert.ok(list[0].matched);
});
