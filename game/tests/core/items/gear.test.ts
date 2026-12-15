import { describe, expect, it } from 'vitest';
import { freeSlots, gearName, makeGear, rollGear, rollGearAffixes } from '../../../src/core/items/gear';
import { Rng } from '../../../src/core/rng';
import { AFFIXES } from '../../../src/data/affixes';
import { GEAR_BASES } from '../../../src/data/gear';

const base = (id: string) => GEAR_BASES.find((b) => b.id === id)!;

describe('rollGearAffixes', () => {
  it('leaves one slot free: Common gets none, Legendary gets three', () => {
    expect(rollGearAffixes(base('iron_sword'), 'common', AFFIXES, new Rng(1))).toEqual([]);
    const legendary = rollGearAffixes(base('iron_sword'), 'legendary', AFFIXES, new Rng(1));
    expect(legendary).toHaveLength(3);
    expect(new Set(legendary.map((a) => a.affixId)).size).toBe(3);
  });

  it('only rolls affixes allowed on the slot and not above the gear rarity', () => {
    for (let seed = 1; seed < 200; seed++) {
      for (const a of rollGearAffixes(base('iron_pickaxe'), 'rare', AFFIXES, new Rng(seed))) {
        const def = AFFIXES.find((d) => d.id === a.affixId)!;
        expect(def.slots).toContain('tool');
        expect(['common', 'uncommon', 'rare']).toContain(def.rarity);
      }
    }
  });
});

describe('makeGear', () => {
  it('names gear by rarity and counts free slots', () => {
    const g = makeGear('g1', base('iron_sword'), 'rare', [{ affixId: 'keen', tier: 1 }]);
    expect(g.name).toBe('Rare Iron Sword');
    expect(freeSlots(g)).toBe(1);
    expect(gearName(base('iron_sword'), 'common')).toBe('Iron Sword');
  });
});

describe('rollGear', () => {
  it('only drops weapons or armor up to the given tier', () => {
    for (let seed = 1; seed < 100; seed++) {
      const g = rollGear('g1', GEAR_BASES, 1, 0, AFFIXES, new Rng(seed));
      const base = GEAR_BASES.find((b) => b.id === g.baseId)!;
      expect(base.tier).toBe(1);
      expect(['weapon', 'armor']).toContain(base.slot);
    }
  });
});

describe('bag filters', () => {
  it('has an Accessories filter holding helms and charms', async () => {
    const { BAG_FILTERS, filterBag } = await import('../../../src/core/items/gear');
    expect(BAG_FILTERS.map((f) => f.id)).toEqual(['all', 'weapon', 'armor', 'tool', 'accessory']);
    const g = (id: string, slot: 'weapon' | 'armor' | 'tool' | 'helm' | 'charm') => ({ id, baseId: id, name: id, slot, rarity: 'common' as const, affixes: [] });
    const bag = [g('a', 'weapon'), g('b', 'helm'), g('c', 'armor'), g('d', 'charm'), g('e', 'tool')];
    expect(filterBag(bag, 0).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(filterBag(bag, 4).map((x) => x.id)).toEqual(['b', 'd']);
    expect(filterBag(bag, 3).map((x) => x.id)).toEqual(['e']);
    expect(filterBag(bag, 99).map((x) => x.id)).toHaveLength(5);
  });
});
