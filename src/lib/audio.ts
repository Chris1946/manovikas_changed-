import {configureMalayalam,speakMalayalam as autoVoice,stopMalayalam,speakingMalayalam} from './malayalam';
import type {ClipObserver} from '../learning-engine/audio-analysis/AudioPlaybackTracker';
/**
 * Manovikas audio engine
 * ----------------------
 * Offline-first audio for the student assessment:
 *   • gentle background music (generated with the Web Audio API – no files needed)
 *   • friendly sound effects (clicks, sparkles, levels up, cheers)
 *   • Malayalam + native Indian narration (recorded clips when available,
 *     otherwise local Malayalam speech or the bundled reader)
 *
 * Nothing here talks to the network. Built-in Malayalam lines can use the
 * bundled offline Meera/Arjun clips; optional teacher recordings in
 * `public/audio/rounds/` keep priority and are used automatically.
 */

import voiceLines from './voiceLines.json';

export type NarrationLine = { ml: string; en: string; roman?: string };
export type NarrationMode = 'ml' | 'en' | 'both';

type VoiceLine = { original: string; spoken: string };
const VOICE_LINES = voiceLines as Record<string, VoiceLine>;
const VOICE_LINE_BY_ORIGINAL = new Map<string, string>(
  Object.entries(VOICE_LINES).map(([id, line]) => [line.original.trim(), id]),
);

export type MalayalamPlaybackOutcome = 'clip' | 'voice' | 'roman' | false;

/**
 * Detailed, backwards-compatible playback result. `completed` is true only
 * when the requested narration ran to its end without cancellation and every
 * requested part that had content was confirmed (clip ended or speech onend).
 * A resolved Promise<void> alone is never treated as confirmation.
 */
export type NarrationPlaybackResult = {
  readonly requested: boolean;
  readonly completed: boolean;
  readonly cancelled: boolean;
  readonly ml: MalayalamPlaybackOutcome;
  readonly en: boolean;
};

const EMPTY_NARRATION_RESULT: NarrationPlaybackResult = {
  requested: false,
  completed: false,
  cancelled: false,
  ml: false,
  en: false,
};

type EngineSettings = {
  music: boolean;
  effects: boolean;
  voice: boolean;
  volume: number;
};

const MUSIC_STEP = 0.34; // seconds per step (about 88 bpm)
const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 659.25, 783.99, 880.0, 1046.5, 880.0, 783.99, 659.25];
const ROOTS = [130.81, 110.0, 87.31, 98.0]; // C3, A2, F2, G2
const PAD = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];

class AudioEngine {
  private speaker: 'meera' | 'arjun' = 'meera';
  private pace = 1;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private unlocked = false;
  private musicAllowed = false;
  private musicDucked = false;
  private voices: SpeechSynthesisVoice[] = [];
  private voicesLoadedAt = 0;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private settings: EngineSettings = { music: true, effects: true, voice: true, volume: 0.9 };

  setMalayalam(speaker = 'meera', rate = 1, pitch=1) {
    this.speaker = speaker === 'arjun' ? 'arjun' : 'meera';
    this.pace = Number.isFinite(rate) ? Math.min(1.1, Math.max(0.85, rate)) : 1;
    configureMalayalam(this.speaker,this.pace,pitch);
  }

  private voiceClipId(text: string) {
    return VOICE_LINE_BY_ORIGINAL.get(String(text || '').trim());
  }

  /** True when the bundled offline Meera/Arjun packs cover this line. */
  hasMalayalamClip(text: string) {
    return !!this.voiceClipId(text);
  }

