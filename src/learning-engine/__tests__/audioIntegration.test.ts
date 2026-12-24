import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { extractFeatures } from "../audio-analysis/AudioFeatureExtractor";
import { decodeWavForNode } from "../audio-analysis/AudioDecoder";
import {
  createMemoryDbState,
  openMemoryDb,
  createSyntheticStudent,
  seedSession,
} from "./helpers/adaptiveTestDb";
const signal = (x: Float32Array) => ({
  pcmSamples: x,
  channelCount: 1,
  sampleRate: 24000,
  numSamples: x.length,
  durationMs: x.length / 24,
  contentHash: "a".repeat(64),
  format: "wav",
});
const tone = () =>
  Float32Array.from(
    { length: 24000 },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * 220 * i) / 24000),
  );
test("audio FFT and pitch agree with a known 220 Hz sinusoid", () => {
  const p = extractFeatures(signal(tone()));
  assert.ok(Math.abs(p.dominantHz! - 220) < 12);
  assert.ok(Math.abs(p.pitchHz! - 220) < 3);
  assert.ok(Math.abs(p.rmsDbFS! + 9.03) < 0.02);
  assert.equal(p.estimatedWpm, null);
  assert.ok(Math.abs(p.bandPowerPct.reduce((a, b) => a + b) - 100) < 0.01);
});
test("audio silence and invalid PCM are not valid pitch or speed", () => {
  const p = extractFeatures(signal(new Float32Array(24000)), "test");
  assert.equal(p.pitchHz, null);
  assert.equal(p.rmsDbFS, null);
  assert.equal(p.estimatedWpm, null);
  assert.equal(p.status, "SILENT_AUDIO");
  for (const value of [NaN, Infinity])
    assert.throws(() => extractFeatures(signal(new Float32Array([value]))));
  assert.equal(decodeWavForNode(new ArrayBuffer(2)).success, false);
});
test("audio measures internal pauses without padding", () => {
  const x = tone();
  x.fill(0, 0, 4800);
  x.fill(0, 9600, 14400);
  x.fill(0, 19200);
  const p = extractFeatures(signal(x), "two words");
  assert.equal(p.pauseCount, 1);
  assert.equal(p.longestPauseMs, 200);
  assert.equal(p.estimatedWpm, 120);
});
test("profiles persist across restart, validate atomically, and clear independently", async () => {
  const state = createMemoryDbState(),
    db = await openMemoryDb(state),
    repo = db.getAdaptiveRepository();
  const row = {
    assetId: "meera/phrase-1",
    profile: extractFeatures(signal(tone())),
  };
  repo.saveAudioProfiles([row, row]);
  assert.throws(() =>
    repo.saveAudioProfiles([
      { ...row, assetId: "arjun/phrase-1" },
      { ...row, assetId: "bad" },
    ]),
  );
  const again = (await openMemoryDb(state)).getAdaptiveRepository();
  assert.deepEqual(again.listAudioProfiles(), [row]);
  again.clearAudioProfiles();
  assert.deepEqual(again.listAudioProfiles(), []);
});
test("consent, deduplication, trial isolation, links, withdrawal and deletion", async () => {
  const state = createMemoryDbState(),
    db = await openMemoryDb(state),
    repo = db.getAdaptiveRepository();
  const studentId = "S-1",
    sessionId = "sess",
    activityId = "builtin-ca-identify-parts",
    trialId = "t";
  createSyntheticStudent(db);
  seedSession(db, { studentId, sessionId });
  const now = Date.now() - 1000;
  const at = (n: number) => new Date(now + n).toISOString();
  for (const id of [trialId, "other"]) {
    repo.saveTrial({
      id,
      sessionId,
      studentId,
      activityId,
      phase: "INDEPENDENT_PRACTICE",
      status: "IN_PROGRESS",
      startedAt: at(-100),
    });
    repo.saveInteractionEvents([
      {
        id: "e" + id,
        studentId,
        sessionId,
        trialId: id,
        eventType: "ANSWER_SUBMITTED",
        occurredAt: at(120),
      },
    ]);
  }
  const e = {
    id: "p",
    studentId,
    trialId,
    activityId,
    sessionId,
    assetId: "meera/" + activityId,
    source: "INITIAL_INSTRUCTION",
    requested: now,
    started: now + 20,
    ended: now + 200,
    status: "completed",
    rate: 1,
    volume: 0.9,
  } as const;
  assert.equal(repo.saveClipEvent(e), false);
  const grant = {
    studentId,
    consentType: "AUDIO_RESPONSE",
    granted: true,
    grantedAt: at(-50),
  };
  repo.saveConsentRecord(grant);
  assert.equal(repo.saveClipEvent({ ...e, sessionId: "wrong" }), false);
  assert.equal(repo.saveClipEvent(e), true);
  assert.equal(repo.saveClipEvent(e), false);
  const sql = await initSqlJs();
  function links() {
    const reader = new sql.Database(state.snapshot!);
    try {
      return (
        reader.exec(
          "SELECT interaction_id,latency_ms FROM audio_response_associations",
        )[0]?.values ?? []
      );
    } finally {
      reader.close();
    }
  }
  assert.deepEqual(links(), [["et", 100]]);
  repo.saveConsentRecord({
    ...grant,
    granted: false,
    grantedAt: at(300),
    withdrawnAt: at(300),
  });
  assert.equal(repo.saveClipEvent({ ...e, id: "p2" }), false);
  repo.deleteClipEvents(studentId);
  assert.deepEqual(links(), []);
});
