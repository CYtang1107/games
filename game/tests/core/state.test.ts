import { describe, expect, it } from 'vitest';
import { emptyInventory, mergeInventory, newGameState, newId, SAVE_VERSION } from '../../src/core/state';
import { DATA } from '../../src/data';

describe('newGameState', () => {
  it('starts at level 1, rank E, with zeroed tags and four empty hotkeys', () => {
    const s = newGameState(42);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.rngState).toBe(42);
    expect(s.player.level).toBe(1);
    expect(s.player.rank).toBe('E');
    expect(s.player.stats).toEqual({ str: 5, agi: 5, vit: 5, per: 5, luk: 0 });
    expect(s.player.masteries.fishing).toEqual({ level: 1, xp: 0 });
    expect(s.behaviour.tags.stealth).toBe(0);
    expect(s.hotkeys).toEqual([null, null, null, null]);
    expect(Object.keys(s.unique).sort()).toEqual(DATA.uniqueSkills.map((u) => u.id).sort());
  });
});

describe('newId', () => {
  it('gives increasing ids with the given prefix', () => {
    const s = newGameState(1);
    expect(newId(s, 'g')).toBe('g1');
    expect(newId(s, 't')).toBe('t2');
  });
});

describe('mergeInventory', () => {
  it('moves gear and tomes and adds material counts', () => {
    const a = emptyInventory();
    a.materials.copper = 2;
    const b = emptyInventory();
    b.materials.copper = 3;
    b.tomes.push({ id: 't1', affixId: 'keen', tier: 1 });
    mergeInventory(a, b);
    expect(a.materials.copper).toBe(5);
    expect(a.tomes).toHaveLength(1);
  });
});
