import { describe, expect, it } from 'vitest';
import {
  BOSS_IDS, DEPTH_BOSS_IDS, REPEAT_TROPHY_CHANCE, bossIdFor, bossLoot, bossName, recordKill, trophyId, type BossRecord,
} from '../../src/core/bosses';
import { Rng } from '../../src/core/rng';
import { MONSTERS } from '../../src/data/monsters';

describe('boss ids', () => {
  it('B1 bosses keep their monster id; deeper floors are the depth bosses', () => {
    expect(bossIdFor('slime_king', 1)).toBe('slime_king');
    expect(bossIdFor('stone_warden', undefined)).toBe('stone_warden');
    expect(bossIdFor('slime_king', 2)).toBe('frost_queen');
    expect(bossIdFor('stone_warden', 5)).toBe('golden_dragon');
  });

  it('lists every rank boss and every depth boss once, each with a name', () => {
    const rank = MONSTERS.filter((m) => m.boss).map((m) => m.id);
    expect(BOSS_IDS).toEqual([...rank, ...DEPTH_BOSS_IDS.slice(1)]);
    expect(bossName('slime_king')).toBe('Slime King');
    expect(bossName('golden_dragon')).toBe('Ancient Golden Dragon');
    expect(trophyId('slime_king')).toBe('trophy_slime_king');
  });
});

describe('boss loot', () => {
  it('a first kill always gives Rare or better gear and a trophy', () => {
    for (let seed = 1; seed < 50; seed++) {
      expect(bossLoot(true, new Rng(seed))).toEqual({ minRarity: 'rare', trophy: true });
    }
  });

  it('a repeat kill gives a trophy about 35% of the time, from the rng alone', () => {
    const rng = new Rng(2026);
    let won = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const loot = bossLoot(false, rng);
      expect(loot.minRarity).toBeNull();
      if (loot.trophy) won++;
    }
    expect(REPEAT_TROPHY_CHANCE).toBe(0.35);
    expect(won / n).toBeGreaterThan(0.32);
    expect(won / n).toBeLessThan(0.38);
  });

  it('is repeatable with the same seed', () => {
    const a = Array.from({ length: 20 }, ((rng) => () => bossLoot(false, rng).trophy)(new Rng(5)));
    const b = Array.from({ length: 20 }, ((rng) => () => bossLoot(false, rng).trophy)(new Rng(5)));
    expect(a).toEqual(b);
  });
});

describe('boss record', () => {
  it('counts kills, keeps the fastest time and reports the first kill', () => {
    const r: BossRecord = {};
    expect(recordKill(r, 'slime_king', 41000)).toBe(true);
    expect(r.slime_king).toEqual({ kills: 1, bestMs: 41000 });
    expect(recordKill(r, 'slime_king', 52000)).toBe(false);
    expect(r.slime_king).toEqual({ kills: 2, bestMs: 41000 });
    recordKill(r, 'slime_king', 30500);
    expect(r.slime_king).toEqual({ kills: 3, bestMs: 30500 });
  });

  it('a kill with no fight time still counts', () => {
    const r: BossRecord = {};
    recordKill(r, 'frost_queen', null);
    expect(r.frost_queen).toEqual({ kills: 1, bestMs: null });
    recordKill(r, 'frost_queen', 9000);
    expect(r.frost_queen).toEqual({ kills: 2, bestMs: 9000 });
    recordKill(r, 'frost_queen', -5);
    expect(r.frost_queen).toEqual({ kills: 3, bestMs: 9000 });
  });
});
