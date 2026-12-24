import { tuning, level } from './voiceTuning';
import storyLines from './storyLines.json';
import lessonLines from './lessonLines.json';
import { phraseKey, splitPhrases } from './phraseKey';
let speaker = 'meera',
  pace = 1,
  pitch = 1;
type StoryClip = { id: string; original: string; rest: string };
const STORY_CLIPS: StoryClip[] = Object.entries(
  storyLines as Record<string, { original: string; spoken: string }>,
)
  .map(([id, line]) => ({ id, original: line.original.trim(), rest: '' }))
  .filter((line) => !!line.original)
  .sort((a, b) => b.original.length - a.original.length);
function matchStoryClip(text: string): StoryClip | undefined {
  const value = text.trim();
  for (const entry of STORY_CLIPS) {
    if (value === entry.original) return { ...entry, rest: '' };
    if (
      value.startsWith(entry.original) &&
      /[\s.,!?;:]/.test(value.charAt(entry.original.length))
    ) {
      const rest = value
        .slice(entry.original.length)
        .replace(/^[\s.,!?;:]+/, '');
      return { ...entry, rest };
    }
  }
  return undefined;
}
const LESSON_BY_KEY = new Map<string, string>(
  Object.entries(
    lessonLines as Record<string, { original: string; spoken: string }>,
  ).map(([id, line]) => [phraseKey(line.original), id]),
);
function matchLessonClips(text: string): string[] | undefined {
  const parts = splitPhrases(text);
  if (!parts.length) return undefined;
  const ids: string[] = [];
  for (const part of parts) {
    const id = LESSON_BY_KEY.get(phraseKey(part));
    if (!id) return undefined;
    ids.push(id);
  }
  return ids.length ? ids : undefined;
}
function playLessonClips(
  ids: string[],
  speed: number,
  notify: (s: string) => void,
  end: (ok: boolean) => void,
  fallbackText: string,
) {
  stopMalayalam();
  const id = generation;
  const params = tuning(speaker, pace, pitch, speed);
  const base = (import.meta as any).env?.BASE_URL || './';
  const playbackRate = Math.max(0.7, Math.min(1.25, params.rate / 0.9));
  settle = end;
  let index = 0,
    finished = false,
    loadTimeout = 0,
    current: HTMLAudioElement | undefined;
  const cleanup = () => {
    window.clearTimeout(loadTimeout);
    if (current) {
      if (clip === current) clip = undefined;
      current.onplaying = null;
      current.onended = null;
      current.onerror = null;
      try {
        current.pause();
      } catch {}
      current = undefined;
    }
  };
  const fail = () => {
    if (id !== generation || finished) return;
    finished = true;
    cleanup();
    settle = undefined;
    speakMalayalam(fallbackText, speed, notify, end, true, true);
  };
  const playNext = () => {
    if (id !== generation || finished) return;
    if (index >= ids.length) {
      finished = true;
      cleanup();
      settle = undefined;
      generation++;
      notify('');
      end(true);
      return;
    }
    let el: HTMLAudioElement;
    try {
      el = new Audio(`${base}audio/${speaker}/${ids[index]}.mp3`);
    } catch {
      fail();
      return;
    }
    current = el;
    clip = el;
    let started = false;
    window.clearTimeout(loadTimeout);
    loadTimeout = window.setTimeout(() => {
      if (!started) fail();
    }, 8000);
    el.preload = 'auto';
    el.playbackRate = playbackRate;
    el.onplaying = () => {
      if (id !== generation) return;
      started = true;
      window.clearTimeout(loadTimeout);
      notify('മലയാളം · കേൾക്കുന്നു');
    };
    el.onended = () => {
      if (id !== generation || finished) return;
      el.onplaying = null;
      el.onended = null;
      el.onerror = null;
      if (clip === el) clip = undefined;
      if (current === el) current = undefined;
      index++;
      playNext();
    };
    el.onerror = () => fail();
    void el.play().catch(() => fail());
  };
  playNext();
  return true;
}
function playStoryClip(
  match: StoryClip,
  speed: number,
  notify: (s: string) => void,
  end: (ok: boolean) => void,
) {
  stopMalayalam();
  const id = generation;
  const params = tuning(speaker, pace, pitch, speed);
  const base = (import.meta as any).env?.BASE_URL || './';
  const fullText = match.original + (match.rest ? ' ' + match.rest : '');
  let el: HTMLAudioElement;
  try {
    el = new Audio(`${base}audio/${speaker}/${match.id}.mp3`);
  } catch {
    return speakMalayalam(fullText, speed, notify, end, true, true);
  }
  settle = end;
  clip = el;
  let started = false;
  let finished = false;
  let loadTimeout = 0;
  const cleanup = () => {
    window.clearTimeout(loadTimeout);
    if (clip === el) clip = undefined;
    el.onplaying = null;
    el.onended = null;
    el.onerror = null;
  };
  const finish = (ok: boolean) => {
    if (id !== generation || finished) return;
    finished = true;
    cleanup();
    settle = undefined;
    if (ok) {
      generation++;
      if (match.rest) speakPlayable(match.rest, speed, notify, end);
      else {
        notify('');
        end(true);
      }
      return;
    }
    speakMalayalam(fullText, speed, notify, end, true, true);
  };
  el.preload = 'auto';
  el.playbackRate = Math.max(0.7, Math.min(1.25, params.rate / 0.9));
  loadTimeout = window.setTimeout(() => {
    if (!started) finish(false);
  }, 8000);
  el.onplaying = () => {
    if (id !== generation) return;
    started = true;
    window.clearTimeout(loadTimeout);
    notify('മലയാളം · കേൾക്കുന്നു');
  };
  el.onended = () => finish(true);
  el.onerror = () => finish(false);
  void el.play().catch(() => finish(false));
  return true;
}
export function configureMalayalam(
  name: string,
  rate: number,
  adjustment: number,
) {
  speaker = name;
  pace = rate;
  pitch = adjustment;
}
let settle: ((ok: boolean) => void) | undefined;
let busy = false,
  idle: number | undefined;