  configure(patch: Partial<EngineSettings>) {
    this.settings = { ...this.settings, ...patch };
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.settings.music ? this.settings.volume : this.settings.volume, this.ctx.currentTime, 0.05);
    }
    // Music only ever starts from a student session (the runner calls startMusic).
    // This keeps the teacher area quiet when preferences are changed.
    if (!this.settings.music) this.stopMusic();
    if (!this.settings.voice) this.cancelSpeech();
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(this.settings.music ? 0.32 : 0, this.ctx.currentTime, 0.2);
  }

  isUnlocked() {
    return this.unlocked;
  }

  /**
   * Music is only allowed during a student session. The teacher area calls
   * `allowMusic(false)` so a stray click never starts background music there.
   */
  allowMusic(on: boolean) {
    this.musicAllowed = on;
    if (!on) this.stopMusic();
    else if (this.unlocked && this.settings.music) this.startMusic();
  }

  async unlock(): Promise<boolean> {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended') await ctx.resume();
      this.unlocked = ctx.state === 'running';
      if (this.unlocked && this.settings.music && this.musicAllowed) this.startMusic();
      return this.unlocked;
    } catch {
      return false;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.settings.volume;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.32;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.85;
      this.sfxBus.connect(this.master);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  // ---------------------------------------------------------------- music
  startMusic() {
    if (!this.settings.music || !this.musicAllowed) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running' || this.musicTimer !== null) return;
    this.nextNoteTime = ctx.currentTime + 0.12;
    this.step = 0;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 30);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  duckMusic(ducked: boolean) {
    this.musicDucked = ducked;
    if (this.musicBus && this.ctx) {
      const target = ducked || !this.settings.music ? 0.035 : 0.32;
      this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  private scheduleMusic() {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    while (this.nextNoteTime < ctx.currentTime + 0.3) {
      this.musicStep(this.step, this.nextNoteTime);
      this.nextNoteTime += MUSIC_STEP;
      this.step = (this.step + 1) % 16;
    }
  }

  private musicStep(step: number, time: number) {
    if (!this.ctx || !this.musicBus) return;
    const bus = this.musicBus;
    const bar = Math.floor(step / 4) % 4;
    const melody = MELODY[step] || 523.25;
    this.tone(melody, time, 0.32, 'triangle', 0.09, bus, melody * 0.999);
    if (step % 2 === 0) {
      this.tone(melody * 2, time + 0.045, 0.22, 'sine', 0.035, bus);
    }
    if (step % 4 === 0) {
      const chord = PAD[bar] || PAD[0];
      this.tone(ROOTS[bar], time, 1.25, 'sine', 0.075, bus);
      chord.forEach((f, i) => this.tone(f, time + i * 0.015, 1.2, 'sine', 0.02, bus));
    }
    if (step % 2 === 1) {
      this.noise(time, 0.05, 'highpass', 5200, 0.012, bus);
    }
  }

  // ------------------------------------------------------------ effects
  sfx(name: 'click' | 'pop' | 'correct' | 'wrong' | 'sparkle' | 'levelup' | 'cheer' | 'complete' | 'whoosh' | 'star' | 'paint') {
    if (!this.settings.effects) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    const bus = this.sfxBus;
    try {
      switch (name) {
        case 'click':
          this.tone(660, t, 0.09, 'sine', 0.16, bus);
          this.tone(990, t + 0.02, 0.07, 'sine', 0.08, bus);
          break;
        case 'pop':
          this.tone(420, t, 0.08, 'sine', 0.16, bus, 820);
          break;
        case 'correct':
        case 'star':
          [783.99, 987.77, 1174.66].forEach((f, i) => this.tone(f, t + i * 0.085, 0.28, 'triangle', 0.15, bus));
          break;
        case 'wrong':
          this.tone(392, t, 0.16, 'sine', 0.13, bus, 294);
          this.tone(294, t + 0.14, 0.22, 'sine', 0.11, bus, 220);
          break;
        case 'sparkle':
          [1318.5, 1567.98, 1760, 2093].forEach((f, i) => this.tone(f, t + i * 0.05, 0.18, 'sine', 0.1, bus));
          break;
        case 'levelup':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, t + i * 0.1, 0.35, 'triangle', 0.16, bus));
          this.noise(t + 0.35, 0.4, 'highpass', 3600, 0.05, bus);
          break;
        case 'cheer':
          this.noise(t, 0.5, 'bandpass', 1800, 0.08, bus);
          [1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => this.tone(f, t + 0.05 + i * 0.07, 0.5, 'triangle', 0.11, bus));
          this.noise(t + 0.25, 0.45, 'bandpass', 2400, 0.05, bus);
          break;
        case 'complete':
          [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => this.tone(f, t + i * 0.12, 0.6, 'triangle', 0.15, bus));
          this.noise(t + 0.2, 0.9, 'bandpass', 2200, 0.06, bus);
          break;
        case 'whoosh':
          this.noise(t, 0.38, 'bandpass', 900, 0.09, bus, 3400);
          break;
        case 'paint':
          this.tone(523.25, t, 0.20, 'sine', 0.13, bus, 1046.5);
          break;
      }
    } catch {
      /* audio is optional – never break an activity */
    }
  }

  private tone(freq: number, start: number, duration: number, type: OscillatorType, gain: number, bus: AudioNode, endFreq?: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(bus);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  private noise(start: number, duration: number, filterType: BiquadFilterType, filterFreq: number, gain: number, bus: AudioNode, endFreq?: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, start);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(env);
    env.connect(bus);
    src.start(start);
    src.stop(start + duration + 0.05);
  }

  // ------------------------------------------------------------- speech
  private async loadVoices(): Promise<SpeechSynthesisVoice[]> {
    if (typeof window === 'undefined' || !window.speechSynthesis) return [];
    const now = Date.now();
    if (this.voices.length > 0 && now - this.voicesLoadedAt < 15000) return this.voices;
    const synth = window.speechSynthesis;
    const available = synth.getVoices();
    if (available.length > 0) {
      this.voices = available;
      this.voicesLoadedAt = now;
      return available;
    }
    const loaded = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        synth.onvoiceschanged = null;
        resolve(synth.getVoices());
      };
      synth.onvoiceschanged = finish;
      window.setTimeout(finish, 1200);
    });
    this.voices = loaded;
    this.voicesLoadedAt = now;
    return loaded;
  }

  private pickVoice(langs: string[]): SpeechSynthesisVoice | undefined {
    for (const lang of langs) {
      const l = lang.toLowerCase();
      const exact = this.voices.find((v) => v.lang.toLowerCase() === l);
      if (exact) return exact;
      const prefix = this.voices.find((v) => v.lang.toLowerCase().startsWith(l.split('-')[0] + '-'));
      if (prefix) return prefix;
    }
    return undefined;
  }

  hasMalayalamVoice() {
    return this.voices.some(v=>v.localService && /^ml(-|_|$)/i.test(v.lang));
  }

  private async say(text: string, voice: SpeechSynthesisVoice | undefined, lang: string, rate = 0.9, pitch = 1.05): Promise<boolean> {
    if (!this.settings.voice || typeof window === 'undefined' || !window.speechSynthesis) return false;
    const clean = String(text || '').trim();
    if (!clean) return false;
    const synth = window.speechSynthesis;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.currentUtterance = null;
        this.duckMusic(false);
        resolve(ok);
      };
      try {
        synth.cancel();
        this.duckMusic(true);
        const utter = new SpeechSynthesisUtterance(clean.slice(0, 600));
        utter.lang = voice?.lang || lang;
        if (voice) utter.voice = voice;
        utter.rate = rate;
        utter.pitch = pitch;
        utter.volume = 1;
        utter.onend = () => finish(true);
        utter.onerror = () => finish(false);
        this.currentUtterance = utter;
        synth.speak(utter);
        // Safety net only: onend normally fires well before this. A timeout is
        // not confirmation of playback, so it resolves false.
        window.setTimeout(() => finish(false), Math.min(30000, 7000 + clean.length * 160));
      } catch {
        finish(false);
      }
    });
  }

  async speakMalayalam(text: string, roman?: string): Promise<'ml' | 'roman' | false> {
    if(!this.settings.voice || typeof window==='undefined')return false;
    return new Promise(resolve=>autoVoice(text,.9,undefined,ok=>resolve(ok?'ml':false)));
  }

  async speakEnglish(text: string): Promise<boolean> {
    const epoch = this.narrationEpoch;
    await this.loadVoices();
    if (epoch !== this.narrationEpoch) return false;
    const voice = this.pickVoice(['en-in', 'en-gb', 'en-us', 'en']);
    const ok = await this.say(text, voice, 'en-IN', 0.92, 1.04);
    if (epoch !== this.narrationEpoch) return false;
    return ok;
  }

  async canSpeakMalayalam(text:string, _roman?:string):Promise<boolean>{
    if(!text?.trim())return false;
    await this.loadVoices();
    return this.hasMalayalamVoice()||(typeof Worker!=='undefined' && typeof AudioContext!=='undefined');
  }

  private narrationEpoch = 0;
  private stopClip?: () => void;
  private activePlayback = false;
  cancelSpeech() {
    this.narrationEpoch++;
    if(typeof window!=="undefined")stopMalayalam();
    this.activePlayback = false;
    this.stopClip?.();
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    this.currentUtterance = null;
    this.duckMusic(false);
  }

  isSpeaking() {
    return !!this.currentUtterance || speakingMalayalam();
  }

  /** True while a narration (clip or speech, including gaps) is active. */
  isNarrating() {
    return this.activePlayback || this.isSpeaking() || !!this.stopClip;
  }

  /** Best-effort playback of an optional recorded clip. Resolves true if it played. */
  async playClip(url: string, volume = 0.95, pace = 1, observe?:ClipObserver, assetId?:string): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    this.stopClip?.();
    const playbackRate = Number.isFinite(pace)
      ? Math.min(1.1, Math.max(0.85, pace))
      : 1;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let event:ReturnType<ClipObserver>|undefined;
      try{if(assetId)event=observe?.(assetId,volume,playbackRate)}catch{/* optional */}
      let clip: HTMLAudioElement | undefined;
      let safety = 0;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safety);
        this.stopClip = undefined;
        try{event?.end(ok)}catch{/* optional */}
        if (!ok) {
          try {
            clip?.pause();
          } catch {
            /* ignore */
          }
        }
        resolve(ok);
      };
      this.stopClip = () => finish(false);
      try {
        clip = new Audio(url);
        clip.volume = volume;
        clip.playbackRate = playbackRate;
        try {
          (clip as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
        } catch {
          /* optional pitch-preservation support */
        }
        clip.preload = 'auto';
        clip.onplaying = () => event?.start();
        clip.onended = () => finish(true);
        clip.onerror = () => finish(false);
        const playPromise = clip.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.catch(() => finish(false));
        }
        safety = window.setTimeout(() => finish(false), 12000);
      } catch {
        finish(false);
      }
    });
  }

  /**
   * Speak a round in Malayalam and/or English and report confirmed playback.
   * Optional `clipBase` (e.g. `/audio/rounds/builtin-color-identify`) enables
   * teacher-recorded files `<base>_ml.mp3` / `<base>_en.mp3`.
   */
  async narrateWithResult(
    line: NarrationLine,
    mode: NarrationMode = 'both',
    clipBase?: string, observe?:ClipObserver,
  ): Promise<NarrationPlaybackResult> {
    if (!this.settings.voice) return EMPTY_NARRATION_RESULT;
    this.cancelSpeech();
    const epoch = this.narrationEpoch;
    this.activePlayback = true;
    const mlText = line.ml || '';
    const enText = line.en || '';
    let ml: MalayalamPlaybackOutcome = false;
    let en = false;
    let cancelled = false;
    const finish = (): NarrationPlaybackResult => {
      if (epoch === this.narrationEpoch) this.activePlayback = false;
      const expectsMl = mode !== 'en' && (!!mlText || !!clipBase);
      const expectsEn = mode !== 'ml' && (!!enText || !!clipBase);
      const completed =
        !cancelled &&
        (!expectsMl || !!ml) &&
        (!expectsEn || en);
      return { requested: true, completed, cancelled, ml, en };
    };
    try {
      if (mode !== 'en') {
        // Teacher recordings in public/audio/rounds keep priority.
        let clip = clipBase
          ? await this.playClip(`${clipBase}_ml.mp3`, 0.95, this.pace)
          : false;
        if (epoch !== this.narrationEpoch) {
          cancelled = true;
          return finish();
        }
        // Otherwise use the bundled offline Meera/Arjun pack when this line
        // has a recording, then fall back to the existing system speech.
        if (!clip) {
          const voiceId = this.voiceClipId(mlText);
          if (voiceId) {
            const base = (import.meta as any).env?.BASE_URL || './';
            clip = await this.playClip(
              `${base}audio/${this.speaker}/${voiceId}.mp3`,
              0.95,
              this.pace, observe, this.speaker+"/"+voiceId,
            );
            if (epoch !== this.narrationEpoch) {
              cancelled = true;
              return finish();
            }
          }
        }
        if (clip) ml = 'clip';
        else if (mlText) {
          const spoken = await this.speakMalayalam(mlText, line.roman);
          ml = spoken === 'ml' ? 'voice' : spoken;
          if (epoch !== this.narrationEpoch) {
            cancelled = true;
            ml = false;
            return finish();
          }
        }
      }

      if (mode !== 'ml') {
        // If we already spoke Malayalam (even romanised), still give the English
        // instruction once, with a short pause, so both languages are modelled.
        if (ml) await new Promise((r) => window.setTimeout(r, 320));
        if (epoch !== this.narrationEpoch) {
          cancelled = true;
          return finish();
        }
        const clip = clipBase
          ? await this.playClip(`${clipBase}_en.mp3`, 0.95, this.pace)
          : false;
        if (epoch !== this.narrationEpoch) {
          cancelled = true;
          return finish();
        }
        if (clip) en = true;
        else if (enText) {
          en = await this.speakEnglish(enText);
          if (epoch !== this.narrationEpoch) {
            cancelled = true;
            en = false;
            return finish();
          }
        }
      }
      return finish();
    } catch {
      return { requested: true, completed: false, cancelled, ml, en };
    }
  }

  /**
   * Backwards-compatible narration entry point. Existing callers keep their
   * Promise<void> contract; Task 8A uses narrateWithResult for confirmation.
   */
  async narrate(line: NarrationLine, mode: NarrationMode = 'both', clipBase?: string, observe?:ClipObserver): Promise<void> {
    await this.narrateWithResult(line, mode, clipBase,observe);
  }

  destroy() {
    this.stopMusic();
    this.cancelSpeech();
  }
}

export const audio = new AudioEngine();

/** Speak a short praise phrase in Malayalam then English. */
export function praise(line: NarrationLine, mode: NarrationMode = 'both') {
  void audio.narrate(line, mode);
}
