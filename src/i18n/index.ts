import { en, type MessageKey } from './en';
import { ja } from './ja';
import { ko } from './ko';
import { zhTW } from './zh-TW';

export type Locale = 'en' | 'zh-TW' | 'ja' | 'ko';
/** Locales reserved for future translation work (not shipped yet). */
export const PLANNED_LOCALES = ['zh-CN', 'es'] as const;
export const LOCALES: { id: Locale; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'zh-TW', label: '繁體中文' },
  { id: 'ja', label: '日本語' },
  { id: 'ko', label: '한국어' },
];

const DICTS: Record<Locale, Record<MessageKey, string>> = { en, 'zh-TW': zhTW, ja, ko };

export function detectLocale(
  langs: readonly string[] = typeof navigator !== 'undefined' ? navigator.languages : [],
): Locale {
  for (const l of langs) {
    const low = l.toLowerCase();
    if (low.startsWith('zh')) return 'zh-TW';
    if (low.startsWith('ja')) return 'ja';
    if (low.startsWith('ko')) return 'ko';
    if (low.startsWith('en')) return 'en';
  }
  return 'en';
}

export function isLocale(v: unknown): v is Locale {
  return LOCALES.some((l) => l.id === v);
}

export type TFunction = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function translator(locale: Locale): TFunction {
  const dict = DICTS[locale];
  return (key, vars) => {
    let s = dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

export type { MessageKey };
