import { Rng } from '../core/rng';
import { insideZone, type Spot, type Zone } from './patterns';

/**
 * Warning zones for the rank-gate bosses (B1 of every gate), keyed by monster id.
 * Like pattern(), targets are frozen when the warning starts, so stepping out always works.
 */
export const RANK_BOSSES = ['slime_king', 'stone_warden', 'lantern_wraith', 'bell_colossus', 'hive_sovereign', 'eclipse_monarch'] as const;

export interface Volley {
  zones: Zone[];
  /** Where the boss ends up when the volley lands (a jump or a charge). */
  move?: Spot;
  /** Where adds hatch when the volley lands. */
  adds?: Spot[];
}

/** Circles along a ray from `from` at angle `a`, every `step` px from `start` to `length`. */
function ray(from: Spot, a: number, start: number, length: number, step: number, radius: number): Zone[] {
  const out: Zone[] = [];
  for (let r = start; r <= length + 1e-9; r += step) out.push({ x: from.x + r * Math.cos(a), y: from.y + r * Math.sin(a), radius });
  return out;
}

export function rankPattern(id: string, boss: Spot, target: Spot, phase: boolean, turn: number): Volley {
  const { x, y } = target;
  const aim = Math.atan2(y - boss.y, x - boss.x);
  switch (id) {
    case 'slime_king': {
      // A jump that lands on the player, with splashes around it in phase two.
      const splash = phase ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => ({ x: x + dx! * 30, y: y + dy! * 30, radius: 13 })) : [];
      return { zones: [{ x, y, radius: 25 }, ...splash], move: { x, y } };
    }
    case 'stone_warden': {
      if (turn % 2) {
        // A charge: a line from the warden through the player, ending where it stops.
        const zones = ray(boss, aim, 16, phase ? 192 : 160, 16, 12);
        const end = zones.at(-1)!;
        return { zones, move: { x: end.x, y: end.y } };
      }
      const count = phase ? 6 : 4;
      return { zones: [{ x, y, radius: 14 }, ...Array.from({ length: count }, (_, i) => {
        const a = i * Math.PI * 2 / count + turn * 0.7;
        return { x: x + 34 * Math.cos(a), y: y + 34 * Math.sin(a), radius: 13 };
      })] };
    }
    case 'lantern_wraith': {
      // Spokes of light that turn a little each volley.
      const spokes = phase ? 4 : 3;
      const zones: Zone[] = [];
      for (let i = 0; i < spokes; i++) zones.push(...ray(boss, aim + turn * 0.55 + i * Math.PI * 2 / spokes, 18, 116, 14, 9));
      return { zones };
    }
    case 'bell_colossus': {
      // Bands of sound around the bell; the next toll strikes the gaps.
      const width = 28;
      const bands = phase ? 3 : 2;
      return { zones: Array.from({ length: bands }, (_, i) => {
        const inner = (2 * i + (turn % 2)) * width;
        return { x: boss.x, y: boss.y, inner, radius: inner + width };
      }) };
    }
    case 'hive_sovereign': {
      // A sting on the player, and eggs that hatch drones.
      const count = phase ? 3 : 2;
      const adds = Array.from({ length: count }, (_, i) => {
        const a = turn * 1.1 + i * Math.PI * 2 / count;
        return { x: x + 42 * Math.cos(a), y: y + 42 * Math.sin(a) };
      });
      return { zones: [{ x, y, radius: 18 }, ...adds.map((p) => ({ ...p, radius: 12 }))], adds };
    }
    case 'eclipse_monarch': {
      // A cross, then an X, centred on the player; phase two casts both at once.
      const sets = phase ? [0, 1] : [turn % 2];
      const zones: Zone[] = [{ x, y, radius: 12 }];
      for (const s of sets) for (let i = 0; i < 4; i++) zones.push(...ray(target, i * Math.PI / 2 + s * Math.PI / 4, 16, 96, 16, 10));
      for (const z of zones) { z.x = Math.round(z.x * 1e6) / 1e6; z.y = Math.round(z.y * 1e6) / 1e6; }
      return { zones };
    }
    default:
      return { zones: [{ x, y, radius: 20 }] };
  }
}

/** The rank-up trial boss is tougher. */
export const trialHp = (hp: number, trial: boolean): number => (trial ? Math.round(hp * 1.25) : hp);
/** Extra volleys right after each volley: one for a trial boss in phase two. */
export const extraVolleys = (trial: boolean, phase: boolean): number => (trial && phase ? 1 : 0);

// ---- the Ancient Golden Dragon's third phase ----

export const SKY = { waveMs: 1300, waves: 3, stunMs: 2000, spotRadius: 17 };

export const phaseThree = (hp: number, maxHp: number): boolean => hp <= maxHp / 4;

/** Where the dragon is, `elapsed` ms after it took off. */
export function skyState(elapsed: number): { air: boolean; wave: number; stunned: boolean; done: boolean } {
  const flight = SKY.waveMs * SKY.waves;
  if (elapsed < flight) return { air: true, wave: Math.floor(elapsed / SKY.waveMs), stunned: false, done: false };
  if (elapsed < flight + SKY.stunMs) return { air: false, wave: SKY.waves - 1, stunned: true, done: false };
  return { air: false, wave: SKY.waves - 1, stunned: false, done: true };
}

/** 2 or 3 safe circles inside the arena, apart from each other; they move every wave. */
export function safeSpots(arena: { west: number; east: number; north: number; south: number }, wave: number, seed: number): Zone[] {
  const r = SKY.spotRadius;
  const rng = new Rng((seed ^ Math.imul(wave + 1, 0x9e3779b1)) >>> 0);
  const count = 2 + (wave % 2);
  const spots: Zone[] = [];
  for (let tries = 0; spots.length < count && tries < 400; tries++) {
    const p = { x: rng.int(Math.ceil(arena.west + r), Math.floor(arena.east - r)), y: rng.int(Math.ceil(arena.north + r), Math.floor(arena.south - r)), radius: r };
    if (spots.every((s) => Math.hypot(s.x - p.x, s.y - p.y) >= 3 * r)) spots.push(p);
  }
  return spots;
}

export const inFire = (p: Spot, spots: readonly Zone[]): boolean => !spots.some((z) => insideZone(p, z));