const wavCache = new Map<string, Blob>();
const cache = new Map<string, AudioBuffer>();
function release() {
  worker?.terminate();
  worker = undefined;
  busy = false;
  window.clearTimeout(idle);
}
export function speakingMalayalam() {
  return !!settle || !!clip;
}
// One local speech channel shared by handbook, play and practice. Never send text to an online voice.
let clip: HTMLAudioElement | undefined,
  clipUrl = '';
let generation = 0,
  worker: Worker | undefined,
  source: AudioBufferSourceNode | undefined,
  context: AudioContext | undefined;
let timeout: number | undefined;
// Discard scheduled auto-reading if the learner has already pressed replay or stop.
export function scheduleCue(start: () => void, ms = 320) {
  const id = generation;
  return window.setTimeout(() => {
    if (id === generation && !document.hidden) start();
  }, ms);
}
export function stopMalayalam() {
  generation++;
  if (clip) {
    clip.onended = null;
    clip.onerror = null;
    clip.pause();
    clip = undefined;
  }
  if (clipUrl) {
    URL.revokeObjectURL(clipUrl);
    clipUrl = '';
  }
  window.clearTimeout(timeout);
  if (busy) release();
  const pending = settle;
  settle = undefined;
  pending?.(false);
  if (source) {
    source.onended = null;
    source.stop();
    source.disconnect();
    source = undefined;
  }
  try {
    window.speechSynthesis?.cancel();
  } catch {}
}
export function prepareSpeech() {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
  } catch {}
}
export function speakMalayalam(
  input: string,
  speed = 0.9,
  notify: (s: string) => void = () => {},
  end: (ok: boolean) => void = () => {},
  bundledReader = false,
  media = false,
) {
  stopMalayalam();
  const id = generation;
  const text = input
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) {
    end(false);
    return false;
  }
  const params = tuning(speaker, pace, pitch, speed);
  const key = JSON.stringify([params, text]);
  settle = end;
  const synth = window.speechSynthesis;
  let switched = false,
    started = false;
  const done = () => {
    if (id !== generation) return;
    window.clearTimeout(timeout);
    generation++;
    settle = undefined;
    notify('');
    end(true);
  };

  const retryVoice = () => {
    if (id !== generation) return;
    settle = undefined;
    speakMalayalam(text, speed, notify, end);
  };
  const fail = () => {
    if (id !== generation) return;
    if (media) return retryVoice();
    stopMalayalam();
    notify('ശബ്ദം ലഭ്യമല്ല. വീണ്ടും കേൾക്കാൻ തൊടൂ.');
  };
  function fallback() {
    if (id !== generation || switched) return;
    switched = true;
    window.clearTimeout(timeout);
    try {
      synth?.cancel();
    } catch {}
    try {
      prepareSpeech();
      const ctx = context;
      if (!ctx && !media) return fail();
      const play = async (audio: AudioBuffer) => {
        if (!ctx) return fail();
        if (ctx.state === 'suspended') await ctx.resume();
        if (id !== generation) return;
        if (ctx.state !== 'running') return fail();
        window.clearTimeout(timeout);
        const node = ctx.createBufferSource();
        node.buffer = audio;
        node.connect(ctx.destination);
        node.onended = () => {
          if (source === node) source = undefined;
          node.disconnect();
          done();
        };
        source = node;
        node.start();
        notify('മലയാളം · ഓഫ്‌ലൈൻ');
      };
      timeout = window.setTimeout(fail, 14000);
      function playMedia(url: string) {
        const el = new Audio(url);
        clip = el;
        el.preload = 'auto';
        if (url.startsWith('blob:')) clipUrl = url;
        else el.playbackRate = Math.max(0.7, Math.min(1.25, params.rate / 0.9));
        el.onerror = fail;
        el.onplaying = () => {
          if (id !== generation) return;
          window.clearTimeout(timeout);
          notify('മലയാളം · കേൾക്കുന്നു');
        };
        el.onended = () => {
          if (id !== generation) return;
          if (clipUrl) URL.revokeObjectURL(clipUrl);
          clipUrl = '';
          clip = undefined;
          done();
        };
        void el.play().catch(fail);
      }
      if (media) {
        const hit = wavCache.get(key);
        if (hit) return playMedia(URL.createObjectURL(hit));
      }
      const hit = media ? undefined : cache.get(key);
      if (hit) {
        void play(hit).catch(fail);
        return;
      }
      window.clearTimeout(idle);
      const task = (worker ??= new Worker(
        new URL('./ml/reader.js', document.baseURI).href,
        { type: 'module' },
      ));
      busy = true;
      notify('മലയാളം ശബ്ദം തയ്യാറാക്കുന്നു…');
      task.onerror = () => {
        if (task === worker) {
          release();
          fail();
        }
      };
      task.onmessage = async (e) => {
        if (id !== generation || worker !== task) return;
        if (!e.data.bytes) return fail();
        busy = false;
        task.onmessage = null;
        idle = window.setTimeout(release, 60000);
        try {
          if (media) {
            const wav = new Blob([e.data.bytes], { type: 'audio/wav' });
            if (wav.size < 1024) return fail();
            if (wav.size <= 1500000) {
              if (wavCache.size >= 24)
                wavCache.delete(wavCache.keys().next().value as string);
              wavCache.set(key, wav);
            }
            playMedia(URL.createObjectURL(wav));
            return;
          }
          if (!ctx) return fail();
          const audio = await ctx.decodeAudioData(e.data.bytes.buffer);
          if (id !== generation) return;
          level(audio.getChannelData(0), params.rms);
          if (audio.duration <= 20) {
            if (cache.size >= 24)
              cache.delete(cache.keys().next().value as string);
            cache.set(key, audio);
          }
          await play(audio);
        } catch {
          fail();
        }
      };
      task.postMessage({ text, ...params });
    } catch {
      fail();
    }
  }
  try {
    const local = synth
      ?.getVoices()
      .find((v) => v.localService && /^ml(-|_|$)/i.test(v.lang));
    if (bundledReader || !local) {
      fallback();
      return true;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = local;
    u.lang = 'ml-IN';
    u.rate = params.rate;
    u.pitch = params.pitch;
    u.onstart = () => {
      started = true;
      if (id === generation && !switched) {
        window.clearTimeout(timeout);
        timeout = window.setTimeout(
          fallback,
          Math.max(14000, text.length * 350),
        );
      }
    };
    u.onend = () => {
      if (!switched) {
        if (started) done();
        else fallback();
      }
    };
    u.onerror = fallback;
    timeout = window.setTimeout(() => {
      if (!started) fallback();
    }, 2000);
    synth.speak(u);
  } catch {
    fallback();
  }
  return true;
}
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMalayalam();
  });

