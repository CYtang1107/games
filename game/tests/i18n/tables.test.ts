import { describe, expect, it } from 'vitest';
import { en, type MsgKey } from '../../src/i18n/en';
import { ja } from '../../src/i18n/ja';
import { zh } from '../../src/i18n/zh';
import { translateRefusal } from '../../src/i18n/refusals';
import { coreRefusals } from './coreRefusals';

const marks = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const keys = Object.keys(en) as MsgKey[];

describe.each([['zh', zh], ['ja', ja]] as const)('%s table', (lang, table) => {
  it('keeps every placeholder', () => {
    for (const k of keys) expect(marks(table[k]), k).toBe(marks(en[k]));
  });
  it('is translated (only names, keys and symbols may stay as in English)', () => {
    const same = keys.filter((k) => table[k] === en[k] && /[a-z]{3}/.test(en[k].replace(/\{\w+\}/g, '')));
    expect(same).toEqual([]);
  });
  it('translates every core refusal', () => {
    for (const msg of coreRefusals()) expect(translateRefusal(msg, lang), msg).not.toBe(msg);
  });
});
