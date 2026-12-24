import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { audio } from '../../lib/audio';

/**
 * Task 8A audio confirmation tests. They stub only the browser speech boundary
 * (no real voice or audio device) and verify that completion is confirmed by
 * speech end, never by a resolved void promise.
 */

type FakeUtterance = {
  text: string;
  lang: string;
  voice?: { lang: string; name: string };
  rate: number;
  pitch: number;
  volume: number;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
};

const spoken: FakeUtterance[] = [];
let voices: { lang: string; name: string }[] = [];
let cancelCount = 0;

class FakeSpeechSynthesisUtterance {
  text: string;
  lang = '';
  voice?: { lang: string; name: string };
  rate = 1;
  pitch = 1;
  volume = 1;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
  constructor(text: string) {
    this.text = text;
  }
}

const originalWindow = (globalThis as { window?: unknown }).window;
const originalUtterance = (
  globalThis as { SpeechSynthesisUtterance?: unknown }
).SpeechSynthesisUtterance;

const fakeWindow = {
  speechSynthesis: {
    getVoices: () => voices,
    cancel: () => {
      cancelCount++;
    },
    speak: (utterance: FakeUtterance) => {
      spoken.push(utterance);
      utterance.onstart?.();
    },
    onvoiceschanged: null,
    speaking: false,
    pending: false,
    paused: false,
  },
  setTimeout: (callback: () => void, ms: number) => {
    // The only required timer in the bilingual narration path is the short
    // gap between languages. The long safety net never fires in these tests.
    if (ms === 320) queueMicrotask(callback);
    return 0;
  },
  clearTimeout: () => {},
};

(globalThis as { window?: unknown }).window = fakeWindow;
(globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance =
  FakeSpeechSynthesisUtterance;

after(() => {
  (globalThis as { window?: unknown }).window = originalWindow;
  (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance =
    originalUtterance;
});

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

function setupAudio(nextVoices: { lang: string; name: string }[]) {
  spoken.length = 0;
  cancelCount = 0;
  voices = nextVoices;
  const engine = audio as unknown as {
    voices: unknown[];
    voicesLoadedAt: number;
    settings: { voice: boolean };
  };
  engine.voices = [];
  engine.voicesLoadedAt = 0;
  engine.settings.voice = true;
  audio.cancelSpeech();
  spoken.length = 0;
  cancelCount = 0;
}

const mlVoice = { localService:true, lang: 'ml-IN', name: 'Synthetic Malayalam' };
const hiVoice = { lang: 'hi-IN', name: 'Synthetic Hindi' };
const enVoice = { lang: 'en-IN', name: 'Synthetic English' };

test('Malayalam-only narration completes only after onend and never reads English text', async () => {
  setupAudio([mlVoice, enVoice]);
  const resultPromise = audio.narrateWithResult(
    { ml: 'ചിത്രം തൊടുക', en: 'ENGLISH_SENTINEL', roman: 'chithram thoduka' },
    'ml',
  );
  await tick();
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'ചിത്രം തൊടുക');
  assert.equal(spoken[0].lang, 'ml-IN');
  assert.equal(spoken[0].voice?.lang, 'ml-IN');
  assert.ok(!spoken.some((utterance) => /ENGLISH_SENTINEL/.test(utterance.text)));
  assert.ok(!spoken.some((utterance) => utterance.lang.startsWith('en')));

  // Still unresolved before onend: a pending promise is not confirmation.
  let settled = false;
  void resultPromise.then(() => {
    settled = true;
  });
  await tick();
  assert.equal(settled, false);

  spoken[0].onend?.();
  const result = await resultPromise;
  assert.deepEqual(result, {
    requested: true,
    completed: true,
    cancelled: false,
    ml: 'voice',
    en: false,
  });
});

test('bilingual narration speaks English only through the English voice and confirms both parts', async () => {
  setupAudio([mlVoice, enVoice]);
  const resultPromise = audio.narrateWithResult(
    { ml: 'ചിത്രം തൊടുക', en: 'Touch the picture', roman: 'chithram thoduka' },
    'both',
  );
  await tick();
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].lang, 'ml-IN');
  spoken[0].onend?.();
  await tick();
  assert.equal(spoken.length, 2);
  assert.equal(spoken[1].text, 'Touch the picture');
  assert.equal(spoken[1].lang, 'en-IN');
  assert.ok(!spoken[1].lang.startsWith('ml'));
  spoken[1].onend?.();
  const result = await resultPromise;
  assert.deepEqual(result, {
    requested: true,
    completed: true,
    cancelled: false,
    ml: 'voice',
    en: true,
  });
});

test('cancelling narration reports cancelled and never completed, even if the voice fires onend late', async () => {
  setupAudio([mlVoice]);
  const resultPromise = audio.narrateWithResult(
    { ml: 'ചിത്രം തൊടുക', en: 'Touch', roman: 'chithram thoduka' },
    'ml',
  );
  await tick();
  assert.equal(spoken.length, 1);
  audio.cancelSpeech();
  // Some speech engines still deliver a late onend after cancel.
  spoken[0].onend?.();
  const result = await resultPromise;
  assert.equal(result.completed, false);
  assert.equal(result.cancelled, true);
  assert.equal(result.ml, false);
  assert.equal(result.en, false);
  assert.ok(cancelCount >= 1);
});

test('missing local Malayalam voice with no worker never substitutes another language or network voice', async () => {
  setupAudio([{ lang: 'fr-FR', name: 'Synthetic French' }]);
  assert.equal(await audio.canSpeakMalayalam('ചിത്രം തൊടുക', 'chithram'), false);
  const result = await audio.narrateWithResult(
    { ml: 'ചിത്രം തൊടുക', en: 'Touch the picture', roman: 'chithram' },
    'ml',
  );
  assert.equal(result.completed, false);
  assert.equal(result.cancelled, false);
  assert.equal(result.ml, false);
  assert.equal(result.en, false);
  assert.equal(spoken.length, 0);

  // These mock environments also lack the offline worker.
  const online = {...mlVoice,localService:false};
  setupAudio([hiVoice, enVoice, online]);
  assert.equal(await audio.canSpeakMalayalam('ചിത്രം തൊടുക', 'chithram'), false);
  const noVoice = await audio.narrateWithResult(
    { ml: 'ചിത്രം തൊടുക', en: 'Touch the picture', roman: 'chithram' },
    'ml',
  );
  assert.equal(spoken.length, 0);
  assert.equal(noVoice.completed, false);
  assert.equal(noVoice.ml, false);

  // A Malayalam voice is available locally without any roman line.
  setupAudio([mlVoice]);
  assert.equal(await audio.canSpeakMalayalam('ചിത്രം തൊടുക'), true);
  assert.equal(await audio.canSpeakMalayalam('   '), false);
});

test('voice disabled returns a non-requested, unconfirmed result and narrate stays backwards compatible', async () => {
  setupAudio([mlVoice]);
  (audio as unknown as { settings: { voice: boolean } }).settings.voice = false;
  const off = await audio.narrateWithResult(
    { ml: 'ചിത്രം തൊടുക', en: 'Touch' },
    'ml',
  );
  assert.deepEqual(off, {
    requested: false,
    completed: false,
    cancelled: false,
    ml: false,
    en: false,
  });
  assert.equal(spoken.length, 0);

  setupAudio([mlVoice]);
  const legacy = audio.narrate({ ml: 'ചിത്രം തൊടുക', en: 'Touch' }, 'ml');
  await tick();
  assert.equal(spoken.length, 1);
  spoken[0].onend?.();
  await legacy;
});
