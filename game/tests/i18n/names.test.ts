import { afterEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, achievementView } from '../../src/core/achievements';
import { BOSS_IDS, DEPTH_BOSS_IDS, bossName } from '../../src/core/bosses';
import { GameCore } from '../../src/core/GameCore';
import { MONSTERS } from '../../src/data/monsters';
import { noticeText } from '../../src/game/noticeText';
import { achievementName, monsterName, setLang, t, hasKey, localNames } from '../../src/i18n';

const store = { setItem: () => undefined };
afterEach(() => setLang('en', store));

const monsterIds = [...MONSTERS.map((m) => m.id), ...DEPTH_BOSS_IDS];

describe('monster names', () => {
  it('every monster and depth boss has a name key with the same English as the data', () => {
    for (const id of monsterIds) {
      expect(hasKey(`mon.${id}`), id).toBe(true);
      expect(monsterName(id, '?', 'en')).toBe(bossName(id));
    }
  });

  it('are translated in Chinese and Japanese', () => {
    expect(monsterName('wolf', 'Grey Wolf', 'zh')).toBe('灰狼');
    expect(monsterName('wolf', 'Grey Wolf', 'ja')).toBe('グレイウルフ');
    for (const id of monsterIds) for (const lang of ['zh', 'ja'] as const) expect(monsterName(id, '?', lang), id).not.toBe(bossName(id));
  });

  it('fall back to the given name for an unknown id', () => {
    expect(monsterName('nobody', 'Nobody', 'zh')).toBe('Nobody');
  });

  it('show translated in the System log lines about shades', () => {
    const core = GameCore.newGame(5);
    const companion = { id: 'c1', monsterId: 'wolf', level: 2, xp: 0 };
    setLang('zh', store);
    expect(noticeText({ type: 'shadeBound', companion, name: 'Grey Wolf' })).toContain('灰狼');
    expect(noticeText({ type: 'shadeLevelUp', companion, name: 'Grey Wolf' })).toContain('灰狼');
    expect(core).toBeDefined();
  });
});

describe('achievement names', () => {
  it('every achievement has a name key with the same English as its definition', () => {
    for (const a of ACHIEVEMENTS) {
      expect(hasKey(`ach.${a.id}`), a.id).toBe(true);
      expect(achievementName(a.id, '?', 'en')).toBe(a.name);
    }
  });

  it('are translated in Chinese and Japanese', () => {
    for (const a of ACHIEVEMENTS) for (const lang of ['zh', 'ja'] as const) {
      expect(achievementName(a.id, a.name, lang), `${a.id} ${lang}`).not.toBe(a.name);
    }
  });

  it('the Achievements tab view uses the translated name, and boss lines the translated boss', () => {
    const s = GameCore.newGame(1).state;
    const view = achievementView(s, 'zh', localNames('zh'));
    expect(view.find((v) => v.id === 'first_blood')!.name).toBe(t('ach.first_blood', {}, 'zh'));
    const boss = view.find((v) => v.id === 'boss_frost_queen')!;
    expect(boss.desc).toContain('冰霜女王');
    expect(boss.desc).not.toContain('Frost Queen');
    // Hidden ones stay hidden.
    expect(view.find((v) => v.id === 'close_shave')!.name).toBe('???');
    // English is unchanged.
    const en = achievementView(s, 'en', localNames('en'));
    expect(en.find((v) => v.id === 'boss_frost_queen')!.desc).toBe('Defeat the Frost Queen (B2).');
    for (const id of BOSS_IDS) expect(en.find((v) => v.id === `boss_${id}`)?.name ?? null, id).not.toBe('');
  });
});
