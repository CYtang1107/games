import { afterEach, describe, expect, it } from 'vitest';
import { detectLang, getLang, initLang, LANG_KEY, nextLang, px, setLang, t } from '../../src/i18n';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

afterEach(() => setLang('en', store()));

describe('detectLang', () => {
  it('takes the first browser language it knows', () => {
    expect(detectLang(['zh-CN', 'en'])).toBe('zh');
    expect(detectLang(['zh-TW'])).toBe('zh');
    expect(detectLang(['ja-JP'])).toBe('ja');
    expect(detectLang(['ms-MY', 'ja', 'en'])).toBe('ja');
    expect(detectLang(['en-GB', 'zh-CN'])).toBe('en');
    expect(detectLang(['fr', 'de'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });
});

describe('language state', () => {
  it('prefers a saved choice over the browser', () => {
    const s = store();
    s.m.set(LANG_KEY, 'ja');
    expect(initLang(s, ['zh-CN'])).toBe('ja');
    expect(getLang()).toBe('ja');
  });
  it('ignores a saved value it does not know', () => {
    const s = store();
    s.m.set(LANG_KEY, 'xx');
    expect(initLang(s, ['zh-CN'])).toBe('zh');
  });
  it('remembers a switch', () => {
    const s = store();
    setLang('zh', s);
    expect(s.m.get(LANG_KEY)).toBe('zh');
    expect(getLang()).toBe('zh');
  });
  it('cycles en, zh, ja', () => {
    expect(nextLang('en')).toBe('zh');
    expect(nextLang('zh')).toBe('ja');
    expect(nextLang('ja')).toBe('en');
  });
  it('makes Chinese and Japanese text one pixel larger', () => {
    expect(px(9)).toBe('9px');
    setLang('ja', store());
    expect(px(9)).toBe('10px');
  });
});

describe('t', () => {
  it('fills in placeholders', () => {
    expect(t('hud.day', { day: 3 })).toBe('Day 3');
    expect(t('hud.day', { day: 3 }, 'zh')).toBe('第3天');
  });
  it('leaves a placeholder with no value as it is', () => {
    expect(t('hud.day')).toBe('Day {day}');
  });
});
