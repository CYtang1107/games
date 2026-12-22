import type { MonsterDef } from '../data/monsters';
import type { AffixRoll, GameState } from './types';

/**
 * The First Gate: the sealed ring in the home region, the First Climber behind it and the two endings.
 * Pure rules; the fight is drawn by scenes/FinaleScene.ts and its attacks are in game/finalePatterns.ts.
 */

/** Where the broken ring stands on the home map. */
export const FINALE_TILE = { x: 26, y: 6 };
export const FINALE_SOULS = 5;

export const ENDINGS = ['watch', 'break'] as const;
export type Ending = (typeof ENDINGS)[number];

export interface FinaleRecord {
  wins: number;
  /** The fastest win in ms, or null when no time was kept. */
  bestMs: number | null;
  /** The endings seen, each once. */
  endings: Ending[];
  /** The last game day a win paid out. */
  paidDay?: number;
}

/**
 * The final boss. Kept out of MONSTERS on purpose: anything in that list can appear in gates and gets a
 * trophy, a set, a boss record and a Codex entry. The HP is set by the clock: a rank S hunter who forged and
 * fused needs two to four minutes, warnings, walking and mistakes included. The damage sits just above the
 * Golden Dragon's in a rank S gate (133), so no gate boss hits harder.
 */
export const FINALE_BOSS: Readonly<MonsterDef> = {
  id: 'first_climber', name: 'The First Climber', rank: 'S', hp: 60000, damage: 140, xp: 0, boss: true,
};

export const FINALE_REWARD = {
  first: { essence: 500, mythril: 5, tomeTier: 3 as const },
  later: { essence: 60, mythril: 1 },
};
/** The Climber's Oath: a Legendary charm with one of its four slots left open for a tome. */
export const OATH_BASE = 'climbers_oath';
export const OATH_AFFIXES: readonly AffixRoll[] = [
  { affixId: 'ascendant', tier: 2 }, { affixId: 'vigor', tier: 3 }, { affixId: 'keen', tier: 2 },
];

/** The three marks on the ring: rank S, the Eclipse Monarch beaten, all five guardian souls. */
export function finaleMarks(s: Readonly<GameState>): [boolean, boolean, boolean] {
  const souls = s.souls ?? [];
  return [
    s.player.rank === 'S',
    (s.bossRecord?.eclipse_monarch?.kills ?? 0) > 0,
    Array.from({ length: FINALE_SOULS }, (_, i) => i + 1).every((n) => souls.includes(n)),
  ];
}

export const finaleOpen = (s: Readonly<GameState>): boolean => finaleMarks(s).every(Boolean);
export const finaleWon = (s: Readonly<GameState>): boolean => (s.finale?.wins ?? 0) > 0;

/** A record read from a save. Absent is fine: every save from before the finale has none. */
export function validFinale(v: unknown): boolean {
  if (v === undefined) return true;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const r = v as Partial<FinaleRecord>;
  return Number.isInteger(r.wins) && r.wins! >= 0
    && (r.bestMs === null || (typeof r.bestMs === 'number' && Number.isFinite(r.bestMs) && r.bestMs >= 0))
    && Array.isArray(r.endings) && r.endings.every((e) => ENDINGS.includes(e)) && new Set(r.endings).size === r.endings.length
    && (r.paidDay === undefined || (Number.isInteger(r.paidDay) && r.paidDay >= 1));
}
