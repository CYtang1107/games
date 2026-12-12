import { en, type MsgKey } from './en';
import { ja } from './ja';
import { zh } from './zh';

export type { MsgKey } from './en';
export type Lang = 'en' | 'zh' | 'ja';
export const LANGS: readonly Lang[] = ['en', 'zh', 'ja'];
/** Each language's own name, the same whatever language the game is in. */
export const LANG_NAMES: Record<Lang, string> = { en: 'English', zh: '简体中文', ja: '日本語' };
/** Kept in the browser, like zoom, not in the save. */
export const LANG_KEY = 'ascent.lang';
const HTML_LANG: Record<Lang, string> = { en: 'en', zh: 'zh-CN', ja: 'ja' };
const TABLES: Record<Lang, Record<MsgKey, string>> = { en, zh, ja };

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

let current: Lang = 'en';

/** The first browser language the game knows (Traditional Chinese counts as Chinese), else English. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const p = l.toLowerCase();
    if (p.startsWith('zh')) return 'zh';
    if (p.startsWith('ja')) return 'ja';
    if (p.startsWith('en')) return 'en';
  }
  return 'en';
}

/** At start: the player's saved choice, else the browser's language. */
export function initLang(store: Pick<Store, 'getItem'>, languages: readonly string[]): Lang {
  const saved = store.getItem(LANG_KEY);
  apply(LANGS.includes(saved as Lang) ? (saved as Lang) : detectLang(languages));
  return current;
}

export function setLang(lang: Lang, store: Pick<Store, 'setItem'>): void {
  apply(lang);
  try {
    store.setItem(LANG_KEY, lang);
  } catch {
    // Storage is full or blocked: the choice lasts until the page closes.
  }
}

export const getLang = (): Lang => current;
export const nextLang = (l: Lang): Lang => LANGS[(LANGS.indexOf(l) + 1) % LANGS.length]!;

function apply(lang: Lang): void {
  current = lang;
  // Lets the browser pick Japanese or Chinese glyph shapes for the canvas text.
  if (typeof document !== 'undefined') document.documentElement.lang = HTML_LANG[lang];
}

/** The text for `key`, with each {name} replaced from `params`. */
export function t(key: MsgKey, params: Record<string, string | number> = {}, lang: Lang = current): string {
  const s = TABLES[lang][key] ?? en[key];
  return s.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

export const hasKey = (key: string): key is MsgKey => key in en;

/** A font size: Chinese and Japanese one pixel larger, so they stay readable. */
export const px = (base: number): string => `${base + (current === 'en' ? 0 : 1)}px`;

/** A shrine's name in the current language (shrines are places, so they are translated). */
export function shrineName(id: string, fallback: string): string {
  const key = `shrine.${id}`;
  return hasKey(key) ? t(key) : fallback;
}
