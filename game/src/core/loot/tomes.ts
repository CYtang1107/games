import type { AffixDef } from '../../data/affixes';
import { BALANCE } from '../../data/balance';
import type { Rng } from '../rng';
import { RARITIES, rarityIndex, type Rarity } from '../types';
import { rarityWeights } from './rarity';

export const HIGH_RARITIES: readonly Rarity[] = ['rare', 'epic', 'legendary'];
const LOW_RARITIES: readonly Rarity[] = ['common', 'uncommon'];

/**
 * Rolls a tome's rarity. Each miss (Common/Uncommon) adds pityStepPct to the
 * Rare-or-better chance; the pityLimit-th roll since the last hit is guaranteed.
 */
export function rollTomeRarity(loot: { pity: number }, luck: number, rng: Rng, legendaryBonus = 0): Rarity {
  const w = rarityWeights(luck, legendaryBonus);
  const guaranteed = loot.pity >= BALANCE.pityLimit - 1;
  const baseHigh = (w.rare + w.epic + w.legendary) / 100;
  const chance = guaranteed ? 1 : Math.min(1, baseHigh + (loot.pity * BALANCE.pityStepPct) / 100);
  const high = rng.chance(chance);
  const pool = high ? HIGH_RARITIES : LOW_RARITIES;
  const rarity = rng.weighted(pool.map((r) => ({ item: r, weight: w[r] })));
  loot.pity = high ? 0 : loot.pity + 1;
  return rarity;
}

/** Picks an affix of the given rarity, falling back to the next lower rarity if none exists. */
export function pickAffixForRarity(affixes: readonly AffixDef[], rarity: Rarity, rng: Rng): AffixDef {
  for (let i = rarityIndex(rarity); i >= 0; i--) {
    const pool = affixes.filter((a) => a.rarity === RARITIES[i]);
    if (pool.length > 0) return rng.pick(pool);
  }
  throw new Error(`No affix at or below rarity ${rarity}`);
}
