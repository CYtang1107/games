import { describe, expect, it } from 'vitest';
import { DATA } from '../../src/data';
import { en } from '../../src/i18n/en';
import { hasKey, t } from '../../src/i18n';
import { REFUSALS, translateRefusal } from '../../src/i18n/refusals';
import { coreRefusals } from './coreRefusals';

describe('refusals', () => {
  const all = coreRefusals();
  it('finds the refusals in src/core', () => {
    expect(all.length).toBeGreaterThan(20);
  });
  it.each(all)('%s round-trips in English', (msg) => {
    expect(translateRefusal(msg, 'en')).toBe(msg);
  });
  it.each(all)('%s has a pattern', (msg) => {
    expect(REFUSALS.some(([re]) => re.test(msg))).toBe(true);
  });
});

describe('unique-skill hints', () => {
  it('every hint has a key with the same English text', () => {
    for (const u of DATA.uniqueSkills) {
      u.hints.forEach((h, i) => {
        const key = `hint.${u.id}.${i}`;
        expect(hasKey(key), key).toBe(true);
        if (hasKey(key)) expect(t(key, {}, 'en')).toBe(h);
      });
    }
  });
});

describe('English table', () => {
  it('has no empty text', () => {
    for (const [k, v] of Object.entries(en)) expect(v.length, k).toBeGreaterThan(0);
  });
});
