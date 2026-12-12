import { describe, expect, it } from 'vitest';
import { WEAPON_KINDS } from '../../src/data/gear';
import {
  autoAim, chargeFraction, fanDirections, hammerReady, HOLD_START_MS, inArc, inCircle, inLine, inShape, lerpCharge, WEAPONS,
} from '../../src/game/weapons';

const O = { x: 0, y: 0 };
const RIGHT = { x: 1, y: 0 };
const at = (deg: number, d: number) => ({ x: Math.cos((deg * Math.PI) / 180) * d, y: Math.sin((deg * Math.PI) / 180) * d });

describe('inArc', () => {
  it('hits straight ahead within reach, not behind', () => {
    expect(inArc(O, RIGHT, { x: 20, y: 0 }, 0, 26, 110)).toBe(true);
    expect(inArc(O, RIGHT, { x: -20, y: 0 }, 0, 26, 110)).toBe(false);
    expect(inArc(O, RIGHT, { x: 30, y: 0 }, 0, 26, 110)).toBe(false);
  });
  it('hits at 60 degrees for a 150 degree arc but not a 90 degree arc', () => {
    expect(inArc(O, RIGHT, at(60, 20), 0, 26, 150)).toBe(true);
    expect(inArc(O, RIGHT, at(60, 20), 0, 26, 90)).toBe(false);
    expect(inArc(O, RIGHT, at(-60, 20), 0, 26, 150)).toBe(true);
  });
  it('counts the target radius', () => {
    expect(inArc(O, RIGHT, { x: 29, y: 0 }, 0, 26, 110)).toBe(false);
    expect(inArc(O, RIGHT, { x: 29, y: 0 }, 4, 26, 110)).toBe(true);
    // A target overlapping the attacker is always hit, whatever the angle.
    expect(inArc(O, RIGHT, { x: -3, y: 0 }, 6, 26, 110)).toBe(true);
  });
});

describe('inLine', () => {
  it('hits along the facing within reach and half-width', () => {
    expect(inLine(O, RIGHT, { x: 30, y: 4 }, 0, 36, 10)).toBe(true);
    expect(inLine(O, { x: 0, y: 1 }, { x: 2, y: 30 }, 0, 36, 10)).toBe(true);
  });
  it('misses beyond reach, to the side or behind', () => {
    expect(inLine(O, RIGHT, { x: 40, y: 0 }, 0, 36, 10)).toBe(false);
    expect(inLine(O, RIGHT, { x: 20, y: 8 }, 0, 36, 10)).toBe(false);
    expect(inLine(O, RIGHT, { x: -10, y: 0 }, 0, 36, 10)).toBe(false);
  });
  it('counts the target radius', () => {
    expect(inLine(O, RIGHT, { x: 20, y: 8 }, 4, 36, 10)).toBe(true);
    expect(inLine(O, RIGHT, { x: 39, y: 0 }, 4, 36, 10)).toBe(true);
  });
});

describe('inCircle', () => {
  it('hits within radius plus the target radius', () => {
    expect(inCircle({ x: 16, y: 0 }, { x: 30, y: 0 }, 0, 16)).toBe(true);
    expect(inCircle({ x: 16, y: 0 }, { x: 36, y: 0 }, 0, 16)).toBe(false);
    expect(inCircle({ x: 16, y: 0 }, { x: 36, y: 0 }, 6, 16)).toBe(true);
  });
});

describe('inShape', () => {
  it('places the hammer circle ahead of the attacker', () => {
    const smash = WEAPONS.hammer.tap.shape;
    expect(inShape(smash, O, RIGHT, { x: 28, y: 0 }, 0)).toBe(true);
    expect(inShape(smash, O, RIGHT, { x: -10, y: 0 }, 0)).toBe(false);
    expect(inShape(WEAPONS.spear.tap.shape, O, RIGHT, { x: 34, y: 0 }, 0)).toBe(true);
    expect(inShape(WEAPONS.sword.tap.shape, O, RIGHT, { x: 34, y: 0 }, 0)).toBe(false);
  });
});

describe('charge', () => {
  it('is 0 before the hold starts, reaches 1 after the charge time and clamps', () => {
    expect(chargeFraction(0, 600)).toBe(0);
    expect(chargeFraction(HOLD_START_MS, 600)).toBe(0);
    expect(chargeFraction(HOLD_START_MS + 300, 600)).toBeCloseTo(0.5);
    expect(chargeFraction(HOLD_START_MS + 600, 600)).toBe(1);
    expect(chargeFraction(HOLD_START_MS + 5000, 600)).toBe(1);
  });
  it('lerps the hammer radius and the bow multiplier', () => {
    const slam = WEAPONS.hammer.hold;
    const shot = WEAPONS.bow.hold;
    if (slam?.kind !== 'slam' || shot?.kind !== 'shot') throw new Error('wrong hold kinds');
    expect(lerpCharge(slam.radius, 0)).toBe(20);
    expect(lerpCharge(slam.radius, 1)).toBe(40);
    expect(lerpCharge(slam.radius, 0.5)).toBe(30);
    expect(lerpCharge(shot.mult, 0)).toBeCloseTo(0.9);
    expect(lerpCharge(shot.mult, 1)).toBeCloseTo(2.2);
  });
  it('lets the hammer slam once it has been held long enough', () => {
    const slam = WEAPONS.hammer.hold;
    if (slam?.kind !== 'slam') throw new Error('wrong hold kind');
    expect(hammerReady(HOLD_START_MS + 399, slam)).toBe(false);
    expect(hammerReady(HOLD_START_MS + 400, slam)).toBe(true);
  });
});

describe('autoAim', () => {
  it('prefers the nearest target in the cone over a nearer one outside it', () => {
    const inCone = { x: 100, y: 10 };
    const behind = { x: -30, y: 0 };
    expect(autoAim(O, RIGHT, [behind, inCone], 140, 70)).toBe(inCone);
  });
  it('picks the nearest of several in the cone', () => {
    const far = { x: 120, y: 0 };
    const near = { x: 60, y: 5 };
    expect(autoAim(O, RIGHT, [far, near], 140, 70)).toBe(near);
  });
  it('falls back to the nearest within range, else null', () => {
    const behind = { x: -30, y: 0 };
    const side = { x: 0, y: 50 };
    expect(autoAim(O, RIGHT, [side, behind], 140, 70)).toBe(behind);
    expect(autoAim(O, RIGHT, [{ x: 200, y: 0 }], 140, 70)).toBeNull();
    expect(autoAim(O, RIGHT, [], 140, 70)).toBeNull();
  });
});

describe('fanDirections', () => {
  it('spreads count unit vectors evenly around the facing', () => {
    const dirs = fanDirections(RIGHT, 3, 15);
    expect(dirs).toHaveLength(3);
    const angles = dirs.map((d) => (Math.atan2(d.y, d.x) * 180) / Math.PI);
    expect(angles[0]).toBeCloseTo(-15);
    expect(angles[1]).toBeCloseTo(0);
    expect(angles[2]).toBeCloseTo(15);
    for (const d of dirs) expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
    expect(fanDirections(RIGHT, 1, 15)).toEqual([RIGHT]);
  });
});

describe('WEAPONS', () => {
  it('has a spec for every weapon kind and bare hands', () => {
    for (const k of [...WEAPON_KINDS, 'none' as const]) expect(WEAPONS[k], k).toBeDefined();
    expect(WEAPONS.none.hold).toBeNull();
    expect(WEAPONS.bow.ranged).toBeDefined();
  });
});
