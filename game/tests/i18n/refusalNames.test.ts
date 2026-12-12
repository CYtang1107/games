import { describe, expect, it } from 'vitest';
import { translateRefusal } from '../../src/i18n/refusals';

describe('refusals name materials', () => {
  it('shows the material name, not its code, in English and Chinese', () => {
    const msg = 'Not enough copper: need 5, have 0.';
    expect(translateRefusal(msg, 'en')).toBe('Not enough Copper Ore: need 5, have 0.');
    expect(translateRefusal(msg, 'zh')).toBe('Copper Ore 不足：需要 5，现有 0。');
  });
  it('translates the arrow and unequip refusals', () => {
    expect(translateRefusal('No arrows: make some at the anvil.', 'zh')).toBe('没有箭了：去铁砧做一些。');
    expect(translateRefusal('Nothing is equipped there.', 'ja')).toBe('そこには何も装備していない。');
  });
});
