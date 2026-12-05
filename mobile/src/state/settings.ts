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
  /** Fan-level switch for tension alerts (the bell on Home). */
  alerts: boolean;
  setLanguage: (language: Language) => void;
  cycleLanguage: () => void;
  setTone: (tone: Tone) => void;
  setHaptics: (on: boolean) => void;
  toggleAlerts: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      language: 'english',
      tone: 'calm',
      haptics: false,
      alerts: false,
      setLanguage: (language) => set({ language }),
      cycleLanguage: () => {
        const index = LANGUAGES.findIndex((l) => l.value === get().language);
        set({ language: LANGUAGES[(index + 1) % LANGUAGES.length].value });
      },
      setTone: (tone) => set({ tone }),
      setHaptics: (haptics) => set({ haptics }),
      toggleAlerts: () => set({ alerts: !get().alerts }),
    }),
    {
      name: 'matchpulse-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ language, tone, haptics, alerts }) => ({ language, tone, haptics, alerts }),
    },
  ),
);
