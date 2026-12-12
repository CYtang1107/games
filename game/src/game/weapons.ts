import type { WeaponKind } from '../data/gear';

/**
 * How each weapon type attacks: tap and hold specs, hit shapes, charge and auto-aim.
 * Pure rules with plain {x, y} points, so they can be tested without Phaser. Distances are pixels.
 */

export type AttackKind = WeaponKind | 'none';

/** A press held this long becomes a charge; shorter is a tap. */
export const HOLD_START_MS = 250;

export interface Vec { x: number; y: number }

export type Shape =
  | { kind: 'arc'; reach: number; arcDeg: number }
  | { kind: 'line'; reach: number; width: number }
  | { kind: 'circle'; ahead: number; radius: number };

export interface TapSpec {
  shape: Shape;
  cooldownMs: number;
  mult: number;
  /** Strikes per tap (the dagger stabs twice), `gapMs` apart. */
  hits?: number;
  gapMs?: number;
  critBonus?: number;
  knockback?: number;
}

export type HoldSpec =
  | { kind: 'dash'; chargeMs: number; distance: number; width: number; mult: number }
  | { kind: 'knives'; chargeMs: number; count: number; spreadDeg: number; range: number; mult: number }
  | { kind: 'spin'; chargeMs: number; radius: number; tickMs: number; mult: number; maxMs: number; dizzyMs: number; speed: number }
  | { kind: 'thrust'; chargeMs: number; reach: number; width: number; mult: number; knockback: number }
  | { kind: 'slam'; chargeMs: number; minMs: number; radius: [number, number]; mult: [number, number]; knockback: number; stunMs: number }
  | { kind: 'shot'; chargeMs: number; range: [number, number]; mult: [number, number]; pierceAtFull: number };

export interface WeaponSpec {
  tap: TapSpec;
  hold: HoldSpec | null;
  ranged?: { range: number; coneDeg: number; speed: number };
}

export const WEAPONS: Record<AttackKind, WeaponSpec> = {
  none: { tap: { shape: { kind: 'arc', reach: 18, arcDeg: 90 }, cooldownMs: 450, mult: 1 }, hold: null },
  sword: {
    tap: { shape: { kind: 'arc', reach: 26, arcDeg: 110 }, cooldownMs: 450, mult: 1 },
    hold: { kind: 'dash', chargeMs: 600, distance: 48, width: 14, mult: 1.6 },
  },
  dagger: {
    tap: { shape: { kind: 'line', reach: 18, width: 10 }, cooldownMs: 300, mult: 0.6, hits: 2, gapMs: 120, critBonus: 0.1 },
    hold: { kind: 'knives', chargeMs: 500, count: 3, spreadDeg: 15, range: 90, mult: 0.8 },
  },
  axe: {
    tap: { shape: { kind: 'arc', reach: 26, arcDeg: 150 }, cooldownMs: 650, mult: 1.4 },
    hold: { kind: 'spin', chargeMs: 500, radius: 26, tickMs: 250, mult: 0.6, maxMs: 3000, dizzyMs: 500, speed: 0.5 },
  },
  spear: {
    tap: { shape: { kind: 'line', reach: 36, width: 10 }, cooldownMs: 550, mult: 1.1 },
    hold: { kind: 'thrust', chargeMs: 700, reach: 56, width: 12, mult: 1.8, knockback: 4 },
  },
  hammer: {
    tap: { shape: { kind: 'circle', ahead: 16, radius: 16 }, cooldownMs: 800, mult: 1.8, knockback: 2 },
    hold: { kind: 'slam', chargeMs: 1200, minMs: 400, radius: [20, 40], mult: [1.5, 2.5], knockback: 5, stunMs: 600 },
  },
  bow: {
    tap: { shape: { kind: 'line', reach: 140, width: 6 }, cooldownMs: 500, mult: 0.9 },
    hold: { kind: 'shot', chargeMs: 1000, range: [140, 170], mult: [0.9, 2.2], pierceAtFull: 3 },
    ranged: { range: 140, coneDeg: 70, speed: 260 },
  },
};

