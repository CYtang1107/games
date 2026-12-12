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

/**
 * The Lucky Draw's weights (sum 100): each rarity above Common gets the better of BALANCE.drawFloor
 * and the Luck-based weight, and Common takes what is left.
 */
export function drawWeights(luck: number, legendaryBonus = 0): Record<Rarity, number> {
  const lucky = rarityWeights(luck, legendaryBonus);
  const w = { ...lucky };
  for (const r of ['uncommon', 'rare', 'epic', 'legendary'] as const) w[r] = Math.max(BALANCE.drawFloor[r], lucky[r]);
  w.common = Math.max(0, 100 - w.uncommon - w.rare - w.epic - w.legendary);
  return w;
}

export function rollFromWeights(rng: Rng, w: Record<Rarity, number>): Rarity {
  return rng.weighted(RARITIES.map((r) => ({ item: r, weight: w[r] })));
}

export function rollRarity(rng: Rng, luck: number, legendaryBonus = 0): Rarity {
  return rollFromWeights(rng, rarityWeights(luck, legendaryBonus));
}
