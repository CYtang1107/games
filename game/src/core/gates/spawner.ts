import { BALANCE } from '../../data/balance';
import { nextRank } from '../progression';
import type { Rng } from '../rng';
import { rankIndex, type Gate, type Rank } from '../types';

export function rollDailyGates(
  playerRank: Rank,
  spawnPointIds: readonly string[],
  rng: Rng,
  makeId: () => string,
): Gate[] {
  const free = [...spawnPointIds];
  const count = rng.int(BALANCE.gatesPerDay.min, BALANCE.gatesPerDay.max);
  const gates: Gate[] = [];
  while (gates.length < count && free.length > 0) {
    const spawnPointId = rng.pick(free);
    free.splice(free.indexOf(spawnPointId), 1);
    let rank = playerRank;
    if (rng.chance(BALANCE.gateRankUpChance)) {
      const up = nextRank(playerRank);
      if (up && rankIndex(up) <= rankIndex(BALANCE.maxRank)) rank = up;
    }
    gates.push({ id: makeId(), rank, seed: rng.int(1, 2147483646), spawnPointId, trial: false });
  }
  return gates;
}
