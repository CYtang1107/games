import { describe, expect, it } from 'vitest';
import { TOWER_MODS, isBossFloor, modEffects, rollMods, towerDepth, towerEssence, towerScale } from '../../src/core/tower';

describe('tower rules', () => {
  it('every 5th floor is a boss floor and the depth bosses rotate', () => {
    expect([1, 4, 5, 9, 10].map(isBossFloor)).toEqual([false, false, true, false, true]);
    expect([5, 10, 15, 20, 25, 30].map(towerDepth)).toEqual([1, 2, 3, 4, 5, 1]);
    expect(towerDepth(3)).toBe(1);
  });
  it('scales monsters and Essence with the floor', () => {
    expect(towerScale(1)).toEqual({ hp: 1, damage: 1 });
    expect(towerScale(11)).toEqual({ hp: 2.5, damage: 1.8 });
    expect(towerEssence(1)).toBe(26);
    expect(towerEssence(10)).toBeGreaterThan(towerEssence(9));
  });
  it('rolls no modifier on floor 1, one from floor 2, two distinct from floor 10, the same for a seed', () => {
    expect(rollMods(7, 1)).toEqual([]);
    expect(rollMods(7, 2)).toHaveLength(1);
    for (let seed = 1; seed < 60; seed++) {
      const m = rollMods(seed, 12);
      expect(m).toHaveLength(2);
      expect(m[0]).not.toBe(m[1]);
      expect(rollMods(seed, 12)).toEqual(m);
      for (const id of m) expect(TOWER_MODS).toContain(id);
    }
  });
  it('turns modifiers into effects', () => {
    expect(modEffects([])).toEqual({ monsterSpeed: 1, cooldown: 1, dealt: 1, taken: 1, fog: 0, leech: 0, monsterHp: 1, monsterDamage: 1, healing: true });
    const e = modEffects(['brittle', 'drought', 'swift']);
    expect(e.dealt).toBe(1.4);
    expect(e.taken).toBe(1.4);
    expect(e.healing).toBe(false);
    expect(e.monsterSpeed).toBe(1.35);
    expect(modEffects(['elite']).monsterHp).toBe(1.6);
    expect(modEffects(['haste']).cooldown).toBe(0.6);
    expect(modEffects(['leech']).leech).toBe(0.15);
    expect(modEffects(['fog']).fog).toBeGreaterThan(0);
  });
});

describe('tower labels and vault', () => {
  it('names a tower floor F<n> and a gate floor B<n>/5', async () => {
    const { floorLabel } = await import('../../src/core/tower');
    expect(floorLabel(2, true)).toBe('F2');
    expect(floorLabel(37, true)).toBe('F37');
    expect(floorLabel(2, false)).toBe('B2/5');
  });
  it('raises the vault minimum with the tower floor', async () => {
    const { towerVaultMinimum } = await import('../../src/core/tower');
    expect([1, 4, 5, 9, 10, 24, 25, 80].map(towerVaultMinimum))
      .toEqual(['common', 'common', 'uncommon', 'uncommon', 'rare', 'rare', 'epic', 'epic']);
  });
});
