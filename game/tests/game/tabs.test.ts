import { describe, expect, it, vi } from 'vitest';
import { rumble } from '../../src/game/rumble';
import { nextTab } from '../../src/game/tabs';
import { en } from '../../src/i18n/en';
import { ja } from '../../src/i18n/ja';
import { zh } from '../../src/i18n/zh';

describe('nextTab', () => {
  const tabs = ['a', 'b', 'c'];
  it('steps along and goes round at the ends', () => {
    expect(nextTab(tabs, 'a', 1)).toBe('b');
    expect(nextTab(tabs, 'c', 1)).toBe('a');
    expect(nextTab(tabs, 'a', -1)).toBe('c');
  });
});

describe('rumble', () => {
  it('plays on the first connected pad, longer for a heavy blow', () => {
    const playEffect = vi.fn((_type: string, _o: { duration: number }) => Promise.resolve());
    const pads = [null, { connected: false, vibrationActuator: null }, { connected: true, vibrationActuator: { playEffect } }];
    rumble(false, pads);
    rumble(true, pads);
    expect(playEffect.mock.calls[1]![1].duration).toBeGreaterThan(playEffect.mock.calls[0]![1].duration);
  });
  it('does nothing without a pad or a motor', () => {
    expect(() => { rumble(true, []); rumble(true, [{ connected: true }]); }).not.toThrow();
  });
});

describe('prompts', () => {
  it('name the interact key through {key} in every language, never a fixed E', () => {
    for (const table of [en, zh, ja] as Record<string, string>[]) {
      for (const [id, s] of Object.entries(table)) {
        if (/^(prompt|depth|tower)\./.test(id)) expect(s, id).not.toMatch(/(?<![A-Za-z])E(?![A-Za-z])/);
      }
      expect(table['prompt.fish']).toContain('{key}');
    }
  });
});
