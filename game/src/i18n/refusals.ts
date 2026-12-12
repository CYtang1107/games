import type { MsgKey } from './en';
import { getLang, t, type Lang } from './index';

/**
 * The rules core writes refusals in English. Each pattern turns one back into a key; named groups
 * become the key's {placeholders}. Anchored with ^ and $, so a pattern only matches its own message.
 */
export const REFUSALS: readonly (readonly [RegExp, MsgKey])[] = [];

/** A refusal in the current language, or the message unchanged if it is not a known refusal. */
export function translateRefusal(message: string, lang: Lang = getLang()): string {
  for (const [re, key] of REFUSALS) {
    const m = re.exec(message);
    if (m) return t(key, m.groups ?? {}, lang);
  }
  return message;
}
