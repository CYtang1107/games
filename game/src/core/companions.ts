import { Rng } from './rng';
import type { Companion, GameState, Rank } from './types';

/**
 * Elites and bound shades. A gate floor may hold an elite; when it dies the player can try to bind it,
 * and a bound shade fights beside the player in gates and the tower. Pure rules; GameCore saves the
 * roster and the scenes run the fighting.
 */

/** How elites differ from the plain monster. */
export const ELITE = {
  /** Chance that a gate floor holds one elite among its normal monsters. */
  chance: 0.5,
  size: 1.35,
  hp: 3,
  damage: 1.5,
  xp: 3,
  /** Multiplier on the gear drop chance. */
  gearDrop: 2,
} as const;

export const ROSTER_CAP = 12;
export const MAX_SHADE_LEVEL = 10;
export const BIND_BASE = 0.55;
export const BIND_CAP = 0.9;
/** How long a fallen elite's body waits to be bound. */
export const BIND_WINDOW_MS = 5000;
/** Shades stay within this of the player, and guard this far around them (px). */
export const SHADE_FOLLOW = 40;
export const SHADE_GUARD = 110;

export type ShadePerk = 'slow' | 'quick' | 'knockback' | 'heavy' | 'burn' | 'leech' | 'pierce';
export interface ShadeKind { intervalMs: number; perk: ShadePerk }

/** Attack interval and perk by monster id. Unknown ids use the Slime's row. */
export const SHADE_KINDS: Readonly<Record<string, ShadeKind>> = {
  slime: { intervalMs: 1200, perk: 'slow' },
  wolf: { intervalMs: 800, perk: 'quick' },
  boar: { intervalMs: 1300, perk: 'knockback' },
  stone_imp: { intervalMs: 1600, perk: 'heavy' },
  cave_bat: { intervalMs: 700, perk: 'quick' },
  ember_crab: { intervalMs: 1400, perk: 'burn' },
  hive_drone: { intervalMs: 1100, perk: 'leech' },
  void_acolyte: { intervalMs: 1500, perk: 'pierce' },
};

export const shadeKind = (monsterId: string): ShadeKind => SHADE_KINDS[monsterId] ?? SHADE_KINDS.slime!;

/** Perk numbers the scenes use. */
export const PERKS = {
  slow: { factor: 0.7, ms: 1500 },
  quickSpeed: 1.25,
  knockback: 14,
  heavy: 1.5,
  burn: { share: 0.2, ms: 2000 },
  leech: 0.01,
  pierce: { length: 60, width: 10 },
} as const;

/**
 * The binding chance: 55%, plus 1% per PER point above 5, plus half the Luck crit bonus, capped at 90%.
 * `lukCrit` is the crit chance Luck adds (a fraction).
 */
export function bindChance(per: number, lukCrit: number): number {
  return Math.min(BIND_CAP, BIND_BASE + 0.01 * Math.max(0, per - 5) + lukCrit / 2);
}

/** Active shade slots: 1 at ranks E to C, 2 at B and A, 3 at S. */
export const shadeSlots = (rank: Rank): number => (rank === 'S' ? 3 : rank === 'B' || rank === 'A' ? 2 : 1);

/** XP to go from `level` to the next. */
export const shadeXpNeeded = (level: number): number => 60 * level * level;

/** A shade's share of the XP of a kill it lands. */
export const shadeKillXp = (monsterXp: number): number => Math.floor(monsterXp / 4);

/** Add XP to a shade (it stops at level 10). Returns how many levels it gained. */
export function gainShadeXp(c: Companion, amount: number): number {
  let gained = 0;
  if (c.level >= MAX_SHADE_LEVEL) {
    c.xp = 0;
    return 0;
  }
  c.xp += Math.max(0, Math.floor(amount));
  while (c.level < MAX_SHADE_LEVEL && c.xp >= shadeXpNeeded(c.level)) {
    c.xp -= shadeXpNeeded(c.level);
    c.level++;
    gained++;
  }
  if (c.level >= MAX_SHADE_LEVEL) c.xp = 0;
  return gained;
}

/** Damage per hit: the monster's damage x (0.5 + 0.07 x level); the Stone Imp hits 50% harder. */
export function shadeDamage(monsterDamage: number, level: number, monsterId: string): number {
  const heavy = shadeKind(monsterId).perk === 'heavy' ? PERKS.heavy : 1;
  return Math.max(1, Math.round(monsterDamage * (0.5 + 0.07 * level) * heavy));
}

/** Move speed multiplier: the quick kinds move 25% faster. */
export const shadeSpeed = (monsterId: string): number => (shadeKind(monsterId).perk === 'quick' ? PERKS.quickSpeed : 1);

/**
 * Which of a floor's normal monsters (by index, in spawn order) are elites. Half the floors get one;
 * the tower's Elite modifier makes it certain and adds a second. From the floor's seed, so it replays.
 */
export function eliteSpawns(seed: number, normalCount: number, eliteMod: boolean): number[] {
  const rng = new Rng((seed ^ 0x3e117e) >>> 0 || 1);
  const roll = rng.chance(ELITE.chance);
  const count = Math.min(normalCount, eliteMod ? 2 : roll ? 1 : 0);
  const pool = Array.from({ length: normalCount }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!);
  return out.sort((a, b) => a - b);
}

export const roster = (s: Readonly<GameState>): readonly Companion[] => s.companions ?? [];
export const rosterFull = (s: Readonly<GameState>): boolean => roster(s).length >= ROSTER_CAP;

/** Set a shade active or resting. Returns a refusal reason, or null when done. */
export function setShadeActive(s: GameState, id: string, on: boolean): string | null {
  if (!roster(s).some((c) => c.id === id)) return 'Unknown shade.';
  const active = (s.activeShades ??= []);
  if (!on) {
    s.activeShades = active.filter((a) => a !== id);
    return null;
  }
  if (active.includes(id)) return null;
  if (active.length >= shadeSlots(s.player.rank)) return 'All shade slots are in use.';
  active.push(id);
  return null;
}

/** Let a shade go for good. */
export function releaseShade(s: GameState, id: string): boolean {
  if (!roster(s).some((c) => c.id === id)) return false;
  s.companions = roster(s).filter((c) => c.id !== id);
  s.activeShades = (s.activeShades ?? []).filter((a) => a !== id);
  return true;
}

/** Drop active shades past the slot count (an imported save, or a lower rank). Returns how many. */
export function trimActiveShades(s: GameState): number {
  const active = s.activeShades ?? [];
  const slots = shadeSlots(s.player.rank);
  if (active.length <= slots) return 0;
  s.activeShades = active.slice(0, slots);
  return active.length - slots;
}
