import { create } from 'zustand';
import { kv } from '@/core/storage/kv';

export type ThemePreference = 'system' | 'light' | 'dark';
export type LanguagePreference = 'system' | 'es' | 'en';

interface PreferencesState {
  theme: ThemePreference;
  language: LanguagePreference;
  onboardingDone: boolean;
  setTheme: (t: ThemePreference) => void;
  setLanguage: (l: LanguagePreference) => void;
  setOnboardingDone: (v: boolean) => void;
}

const read = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const v = kv.get(key);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
};

export const usePreferences = create<PreferencesState>((set) => ({
  theme: read('pref.theme', ['system', 'light', 'dark'] as const, 'system'),
  language: read('pref.language', ['system', 'es', 'en'] as const, 'es'),
  onboardingDone: kv.get('pref.onboarding') === '1',
  setTheme: (theme) => {
    kv.set('pref.theme', theme);
    set({ theme });
  },
  setLanguage: (language) => {
    kv.set('pref.language', language);
    set({ language });
  },
  setOnboardingDone: (v) => {
    kv.set('pref.onboarding', v ? '1' : '0');
    set({ onboardingDone: v });
  },
}));
