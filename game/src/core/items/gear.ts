import type { AffixDef } from '../../data/affixes';
import { BALANCE } from '../../data/balance';
import type { GearBase } from '../../data/gear';
import { isStock } from '../../data/gear';
import { rollRarity } from '../loot/rarity';
import type { Rng } from '../rng';
import { rarityIndex, type AffixRoll, type Gear, type GearSlot, type Rarity } from '../types';

export function affixSlots(rarity: Rarity): number {
  return BALANCE.affixSlots[rarity];
}

export function freeSlots(g: Gear): number {
  return affixSlots(g.rarity) - g.affixes.length;
}

export function gearName(base: GearBase, rarity: Rarity): string {
  if (rarity === 'common') return base.name;
  return `${rarity[0]!.toUpperCase()}${rarity.slice(1)} ${base.name}`;
}

/** Fills all but one affix slot with distinct tier-I affixes, leaving room for a tome. */
export function rollGearAffixes(base: GearBase, rarity: Rarity, affixes: readonly AffixDef[], rng: Rng): AffixRoll[] {
  const count = Math.max(0, affixSlots(rarity) - 1);
  const pool = affixes.filter((a) => a.slots.includes(base.slot) && rarityIndex(a.rarity) <= rarityIndex(rarity));
  const chosen: AffixRoll[] = [];
  while (chosen.length < count && pool.length > 0) {
    const a = rng.pick(pool);
    pool.splice(pool.indexOf(a), 1);
    chosen.push({ affixId: a.id, tier: 1 });
  }
  return chosen;
}

export function makeGear(id: string, base: GearBase, rarity: Rarity, affixes: AffixRoll[]): Gear {
  return { id, baseId: base.id, name: gearName(base, rarity), slot: base.slot, rarity, affixes };
}

/** A monster drop: a random weapon or armor up to `maxTier`, with rolled rarity and affixes. */
export function rollGear(
  id: string,
  bases: readonly GearBase[],
  maxTier: number,
  luck: number,
  affixes: readonly AffixDef[],
  rng: Rng,
  legendaryBonus = 0,
): Gear {
  const base = rng.pick(bases.filter((b) => b.tier <= maxTier && b.slot !== 'tool' && isStock(b)));
  const rarity = rollRarity(rng, luck, legendaryBonus);
  return makeGear(id, base, rarity, rollGearAffixes(base, rarity, affixes, rng));
}

/** The bag's filters, in the order the button cycles them. Helms and charms are the accessories. */
export const BAG_FILTERS: readonly { id: 'all' | 'weapon' | 'armor' | 'tool' | 'accessory'; slots: readonly GearSlot[] | null }[] = [
  { id: 'all', slots: null },
  { id: 'weapon', slots: ['weapon'] },
  { id: 'armor', slots: ['armor'] },
  { id: 'tool', slots: ['tool'] },
  { id: 'accessory', slots: ['helm', 'charm'] },
];

/** The gear the bag shows under filter `i` (an unknown index shows everything). */
export function filterBag<T extends Pick<Gear, 'slot'>>(gear: readonly T[], i: number): T[] {
  const slots = BAG_FILTERS[i]?.slots;
  return slots ? gear.filter((g) => slots.includes(g.slot)) : [...gear];
}
