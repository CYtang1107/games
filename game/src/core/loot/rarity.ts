import { BALANCE } from '../../data/balance';
import type { Rng } from '../rng';
import { RARITIES, type Rarity } from '../types';

/** Base rarity weights (sum 100) with Luck moving weight off Common, in proportion to the other weights. */
export function rarityWeights(luck: number): Record<Rarity, number> {
  const base = BALANCE.rarityWeights;
  const l = Number.isFinite(luck) ? Math.max(0, luck) : 0;
  const shift = Math.min(l * BALANCE.luckShiftPerPoint, BALANCE.maxLuckShift);
  const othersTotal = 100 - base.common;
  const w: Record<Rarity, number> = { ...base, common: base.common - shift };
  for (const r of ['uncommon', 'rare', 'epic', 'legendary'] as const) {
    w[r] = base[r] + (shift * base[r]) / othersTotal;
  }
  return w;
}

export function rollRarity(rng: Rng, luck: number): Rarity {
  const w = rarityWeights(luck);
  return rng.weighted(RARITIES.map((r) => ({ item: r, weight: w[r] })));
}
