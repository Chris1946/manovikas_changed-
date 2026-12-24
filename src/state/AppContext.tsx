import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Settings } from '../types';
import { audio } from '../lib/audio';

type Teacher = import('../../electron/lib/access').Staff|null;

type AppCtx = {
  teacher: Teacher;
  setTeacher: (t: Teacher) => void;
  settings: Settings;
  refreshSettings: () => Promise<void>;
  updateSetting: (key: string, value: any) => Promise<void>;
  loading: boolean;
};

const Ctx = createContext<AppCtx | null>(null);

export const defaultSettings: Settings = {
  reduceMotion: false,
  language: 'ml',
  teacherName: 'Teacher',
  musicEnabled: false,
  soundEffects: false,
  voiceNarration: true,
  narrationLanguage: 'ml',
  autoAdvance: true,
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [teacher, setTeacher] = useState<Teacher>(null);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        localStorage.removeItem('manovikas_teacher')
        setTeacher(await window.manovikas.auth.session());
        const s = await window.manovikas.settings.get();
        setSettings({ ...defaultSettings, ...s });
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Keep the audio engine in sync with the teacher's preferences.
  useEffect(() => {
    audio.setMalayalam(settings.mlSpeaker, settings.mlRate, settings.mlPitch);
    audio.configure({
      music: !!settings.musicEnabled,
      effects: !!settings.soundEffects,
      voice: !!settings.voiceNarration,
    });
  }, [
    settings.mlSpeaker,
    settings.mlRate,
    settings.mlPitch,
    settings.musicEnabled,
    settings.soundEffects,
    settings.voiceNarration,
  ]);

  // Browsers/Electron require a user gesture before audio can start.
  useEffect(() => {
    const unlock = () => { void audio.unlock(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Stop music/narration when the app window is hidden so lessons stay calm.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) audio.duckMusic(true);
      else if (!document.hidden) audio.duckMusic(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const refreshSettings = async () => {
    const s = await window.manovikas.settings.get();
    setSettings({ ...defaultSettings, ...s });
  };

  const updateSetting = async (key: string, value: any) => {
    const s = await window.manovikas.settings.set(key, value);
    setSettings({ ...defaultSettings, ...s });
  };

  return <Ctx.Provider value={{ teacher, setTeacher, settings, refreshSettings, updateSetting, loading }}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used within AppProvider');
  return v;
}
