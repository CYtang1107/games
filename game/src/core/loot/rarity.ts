import { BALANCE } from '../../data/balance';
import type { Rng } from '../rng';
import { RARITIES, type Rarity } from '../types';

const clean = (x: number): number => (Number.isFinite(x) ? Math.max(0, x) : 0);

/**
 * Base rarity weights (sum 100) with Luck moving weight off Common, in proportion to the other weights.
 * `legendaryBonus` (from the LUK stat, capped at maxLuckLegendary) moves extra weight from Common to Legendary.
 */
export function rarityWeights(luck: number, legendaryBonus = 0): Record<Rarity, number> {
  const base = BALANCE.rarityWeights;
  const shift = Math.min(clean(luck) * BALANCE.luckShiftPerPoint, BALANCE.maxLuckShift);
  const extra = Math.min(clean(legendaryBonus), BALANCE.maxLuckLegendary);
  const othersTotal = 100 - base.common;
  const w: Record<Rarity, number> = { ...base, common: base.common - shift - extra };
  for (const r of ['uncommon', 'rare', 'epic', 'legendary'] as const) {
    w[r] = base[r] + (shift * base[r]) / othersTotal;
  }
  w.legendary += extra;
  return w;
}

export function rollRarity(rng: Rng, luck: number, legendaryBonus = 0): Rarity {
  const w = rarityWeights(luck, legendaryBonus);
  return rng.weighted(RARITIES.map((r) => ({ item: r, weight: w[r] })));
}