// A teacher can attach their own recording for an exact lesson cue. Never record the room.
export function playLine(
  file: File,
  line: string,
  speed: number,
  notice: (s: string) => void,
  after?: () => void,
) {
  stopMalayalam();
  const id = generation;
  clipUrl = URL.createObjectURL(file);
  const audio = new Audio(clipUrl);
  clip = audio;
  const fallback = () => {
    if (id === generation)
      speakPlayable(line, speed, notice, (ok) => {
        if (ok) after?.();
      });
  };
  audio.playbackRate = Math.min(1.4, Math.max(0.7, (speed * pace) / 0.9));
  audio.onended = () => {
    if (id === generation) {
      stopMalayalam();
      notice('');
      after?.();
    }
  };
  audio.onerror = fallback;
  notice('അധ്യാപക ശബ്ദം');
  void audio.play().catch(fallback);
  return true;
}

// Play the reader's WAV through the same HTML audio path as assessment recordings.
// A broken or blocked media path retries once using local speech / Web Audio.
export function speakPlayable(
  text: string,
  speed = 0.9,
  notify: (message: string) => void = () => {},
  end: (ok: boolean) => void = () => {},
) {
  const story = matchStoryClip(text);
  if (story) return playStoryClip(story, speed, notify, end);
  const lesson = matchLessonClips(text);
  if (lesson) return playLessonClips(lesson, speed, notify, end, text);
  return speakMalayalam(text, speed, notify, end, true, true);
}
