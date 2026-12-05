import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Language, Tone } from '../api/types';

export const LANGUAGES: { value: Language; label: string; short: string }[] = [
  { value: 'english', label: 'English', short: 'EN' },
  { value: 'hinglish', label: 'Hinglish', short: 'HING' },
  { value: 'hindi', label: 'हिन्दी', short: 'हि' },
];

export const TONES: { value: Tone; label: string }[] = [
  { value: 'hype', label: 'Hype' },
  { value: 'calm', label: 'Calm' },
  { value: 'beginner', label: 'New to cricket' },
];

interface SettingsState {
  language: Language;
  tone: Tone;
  /** Off by default, as the spec asks: no buzzing until the fan opts in. */
  haptics: boolean;
  /** Master switch for tension notifications (the bell on Home). */
  alerts: boolean;
  /** Matches the fan asked to hear about when tension crosses 70 ("Alert me if it gets tense"). */
  watched: string[];
  setLanguage: (language: Language) => void;
  cycleLanguage: () => void;
  setTone: (tone: Tone) => void;
  setHaptics: (on: boolean) => void;
  setAlerts: (on: boolean) => void;
  clearWatched: () => void;
  /** Watching a match also turns the master switch on. */
  setWatched: (matchId: string, on: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      language: 'english',
      tone: 'calm',
      haptics: false,
      alerts: false,
      watched: [],
      setLanguage: (language) => set({ language }),
      cycleLanguage: () => {
        const index = LANGUAGES.findIndex((l) => l.value === get().language);
        set({ language: LANGUAGES[(index + 1) % LANGUAGES.length].value });
      },
      setTone: (tone) => set({ tone }),
      setHaptics: (haptics) => set({ haptics }),
      setAlerts: (alerts) => set({ alerts }),
      clearWatched: () => set({ watched: [] }),
      setWatched: (matchId, on) => {
        const others = get().watched.filter((id) => id !== matchId);
        // keep the list short: the 20 most recent matches are plenty
        set(on ? { watched: [matchId, ...others].slice(0, 20), alerts: true } : { watched: others });
      },
    }),
    {
      name: 'matchpulse-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ language, tone, haptics, alerts, watched }) => ({
        language,
        tone,
        haptics,
        alerts,
        watched,
      }),
    },
  ),
);
