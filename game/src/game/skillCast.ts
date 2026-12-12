import { skillStats } from '../core/skills/stats';
import type { Skill, SkillAction } from '../core/types';

export type CastShape = 'arc' | 'line' | 'circle' | 'aura' | 'trap';

/** What a cast does, in pixels and milliseconds. The scene turns it into hits. */
export interface CastPlan {
  shape: CastShape;
  /** Damage per hit (per tick for an aura). */
  damage: number;
  /** Arc, circle and aura radius; line half-width; trap trigger radius. */
  radius: number;
  /** Arc centre distance, dash length, or how far ahead a trap is placed. */
  reach: number;
  /** How long an aura or trap lasts; 0 for instant shapes. */
  durationMs: number;
  /** Frost: how long hit monsters are slowed. */
  slowMs: number;
  /** Tide: extra knockback in px. */
  knockback: number;
  /** Shadow: damage multiplier against monsters that had not noticed the player. */
  unawareBonus: number;
  /** Chain: also hits the nearest other monster for half damage. */
  chain: boolean;
  cooldownMs: number;
}

const SHAPE: Record<SkillAction, { shape: CastShape; radius: number; reach: number; durationMs: number }> = {
  Strike: { shape: 'arc', radius: 20, reach: 18, durationMs: 0 },
  Dash: { shape: 'line', radius: 12, reach: 80, durationMs: 0 },
  Burst: { shape: 'circle', radius: 48, reach: 0, durationMs: 0 },
  Aura: { shape: 'aura', radius: 40, reach: 0, durationMs: 5000 },
  Trap: { shape: 'trap', radius: 14, reach: 16, durationMs: 15000 },
};

export function castPlan(skill: Skill, attack: number): CastPlan {
  const { power, cooldownMs } = skillStats(skill);
  const base = SHAPE[skill.action];
  let { radius, reach, durationMs } = base;
  // Auras tick every second, so they use skill power alone; other shapes add half the player's attack.
  let damage = base.shape === 'aura' ? power : power + Math.round(attack * 0.5);
  if (skill.element === 'Stone') damage = Math.round(damage * 1.25);
  if (skill.modifier === 'Piercing') {
    radius = Math.round(radius * 1.3);
    reach = Math.round(reach * 1.3);
  }
  if (skill.modifier === 'Lingering') durationMs *= 2;
  return {
    shape: base.shape, damage, radius, reach, durationMs,
    slowMs: skill.element === 'Frost' ? 2000 : 0,
    knockback: skill.element === 'Tide' ? 10 : 0,
    unawareBonus: skill.element === 'Shadow' ? 1.5 : 1,
    chain: skill.modifier === 'Chain',
    cooldownMs,
  };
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
