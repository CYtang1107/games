import { skillStats } from '../core/skills/stats';
import type { Skill, SkillAction } from '../core/types';
import type { WeaponKind } from '../data/gear';
import { SKILL_WEAPON } from '../data/skillParts';

type Pt = { x: number; y: number };

export type CastShape = 'arc' | 'line' | 'circle' | 'aura' | 'trap'
  | 'dashStrike' | 'bladeStorm' | 'shadowStep' | 'knifeFan' | 'whirlwind' | 'cleaver'
  | 'lance' | 'impale' | 'quake' | 'leap' | 'volley' | 'rain';

/** What a cast does, in pixels and milliseconds. The scene turns it into hits. */
export interface CastPlan {
  shape: CastShape;
  /** Damage per hit (per tick for an aura, whirlwind or rain). */
  damage: number;
  /** Arc, circle and aura radius; line half-width; trap trigger radius; rain circle. */
  radius: number;
  /** Arc centre distance, dash length, projectile range, leap length, or how far ahead a trap is placed. */
  reach: number;
  /** How long an aura, trap, whirlwind or rain lasts; 0 for instant shapes. */
  durationMs: number;
  /** Frost: how long hit monsters are slowed. */
  slowMs: number;
  /** Tide and Stone: extra knockback in px. */
  knockback: number;
  /** Shadow: damage multiplier against monsters that had not noticed the player. */
  unawareBonus: number;
  /** Chain: also hits the nearest other monster for half damage. */
  chain: boolean;
  cooldownMs: number;
  /** How long hit monsters are stunned (Impale, Quake, Meteor Leap). */
  stunMs: number;
  /** Projectiles or slashes (Volley, Fan of Knives, Blade Storm). */
  count: number;
  /** Half the fan angle in degrees (Volley). */
  spreadDeg: number;
  /** Time between ticks (Whirlwind, Rain of Arrows). */
  tickMs: number;
  /** Px each tick pulls monsters toward the player (Whirlwind). */
  pull: number;
  /** The weapon kind of a signature move, else null. */
  weapon: WeaponKind | null;
  /** True when that weapon kind is equipped: +30% damage. */
  affinity: boolean;
}

interface ShapeDef {
  shape: CastShape; radius: number; reach: number; durationMs: number;
  stunMs?: number; count?: number; spreadDeg?: number; tickMs?: number; pull?: number;
}

const SHAPE: Record<SkillAction, ShapeDef> = {
  Strike: { shape: 'arc', radius: 20, reach: 18, durationMs: 0 },
  Dash: { shape: 'line', radius: 12, reach: 80, durationMs: 0 },
  Burst: { shape: 'circle', radius: 48, reach: 0, durationMs: 0 },
  Aura: { shape: 'aura', radius: 40, reach: 0, durationMs: 5000 },
  Trap: { shape: 'trap', radius: 14, reach: 16, durationMs: 15000 },
  'Dash Strike': { shape: 'dashStrike', radius: 14, reach: 72, durationMs: 0 },
  'Blade Storm': { shape: 'bladeStorm', radius: 38, reach: 20, durationMs: 0, count: 8 },
  'Shadow Step': { shape: 'shadowStep', radius: 12, reach: 96, durationMs: 0 },
  'Fan of Knives': { shape: 'knifeFan', radius: 4, reach: 110, durationMs: 0, count: 12 },
  Whirlwind: { shape: 'whirlwind', radius: 34, reach: 0, durationMs: 2000, tickMs: 250, pull: 5 },
  'Cleaver Throw': { shape: 'cleaver', radius: 8, reach: 100, durationMs: 0 },
  Lance: { shape: 'lance', radius: 8, reach: 150, durationMs: 0 },
  Impale: { shape: 'impale', radius: 8, reach: 64, durationMs: 0, stunMs: 1500 },
  Quake: { shape: 'quake', radius: 56, reach: 0, durationMs: 0, stunMs: 1000 },
  'Meteor Leap': { shape: 'leap', radius: 36, reach: 48, durationMs: 0, stunMs: 600 },
  Volley: { shape: 'volley', radius: 4, reach: 150, durationMs: 0, count: 5, spreadDeg: 24 },
  'Rain of Arrows': { shape: 'rain', radius: 32, reach: 140, durationMs: 1500, tickMs: 250 },
};

/** Shapes that hit again and again: their damage is per tick. */
const TICKING: readonly CastShape[] = ['whirlwind', 'rain'];

