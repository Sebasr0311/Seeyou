import { getLocales } from 'expo-localization';
import { usePreferences } from '@/core/preferences/preferences-store';
import { setClockLocale } from '@/shared/domain/format';
import { interpolate } from './interpolate';

export type Lang = 'es' | 'en';
export type Dictionary = Record<string, string>;
export type Bundle<D extends Dictionary> = { es: D; en: { [K in keyof D]: string } };

export function resolveLanguage(pref: 'system' | Lang): Lang {
  if (pref !== 'system') return pref;
  const code = getLocales()[0]?.languageCode ?? 'es';
  return code === 'en' ? 'en' : 'es';
}

export { interpolate };

/**
 * Feature-scoped translations: each feature declares its own bundle so features
 * stay independent (screaming architecture), while the active language is global.
 */
export function useStrings<D extends Dictionary>(bundle: Bundle<D>) {
  const pref = usePreferences((s) => s.language);
  const lang = resolveLanguage(pref);
  const dict = bundle[lang] as D;
  return (key: keyof D, vars?: Record<string, string | number>) => interpolate(dict[key] as string, vars);
}

export function useLang(): Lang {
  return resolveLanguage(usePreferences((s) => s.language));
}

/** Non-hook access for background code (notifications, task manager). */
export function currentLang(): Lang {
  return resolveLanguage(usePreferences.getState().language);
}

/** BCP-47 tag for date/time formatting; Spanish defaults to Colombia. */
export function localeTag(lang: Lang): string {
  if (lang === 'en') return 'en-US';
  const region = getLocales()[0]?.regionCode;
  return region ? `es-${region}` : 'es-CO';
}

setClockLocale(localeTag(currentLang()));
usePreferences.subscribe((s) => setClockLocale(localeTag(resolveLanguage(s.language))));
