import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, achievementById, unlockAchievements } from '../../src/core/achievements';
import { importSave, MIGRATIONS, migrate, validateState } from '../../src/core/save';
import { newGameState, SAVE_VERSION } from '../../src/core/state';
import type { GameState } from '../../src/core/types';
import { BALANCE } from '../../src/data/balance';
import { DATA } from '../../src/data';
import { ICON_ART } from '../../src/scenes/iconArt';

const fresh = (): GameState => newGameState(7);
const unlockedBy = (s: GameState, facts: string[] = []): string[] => unlockAchievements(s, new Set(facts), 1000);

describe('achievement list', () => {
  it('has about thirty entries with unique ids, three languages and a real icon', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.name.length, a.id).toBeGreaterThan(0);
      for (const lang of ['en', 'zh', 'ja'] as const) expect(a.desc[lang].length, `${a.id} ${lang}`).toBeGreaterThan(0);
      expect(ICON_ART[a.icon], `${a.id} icon ${a.icon}`).toBeDefined();
    }
  });

  it('keeps a few secrets, and one mastery per weapon kind', () => {
    const hidden = ACHIEVEMENTS.filter((a) => a.hidden).map((a) => a.id);
    expect(hidden.length).toBeGreaterThanOrEqual(3);
    for (const kind of ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow']) expect(achievementById(`mastery_${kind}`)).toBeDefined();
  });

  it('only lists ranks and rank bosses the game can reach', () => {
    expect(achievementById('rank_D')).toBeDefined();
    if (BALANCE.maxRank === 'D') expect(achievementById('rank_C')).toBeUndefined();
    expect(achievementById('boss_slime_king')).toBeDefined();
    expect(achievementById('boss_golden_dragon')).toBeDefined();
    if (BALANCE.maxRank === 'D') expect(achievementById('boss_eclipse_monarch')).toBeUndefined();
  });
});

describe('state checks', () => {
  it('a new game proves nothing', () => {
    expect(unlockedBy(fresh())).toEqual([]);
  });

  it('reads the play counts that already exist', () => {
    const s = fresh();
    s.tally = { kills: 100, parries: 1, crafts: 1, fish: 1, ore: 1 };
    expect(unlockedBy(s).sort()).toEqual(['centurion', 'first_blood', 'first_craft', 'first_fish', 'first_ore', 'steel_answer']);
  });

  it('bosses, depths, rank, luck and essence', () => {
    const s = fresh();
    s.bossRecord = { slime_king: { kills: 1, bestMs: null }, golden_dragon: { kills: 1, bestMs: 9000 } };
    s.player.rank = 'D';
    s.player.stats.luk = 10;
    s.loot.essence = 10000;
    expect(unlockedBy(s).sort()).toEqual(['boss_golden_dragon', 'boss_slime_king', 'depths_b5', 'hoarder', 'lucky_star', 'rank_D']);
  });

  it('skills: first, signature and fusion', () => {
    const s = fresh();
    s.skills.push({ id: 's1', name: 'Glacial Step', source: 'unique', action: 'Dash', element: 'Frost', modifier: 'Quick', uses: 0, level: 1 });
    expect(unlockedBy(s).sort()).toEqual(['first_skill', 'fusion']);
    s.skills.push({ id: 's2', name: 'Lance', source: 'generated', action: 'Lance', element: 'none', modifier: null, uses: 0, level: 1 });
    expect(unlockedBy(s)).toEqual(['signature']);
  });

  it('gear: a legendary held, a full boss set worn', () => {
    const s = fresh();
    const pieces = ['weapon', 'helm', 'armor', 'charm'] as const;
    for (const slot of pieces) {
      const base = DATA.gearBases.find((b) => b.set === 'slime_king' && b.slot === slot)!;
      s.inventory.gear.push({ id: `g${slot}`, baseId: base.id, name: base.name, slot, rarity: slot === 'charm' ? 'legendary' : 'rare', affixes: [] });
      s.equipped[slot] = `g${slot}`;
    }
    expect(unlockedBy(s).sort()).toEqual(['full_set', 'legendary']);
  });

  it('weapon mastery is the third threshold of that weapon', () => {
    const s = fresh();
    s.behaviour.thresholdsHit.axe = 2;
    expect(unlockedBy(s)).toEqual([]);
    s.behaviour.thresholdsHit.axe = 3;
    expect(unlockedBy(s)).toEqual(['mastery_axe']);
  });
});

describe('unlocking', () => {
  it('records the time once and never again', () => {
    const s = fresh();
    s.tally = { kills: 1 };
    expect(unlockAchievements(s, new Set(), 5000)).toEqual(['first_blood']);
    expect(unlockAchievements(s, new Set(), 9000)).toEqual([]);
    expect(s.achievements).toEqual({ first_blood: 5000 });
  });

  it('facts unlock moments the state cannot prove later', () => {
    const s = fresh();
    expect(unlockedBy(s, ['untouchable', 'draw_legendary', 'not_an_achievement'])).toEqual(['untouchable', 'draw_legendary']);
  });
});

describe('save', () => {
  it('version 7 adds an empty achievement record', () => {
    expect(SAVE_VERSION).toBe(7);
    expect(fresh().achievements).toEqual({});
    const old = { ...fresh(), version: 6 } as Record<string, unknown>;
    delete old.achievements;
    expect(migrate(old as { version: number }, MIGRATIONS).achievements).toEqual({});
    const r = importSave(JSON.stringify(old));
    expect(r.ok && r.value.achievements).toEqual({});
  });

  it('rejects a broken achievement record', () => {
    const s = fresh();
    (s as { achievements: unknown }).achievements = { first_blood: -1 };
    expect(validateState(s).errors).toContain('Invalid achievements.');
    (s as { achievements: unknown }).achievements = [];
    expect(validateState(s).errors).toContain('Invalid achievements.');
  });
});