/** The plan for casting `skill` with this player attack while holding `held` (null: bare hands). */
export function castPlan(skill: Skill, attack: number, held: WeaponKind | null = null): CastPlan {
  const { power, cooldownMs } = skillStats(skill);
  const base = SHAPE[skill.action];
  let { radius, reach, durationMs } = base;
  let stunMs = base.stunMs ?? 0;
  // Auras tick every second, so they use skill power alone; ticking weapon moves add a quarter of attack,
  // and other shapes add half the player's attack.
  let damage = base.shape === 'aura' ? power
    : TICKING.includes(base.shape) ? power + Math.round(attack * 0.25)
    : power + Math.round(attack * 0.5);
  if (skill.element === 'Stone') damage = Math.round(damage * 1.25);
  if (skill.modifier === 'Piercing') {
    radius = Math.round(radius * 1.3);
    reach = Math.round(reach * 1.3);
  }
  if (skill.modifier === 'Lingering') {
    durationMs *= 2;
    stunMs = Math.round(stunMs * 1.5);
  }
  const weapon = SKILL_WEAPON[skill.action] ?? null;
  const affinity = weapon !== null && weapon === held;
  if (affinity) damage = Math.round(damage * 1.3);
  return {
    shape: base.shape, damage, radius, reach, durationMs,
    slowMs: skill.element === 'Frost' ? 2000 : 0,
    knockback: skill.element === 'Tide' ? 10 : skill.element === 'Stone' ? 8 : 0,
    unawareBonus: skill.element === 'Shadow' ? 1.5 : 1,
    chain: skill.modifier === 'Chain',
    cooldownMs,
    stunMs,
    count: base.count ?? 1,
    spreadDeg: base.spreadDeg ?? 0,
    tickMs: base.tickMs ?? 0,
    pull: base.pull ?? 0,
    weapon,
    affinity,
  };
}

/** How hard a hit feels: hit-stop and screen shake grow with damage. */
export function impactFeel(damage: number): { hitStopMs: number; shake: 'none' | 'light' | 'strong' } {
  return {
    hitStopMs: Math.min(90, Math.round(15 + damage * 0.8)),
    shake: damage >= 50 ? 'strong' : damage >= 25 ? 'light' : 'none',
  };
}

/** Where a blink lands: `gap` px past the target, on the side away from `from`. */
export function behindPoint(from: Pt, target: Pt, gap: number): Pt {
  const d = Math.hypot(target.x - from.x, target.y - from.y);
  const ux = d > 0 ? (target.x - from.x) / d : 1;
  const uy = d > 0 ? (target.y - from.y) / d : 0;
  return { x: target.x + ux * gap, y: target.y + uy * gap };
}

/** One pull step toward `centre`: at most `step` px, never closer than `keep` px. */
export function pullStep(p: Pt, centre: Pt, step: number, keep: number): Pt {
  const d = Math.hypot(p.x - centre.x, p.y - centre.y);
  if (d <= keep) return { x: p.x, y: p.y };
  const move = Math.min(step, d - keep);
  return { x: p.x + ((centre.x - p.x) / d) * move, y: p.y + ((centre.y - p.y) / d) * move };
}

/** A projectile's texture follows the held weapon: arrows need a bow, knives a dagger, a thrown axe an axe. */
export function shotLook(action: SkillAction, held: WeaponKind | null): string {
  const own = SKILL_WEAPON[action];
  if (own !== held) return 'fx_bolt';
  return own === 'bow' ? 'fx_arrow' : own === 'dagger' ? 'fx_knife' : own === 'axe' ? 'fx_axe' : 'fx_bolt';
}

/** `count` unit vectors spread evenly around a full circle, the first pointing right. */
export function circleDirections(count: number): Pt[] {
  return Array.from({ length: count }, (_, i) => ({ x: Math.cos((i * 2 * Math.PI) / count), y: Math.sin((i * 2 * Math.PI) / count) }));
}

/** When each skill can be cast again, in game time. */
export class Cooldowns {
  private readyAt = new Map<string, number>();

  ready(id: string, now: number): boolean {
    return (this.readyAt.get(id) ?? 0) <= now;
  }

  start(id: string, now: number, ms: number): void {
    this.readyAt.set(id, now + ms);
  }

  remaining(id: string, now: number): number {
    return Math.max(0, (this.readyAt.get(id) ?? 0) - now);
  }
}

/** Distance from point (px, py) to the segment from (ax, ay) to (bx, by). */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Initials of a multi-word name ("Lingering Tide Burst" → "LTB"), or the first three letters of one word. */
export function skillShort(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return words.length > 1 ? words.map((w) => w[0]!.toUpperCase()).join('').slice(0, 3) : name.slice(0, 3);
}
