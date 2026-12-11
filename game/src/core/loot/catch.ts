import { BALANCE } from '../../data/balance';
import type { CatchDef } from '../../data/catches';
import type { Rng } from '../rng';

export function availableCatches(table: readonly CatchDef[], mastery: number): CatchDef[] {
  return table.filter((c) => c.masteryRequired <= mastery);
}

/** Picks a fish or ore. Luck raises the weight of higher tiers. */
export function rollCatch(table: readonly CatchDef[], mastery: number, luck: number, rng: Rng): CatchDef {
  const pool = availableCatches(table, mastery);
  return rng.weighted(
    pool.map((c) => ({
      item: c,
      weight: c.weight * (1 + Math.max(0, luck) * BALANCE.catchLuckPerPoint * (c.tier - 1)),
    })),
  );
}