/** Knife and arrow flight speeds for projectiles without a `ranged` spec. */
export const KNIFE_SPEED = 220;

const DEG = Math.PI / 180;

/** Is the target inside a cone `arcDeg` wide and `reach` long? A target overlapping the origin always is. */
export function inArc(origin: Vec, facing: Vec, target: Vec, targetRadius: number, reach: number, arcDeg: number): boolean {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const d = Math.hypot(dx, dy);
  if (d > reach + targetRadius) return false;
  if (d <= targetRadius) return true;
  const cos = (dx * facing.x + dy * facing.y) / d;
  return cos >= Math.cos((arcDeg / 2) * DEG) - 1e-9;
}

/** Is the target inside a strip `width` wide running `reach` ahead of the origin? */
export function inLine(origin: Vec, facing: Vec, target: Vec, targetRadius: number, reach: number, width: number): boolean {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const along = dx * facing.x + dy * facing.y;
  const side = Math.abs(dx * facing.y - dy * facing.x);
  return along >= -targetRadius && along <= reach + targetRadius && side <= width / 2 + targetRadius;
}

export function inCircle(center: Vec, target: Vec, targetRadius: number, radius: number): boolean {
  return Math.hypot(target.x - center.x, target.y - center.y) <= radius + targetRadius;
}

/** Does a tap shape from `origin` along `facing` reach the target? */
export function inShape(shape: Shape, origin: Vec, facing: Vec, target: Vec, targetRadius: number): boolean {
  switch (shape.kind) {
    case 'arc': return inArc(origin, facing, target, targetRadius, shape.reach, shape.arcDeg);
    case 'line': return inLine(origin, facing, target, targetRadius, shape.reach, shape.width);
    case 'circle': return inCircle(
      { x: origin.x + facing.x * shape.ahead, y: origin.y + facing.y * shape.ahead }, target, targetRadius, shape.radius,
    );
  }
}

/** 0 until the hold starts, then rising to 1 over `chargeMs`. */
export function chargeFraction(heldMs: number, chargeMs: number): number {
  if (chargeMs <= 0) return heldMs >= HOLD_START_MS ? 1 : 0;
  return Math.max(0, Math.min(1, (heldMs - HOLD_START_MS) / chargeMs));
}

export function lerpCharge([a, b]: readonly [number, number], f: number): number {
  return a + (b - a) * f;
}

/** The hammer needs a minimum hold before it can slam. */
export function hammerReady(heldMs: number, spec: { minMs: number }): boolean {
  return heldMs - HOLD_START_MS >= spec.minMs;
}

/** The nearest target in the cone ahead, else the nearest in range, else null. */
export function autoAim<T extends Vec>(origin: Vec, facing: Vec, targets: readonly T[], range: number, coneDeg: number): T | null {
  let inCone: T | null = null;
  let inConeD = Infinity;
  let any: T | null = null;
  let anyD = Infinity;
  const minCos = Math.cos((coneDeg / 2) * DEG);
  for (const t of targets) {
    const dx = t.x - origin.x;
    const dy = t.y - origin.y;
    const d = Math.hypot(dx, dy);
    if (d > range) continue;
    if (d < anyD) {
      any = t;
      anyD = d;
    }
    const cos = d === 0 ? 1 : (dx * facing.x + dy * facing.y) / d;
    if (cos >= minCos - 1e-9 && d < inConeD) {
      inCone = t;
      inConeD = d;
    }
  }
  return inCone ?? any;
}

/** `count` unit vectors spread evenly from -spreadDeg to +spreadDeg around the facing. */
export function fanDirections(facing: Vec, count: number, spreadDeg: number): Vec[] {
  if (count <= 1) return [facing];
  const base = Math.atan2(facing.y, facing.x);
  return Array.from({ length: count }, (_, i) => {
    const a = base + (-spreadDeg + (2 * spreadDeg * i) / (count - 1)) * DEG;
    return { x: Math.cos(a), y: Math.sin(a) };
  });
}
