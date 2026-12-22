import { insideZone, pattern, type Spot, type Zone } from './patterns';
import { rankPattern, safeSpots } from './bossPatterns';

/**
 * The First Climber's attacks. Pure: like every boss, targets are frozen when a warning starts, so
 * stepping out always works. Phase 1 fights like a player, phase 2 borrows the guardians' moves and
 * phase 3 opens the Gate.
 */
export interface Arena { west: number; east: number; north: number; south: number }

export const PHASE_TWO = 0.6;
export const PHASE_THREE = 0.25;
/** The opening after each wave of dark: the Climber stands stunned this long. */
export const DARK_STUN_MS = 1600;
/** The dark's warning: time to see the nearest safe circle and walk to it. */
export const DARK_WARN_MS = 2000;
/** One safe circle always starts within this box around the player, so it is on screen at every zoom. */
export const DARK_NEAR = { x: 100, y: 55 };

/** The guardians the Climber copies in phase two, in turn. */
export const ECHOES = ['slime_king', 'bell_colossus', 'lantern_wraith', 'golden_dragon'] as const;
export type Echo = (typeof ECHOES)[number];

export interface FinaleVolley {
  kind: 'charge' | 'crescent' | 'echo' | 'dark';
  /** Where it hurts. Empty for the dark, which hurts everywhere but `safe`. */
  zones: Zone[];
  safe: Zone[];
  /** Where the Climber ends up when it lands. */
  move?: Spot;
  echo?: Echo;
  /** How long the warning shows. */
  warnMs: number;
  /** The pause before the next volley. */
  restMs: number;
  /** The volley waits until the player is this close (moves centred on the Climber), or starts at once. */
  range: number;
}

export function climberPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  const share = hp / maxHp;
  return share <= PHASE_THREE ? 3 : share <= PHASE_TWO ? 2 : 1;
}

const inside = (p: Spot, a: Arena, pad: number): Spot => ({
  x: Math.min(a.east - pad, Math.max(a.west + pad, p.x)), y: Math.min(a.south - pad, Math.max(a.north + pad, p.y)),
});

/** A charge through the player and 60 px past them, stopping at the arena's edge. */
function charge(boss: Spot, target: Spot, arena: Arena): { zones: Zone[]; move: Spot } {
  const aim = Math.atan2(target.y - boss.y, target.x - boss.x);
  const length = Math.min(230, Math.hypot(target.x - boss.x, target.y - boss.y) + 60);
  const zones: Zone[] = [];
  for (let r = 14; r <= length; r += 14) {
    const p = { x: boss.x + r * Math.cos(aim), y: boss.y + r * Math.sin(aim) };
    const kept = inside(p, arena, 13);
    if (Math.hypot(kept.x - p.x, kept.y - p.y) > 0.01) break;
    zones.push({ ...p, radius: 12 });
  }
  // Pinned against the wall there is no room to run: the blow lands on the spot.
  if (!zones.length) zones.push({ ...inside(target, arena, 13), radius: 14 });
  const end = zones.at(-1)!;
  return { zones, move: { x: end.x, y: end.y } };
}

/** A half ring of circles in front of the Climber, opening toward the player. */
function crescent(boss: Spot, target: Spot): Zone[] {
  const aim = Math.atan2(target.y - boss.y, target.x - boss.x);
  return Array.from({ length: 7 }, (_, i) => {
    const a = aim + (i - 3) * 0.42;
    return { x: boss.x + 46 * Math.cos(a), y: boss.y + 46 * Math.sin(a), radius: 15 };
  });
}

/** The safe circles of one wave of dark: at least one is on the player's screen and close enough to walk to. */
export function darkSpots(arena: Arena, target: Spot, wave: number, seed: number): Zone[] {
  for (let i = 0; i < 200; i++) {
    const spots = safeSpots(arena, wave, seed + i * 7919);
    if (spots.some((z) => Math.abs(z.x - target.x) <= DARK_NEAR.x && Math.abs(z.y - target.y) <= DARK_NEAR.y)) return spots;
  }
  const spots = safeSpots(arena, wave, seed);
  return [{ ...inside(target, arena, spots[0]!.radius), radius: spots[0]!.radius }, ...spots.slice(1)];
}

export const isDarkTurn = (turn: number): boolean => turn % 3 === 2;

/** Volley number `turn` (from 0 in each phase). */
export function finaleVolley(phase: 1 | 2 | 3, turn: number, boss: Spot, target: Spot, arena: Arena, seed: number): FinaleVolley {
  if (phase === 2) return echoVolley(turn, boss, target, arena);
  if (phase === 3 && isDarkTurn(turn)) {
    return { kind: 'dark', zones: [], safe: darkSpots(arena, target, Math.floor(turn / 3), seed), warnMs: DARK_WARN_MS, restMs: DARK_STUN_MS + 500, range: Infinity };
  }
  // Two charges in a row, then the crescent. Phase three runs the same order between waves, faster.
  const quick = phase === 3;
  const step = (quick ? turn - Math.floor(turn / 3) : turn) % 3;
  if (step === 2) return { kind: 'crescent', zones: crescent(boss, target), safe: [], warnMs: quick ? 700 : 950, restMs: quick ? 1000 : 2000, range: 75 };
  return { kind: 'charge', ...charge(boss, target, arena), safe: [], warnMs: quick ? 650 : step === 1 ? 750 : 900, restMs: step === 0 ? 220 : quick ? 900 : 1700, range: Infinity };
}

function echoVolley(turn: number, boss: Spot, target: Spot, arena: Arena): FinaleVolley {
  const echo = ECHOES[turn % ECHOES.length]!;
  // How often this guardian has been copied, so its own pattern moves on each time round.
  const round = Math.floor(turn / ECHOES.length);
  const base = { kind: 'echo' as const, safe: [], echo, warnMs: 1000, restMs: 1500 };
  if (echo === 'golden_dragon') return { ...base, zones: pattern(5, boss, target, true, round), range: 100 };
  const v = rankPattern(echo, boss, target, true, round);
  if (echo === 'slime_king') return { ...base, zones: v.zones, move: inside(target, arena, 13), range: Infinity };
  return { ...base, zones: v.zones, range: 110 };
}

/** Does this volley hurt someone standing at `p`? */
export function volleyHits(v: Pick<FinaleVolley, 'kind' | 'zones' | 'safe'>, p: Spot): boolean {
  return v.kind === 'dark' ? !v.safe.some((z) => insideZone(p, z)) : v.zones.some((z) => insideZone(p, z));
}
