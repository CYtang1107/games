import { MONSTERS } from '../data/monsters';
import { BOSS_NAMES } from '../game/patterns';
import type { Rng } from './rng';
import type { Rarity } from './types';

/** The depth bosses of B1 to B5, by floor. B1 now shows the gate's own rank boss instead. */
export const DEPTH_BOSS_IDS = ['jade_guardian', 'frost_queen', 'infernal_blacksmith', 'shadow_reaper', 'golden_dragon'] as const;

/**
 * Every boss with a record, trophy and set: the rank bosses, then the depth bosses of B2 to B5.
 * B1 always shows the gate's rank boss now, so the Jade Guardian is not met any more.
 */
export const BOSS_IDS: readonly string[] = [...MONSTERS.filter((m) => m.boss).map((m) => m.id), ...DEPTH_BOSS_IDS.slice(1)];

/** Which boss a kill of `monsterId` on `floor` was. */
export function bossIdFor(monsterId: string, floor: number | undefined): string {
  const f = floor ?? 1;
  return f <= 1 ? monsterId : DEPTH_BOSS_IDS[f - 1] ?? monsterId;
}

export function bossName(id: string): string {
  const depth = (DEPTH_BOSS_IDS as readonly string[]).indexOf(id);
  if (depth >= 0) return BOSS_NAMES[depth]!;
  return MONSTERS.find((m) => m.id === id)?.name ?? id;
}

export const trophyId = (bossId: string): string => `trophy_${bossId}`;

export interface BossEntry { kills: number; bestMs: number | null }
export type BossRecord = Record<string, BossEntry>;

/** Count a kill. The fight time starts at the first damage dealt. Returns true on the first kill. */
export function recordKill(record: BossRecord, id: string, fightMs: number | null): boolean {
  const entry = record[id];
  const ms = fightMs !== null && Number.isFinite(fightMs) && fightMs >= 0 ? Math.round(fightMs) : null;
  if (!entry) {
    record[id] = { kills: 1, bestMs: ms };
    return true;
  }
  entry.kills += 1;
  if (ms !== null && (entry.bestMs === null || ms < entry.bestMs)) entry.bestMs = ms;
  return false;
}

/** A repeat kill drops a trophy this often. Luck does not change it. */
export const REPEAT_TROPHY_CHANCE = 0.35;

/** First kill: Rare or better gear and a trophy. Repeat kill: a trophy 35% of the time. */
export function bossLoot(first: boolean, rng: Rng): { minRarity: Rarity | null; trophy: boolean } {
  if (first) return { minRarity: 'rare', trophy: true };
  return { minRarity: null, trophy: rng.chance(REPEAT_TROPHY_CHANCE) };
}

/** "1:05.3" for the boss record, "-" when no time was kept. */
export function formatFightTime(ms: number | null): string {
  if (ms === null) return '-';
  const tenths = Math.floor(ms / 100);
  const min = Math.floor(tenths / 600);
  const sec = Math.floor(tenths / 10) % 60;
  return `${min}:${String(sec).padStart(2, '0')}.${tenths % 10}`;
}
