import { afterEach, describe, expect, it } from 'vitest';
import { FUSIONS, SOUL_NAMES } from '../../src/core/awakening';
import { gearName } from '../../src/core/items/gear';
import { relics } from '../../src/core/relics';
import { skillName } from '../../src/core/skills/generator';
import { DATA } from '../../src/data';
import { BOSS_SETS } from '../../src/data/bossSets';
import { ACTION_STATS } from '../../src/data/skillParts';
import type { SkillAction, SkillElement, SkillModifier } from '../../src/core/types';
import { materialName, tomeLabel } from '../../src/game/noticeText';
import { setLang } from '../../src/i18n';
import { nameText, shortName } from '../../src/i18n/names';

const store = { setItem: () => undefined };
afterEach(() => setLang('en', store));
const LATIN = /[A-Za-z]/;

const skills = (Object.keys(ACTION_STATS) as SkillAction[]).flatMap((action) =>
  (['none', 'Frost', 'Stone', 'Tide', 'Shadow'] as SkillElement[]).flatMap((element) =>
    ([null, 'Chain', 'Lingering', 'Piercing', 'Quick'] as (SkillModifier | null)[]).map((modifier) => skillName({ action, element, modifier }))));
const names = [
  ...DATA.gearBases.flatMap((b) => [b.name, gearName(b, 'legendary')]),
  ...[...DATA.ores, ...DATA.fish, ...DATA.supplies, ...DATA.trophies, ...DATA.affixes, ...DATA.uniqueSkills, ...BOSS_SETS, ...FUSIONS].map((d) => d.name),
  ...SOUL_NAMES, ...relics.map((r) => r[1]), ...skills,
];

describe('data names', () => {
  it('are all translated in Chinese and Japanese, and unchanged in English', () => {
    for (const n of names) {
      expect(nameText(n, 'en')).toBe(n);
      for (const lang of ['zh', 'ja'] as const) expect(nameText(n, lang), `${n} ${lang}`).not.toMatch(LATIN);
    }
  });

  it('give different things different names', () => {
    const different = [...new Set(names)];
    for (const lang of ['zh', 'ja'] as const) {
      const seen = new Map<string, string>();
      for (const n of different) {
        const shown = nameText(n, lang);
        expect(seen.get(shown), `${n} and ${seen.get(shown)} are both ${shown} (${lang})`).toBeUndefined();
        seen.set(shown, n);
      }
    }
  });

  it('read naturally with rarity, upgrade level, tier and set', () => {
    expect(nameText('Rare Copper Bow +3', 'zh')).toBe('稀有铜弓 +3');
    expect(nameText('Royal Gel Helm', 'zh')).toBe('皇家凝胶头盔');
    expect(nameText('Iron Sword', 'ja')).toBe('鉄の剣');
    expect(nameText('Lingering Tide Aura', 'zh')).toBe('萦绕潮汐光环');
    expect(nameText('Quick Shadow Strike', 'ja')).toBe('迅速・影の一撃');
    expect(nameText('Quick Dash Strike', 'zh')).toBe('迅捷突进斩');
    setLang('zh', store);
    expect(tomeLabel({ affixId: 'keen', tier: 2 })).toBe('锋锐 II');
    expect(materialName('copper')).toBe('铜矿石');
  });

  it('leave a name the player or Claude chose alone', () => {
    for (const n of ['Moonlit Reckoning', 'Big Strike', '月影斩', 'Copper']) expect(nameText(n, 'zh')).toBe(n);
  });

  it('shorten for a hotbar slot', () => {
    expect(shortName('Lingering Tide Aura', 'zh')).toBe('光环');
    expect(shortName('Lingering Tide Aura', 'ja')).toBe('オーラ');
    expect(shortName('Glacial Step', 'zh')).toBe('冰川');
    expect(shortName('Lingering Tide Aura', 'en')).toBeNull();
    expect(shortName('Moonlit Reckoning', 'zh')).toBeNull();
  });
});
