import { BALANCE } from '../../data/balance';
import { nextRank } from '../progression';
import type { Rng } from '../rng';
import { RANKS, rankIndex, type Gate, type Rank } from '../types';

/**
 * Today's gates at these spawn points. With a `minRank` (a Highland region), each gate rolls a rank
 * from `minRank` up to the player's rank instead of the usual player rank with a chance of one higher.
 */
export function rollDailyGates(
  playerRank: Rank,
  spawnPointIds: readonly string[],
  rng: Rng,
  makeId: () => string,
  minRank: Rank | null = null,
): Gate[] {
  const free = [...spawnPointIds];
  const count = rng.int(BALANCE.gatesPerDay.min, BALANCE.gatesPerDay.max);
  const gates: Gate[] = [];
  while (gates.length < count && free.length > 0) {
    const spawnPointId = rng.pick(free);
    free.splice(free.indexOf(spawnPointId), 1);
    let rank = playerRank;
    if (minRank) {
      rank = RANKS[rng.int(rankIndex(minRank), Math.max(rankIndex(minRank), rankIndex(playerRank)))]!;
    } else if (rng.chance(BALANCE.gateRankUpChance)) {
      const up = nextRank(playerRank);
      if (up && rankIndex(up) <= rankIndex(BALANCE.maxRank)) rank = up;
    }
    gates.push({ id: makeId(), rank, seed: rng.int(1, 2147483646), spawnPointId, trial: false });
  }
  return gates;
}
