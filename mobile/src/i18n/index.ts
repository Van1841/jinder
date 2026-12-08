import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { getLocales } from 'expo-localization';
import { I18nManager, Platform } from 'react-native';
import en from './en';
import es from './es';
import hi from './hi';
import { LANGUAGES, isRtl, type LanguageInfo } from './languages';
import { BUNDLES } from './locales';
import { loadCached } from './remote';
import type { Lang } from '@/core/types';

/** Languages that ship inside the app. Everything else is a JSON bundle in ./locales. */
const BUILT_IN: Record<string, Record<string, unknown>> = { en, es, hi };

/** Language codes we actually have text for. */
export const READY_CODES = new Set<string>([...Object.keys(BUILT_IN), ...Object.keys(BUNDLES)]);

/** Languages downloaded from the server and kept on this phone (filled in as they are loaded or downloaded). */
const downloaded = new Set<string>();
export const markDownloaded = (codes: string[]) => codes.forEach((c) => downloaded.add(c));

/** True when the language can be shown right now without a download. */
export const isReady = (code: string): boolean => READY_CODES.has(code) || downloaded.has(code);

/** What the language picker offers: every language we know. Ones not yet on the phone download when picked. */
export const availableLanguages = (): LanguageInfo[] => LANGUAGES;

const resourcesFor = (code: string): Record<string, unknown> | undefined => BUILT_IN[code] ?? BUNDLES[code]?.();

export function detectLang(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return READY_CODES.has(code) ? code : 'en';
}

function ensureLoaded(code: string) {
  if (i18n.hasResourceBundle(code, 'translation')) return;
  const r = resourcesFor(code);
  if (r) i18n.addResourceBundle(code, 'translation', r, true, true);
}

const initial = detectLang();
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ...(initial !== 'en' ? { [initial]: { translation: resourcesFor(initial) ?? {} } } : {}),
  },
  lng: initial,
  fallbackLng: 'en', // anything a language does not have yet shows in English instead of a blank
  interpolation: { escapeValue: false },
  returnNull: false,
});

export type TrFn = (key: string, opts?: Record<string, unknown>) => string;

/** Non-hook translate, for use inside the store and services. */
export const tr: TrFn = (key, opts) => i18n.t(key, (opts ?? {}) as never) as unknown as string;

/** Hook that re-renders on language change and returns a loosely typed `t`. */
export function useTr(): { t: TrFn; lang: Lang } {
  const { t, i18n: inst } = useTranslation();
  return { t: t as unknown as TrFn, lang: (inst.language as Lang) || 'en' };
}

/**
 * Point the layout at the right reading direction. On a phone, flipping the layout only takes effect after the
 * app restarts, so this returns true when the user needs to restart for it to finish.
 */
export function applyDirection(code: string): boolean {
  const rtl = isRtl(code);
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = code;
    }
    return false;
  }
  I18nManager.allowRTL(rtl);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true;
  }
  return false;
}

/**
 * Switch language. A language that was downloaded earlier is loaded from the phone; one we have nothing for
 * falls back to English (use downloadLanguage first). Returns whether the app must restart to flip direction.
 */
export async function setLanguage(lang: Lang): Promise<{ code: string; needsRestart: boolean }> {
  let code = lang;
  if (READY_CODES.has(code)) {
    ensureLoaded(code);
  } else if (code !== 'en') {
    const saved = i18n.hasResourceBundle(code, 'translation') ? {} : await loadCached(code);
    if (saved) {
      if (Object.keys(saved).length) i18n.addResourceBundle(code, 'translation', saved, true, true);
      downloaded.add(code);
    } else {
      code = 'en';
    }
  }
  await i18n.changeLanguage(code);
  return { code, needsRestart: applyDirection(code) };
}

export default i18n;
