import { getLocales } from 'expo-localization';

import type { Tag } from '@/api/types';
import { useSettings, type Language } from '@/stores/settings';

import { el } from './el';
import { en, type Dictionary } from './en';

const dictionaries: Record<Language, Dictionary> = { el, en };

export function deviceLanguage(): Language {
  return getLocales()[0]?.languageCode === 'el' ? 'el' : 'en';
}

export function currentLanguage(): Language {
  return useSettings.getState().language ?? deviceLanguage();
}

/** Replaces {placeholders} in a translated string. */
export function fmt(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in params ? String(params[key]) : match));
}

export function useT() {
  const language = useSettings((s) => s.language) ?? deviceLanguage();
  return { t: dictionaries[language], lang: language, locale: language === 'el' ? 'el-GR' : 'en-GB' };
}

export function translate(): Dictionary {
  return dictionaries[currentLanguage()];
}

export const tagName = (tag: Pick<Tag, 'nameEn' | 'nameEl'>, lang: Language) => (lang === 'el' ? tag.nameEl : tag.nameEn);
