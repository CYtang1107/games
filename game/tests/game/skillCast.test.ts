import { describe, expect, it } from 'vitest';
import type { Skill } from '../../src/core/types';
import { behindPoint, castPlan, circleDirections, Cooldowns, distToSegment, impactFeel, pullStep, shotLook, skillShort } from '../../src/game/skillCast';

const skill = (over: Partial<Skill>): Skill => ({
  id: 's1', name: 'Strike', source: 'generated', action: 'Strike', element: 'none', modifier: null, uses: 0, level: 1, ...over,
});

describe('castPlan', () => {
  it('turns each action into a shape with base numbers', () => {
    expect(castPlan(skill({}), 20)).toMatchObject({ shape: 'arc', damage: 30, radius: 20, reach: 18, durationMs: 0, cooldownMs: 4000 });
    expect(castPlan(skill({ action: 'Dash' }), 20)).toMatchObject({ shape: 'line', damage: 20, reach: 80 });
    expect(castPlan(skill({ action: 'Burst' }), 20)).toMatchObject({ shape: 'circle', damage: 40, radius: 48 });
    expect(castPlan(skill({ action: 'Aura' }), 20)).toMatchObject({ shape: 'aura', damage: 8, radius: 40, durationMs: 5000 });
    expect(castPlan(skill({ action: 'Trap' }), 20)).toMatchObject({ shape: 'trap', damage: 35, radius: 14, durationMs: 15000 });
  });

  it('applies elements and modifiers', () => {
    expect(castPlan(skill({ element: 'Stone' }), 20).damage).toBe(38);
    expect(castPlan(skill({ element: 'Frost' }), 20).slowMs).toBe(2000);
    expect(castPlan(skill({ element: 'Tide' }), 20).knockback).toBe(10);
    expect(castPlan(skill({ element: 'Shadow' }), 20).unawareBonus).toBe(1.5);
    expect(castPlan(skill({ modifier: 'Chain' }), 20).chain).toBe(true);
    expect(castPlan(skill({ modifier: 'Quick' }), 20).cooldownMs).toBe(3000);
    expect(castPlan(skill({ action: 'Aura', modifier: 'Lingering' }), 20).durationMs).toBe(10000);
    expect(castPlan(skill({ modifier: 'Piercing' }), 20)).toMatchObject({ radius: 26, reach: 23 });
  });

  it('gets stronger with skill level', () => {
    expect(castPlan(skill({ level: 3 }), 20).damage).toBeGreaterThan(castPlan(skill({ level: 1 }), 20).damage);
  });
});

describe('Cooldowns', () => {
  it('tracks when each skill is ready again', () => {
    const c = new Cooldowns();
    expect(c.ready('a', 0)).toBe(true);
    c.start('a', 1000, 4000);
    expect(c.ready('a', 4999)).toBe(false);
    expect(c.remaining('a', 3000)).toBe(2000);
    expect(c.ready('a', 5000)).toBe(true);
    expect(c.remaining('b', 0)).toBe(0);
  });
});

describe('distToSegment', () => {
  it('measures the distance from a point to a line segment', () => {
    expect(distToSegment(5, 3, 0, 0, 10, 0)).toBe(3);
    expect(distToSegment(-4, 3, 0, 0, 10, 0)).toBe(5);
    expect(distToSegment(2, 2, 1, 1, 1, 1)).toBeCloseTo(Math.SQRT2);
  });
});

describe('skillShort', () => {
  it('makes a short hotkey label from the skill name', () => {
    expect(skillShort('Lingering Tide Burst')).toBe('LTB');
    expect(skillShort('Untouched')).toBe('Unt');
  });
});

describe('weapon skills', () => {
  const shapes: [Skill['action'], string][] = [
    ['Dash Strike', 'dashStrike'], ['Blade Storm', 'bladeStorm'], ['Shadow Step', 'shadowStep'], ['Fan of Knives', 'knifeFan'],
    ['Whirlwind', 'whirlwind'], ['Cleaver Throw', 'cleaver'], ['Lance', 'lance'], ['Impale', 'impale'],
    ['Quake', 'quake'], ['Meteor Leap', 'leap'], ['Volley', 'volley'], ['Rain of Arrows', 'rain'],
  ];
  it.each(shapes)('%s has its own shape', (action, shape) => {
    expect(castPlan(skill({ action }), 20).shape).toBe(shape);
  });

  it('fires the right number of projectiles and stuns where it should', () => {
    expect(castPlan(skill({ action: 'Volley' }), 20)).toMatchObject({ count: 5 });
    expect(castPlan(skill({ action: 'Fan of Knives' }), 20)).toMatchObject({ count: 12 });
    expect(castPlan(skill({ action: 'Blade Storm' }), 20)).toMatchObject({ count: 8 });
    expect(castPlan(skill({ action: 'Impale' }), 20).stunMs).toBe(1500);
    expect(castPlan(skill({ action: 'Quake' }), 20).stunMs).toBeGreaterThan(0);
    expect(castPlan(skill({ action: 'Whirlwind' }), 20)).toMatchObject({ durationMs: 2000, pull: 5 });
    expect(castPlan(skill({ action: 'Rain of Arrows' }), 20).durationMs).toBe(1500);
  });

  it('hits 30% harder with its own weapon kind equipped', () => {
    const lance = skill({ action: 'Lance' });
    const plain = castPlan(lance, 20, 'sword');
    const matched = castPlan(lance, 20, 'spear');
    expect(plain.affinity).toBe(false);
    expect(matched.affinity).toBe(true);
    expect(matched.weapon).toBe('spear');
    expect(matched.damage).toBe(Math.round(plain.damage * 1.3));
    expect(castPlan(skill({}), 20, 'spear').affinity).toBe(false);
  });

  it('scales with level, Lingering lengthens fields and stuns, Stone pushes harder', () => {
    expect(castPlan(skill({ action: 'Quake', level: 5 }), 20).damage).toBeGreaterThan(castPlan(skill({ action: 'Quake' }), 20).damage);
    expect(castPlan(skill({ action: 'Quake', level: 5 }), 20).cooldownMs).toBeLessThan(castPlan(skill({ action: 'Quake' }), 20).cooldownMs);
    expect(castPlan(skill({ action: 'Whirlwind', modifier: 'Lingering' }), 20).durationMs).toBe(4000);
    expect(castPlan(skill({ action: 'Impale', modifier: 'Lingering' }), 20).stunMs).toBe(2250);
    expect(castPlan(skill({ action: 'Quake', element: 'Stone' }), 20).knockback).toBeGreaterThan(0);
  });
});

describe('cast helpers', () => {
  it('scales hit-stop and shake with damage, within limits', () => {
    expect(impactFeel(10).hitStopMs).toBeLessThan(impactFeel(40).hitStopMs);
    expect(impactFeel(1000).hitStopMs).toBeLessThanOrEqual(90);
    expect(impactFeel(10).shake).toBe('none');
    expect(impactFeel(30).shake).toBe('light');
    expect(impactFeel(60).shake).toBe('strong');
  });

  it('puts the blink point on the far side of the target', () => {
    expect(behindPoint({ x: 0, y: 0 }, { x: 50, y: 0 }, 12)).toEqual({ x: 62, y: 0 });
    const p = behindPoint({ x: 10, y: 10 }, { x: 10, y: 10 }, 5);
    expect(Math.hypot(p.x - 10, p.y - 10)).toBeCloseTo(5);
  });

  it('pulls toward a centre without overshooting', () => {
    expect(pullStep({ x: 40, y: 0 }, { x: 0, y: 0 }, 5, 10)).toEqual({ x: 35, y: 0 });
    expect(pullStep({ x: 12, y: 0 }, { x: 0, y: 0 }, 5, 10)).toEqual({ x: 10, y: 0 });
    expect(pullStep({ x: 8, y: 0 }, { x: 0, y: 0 }, 5, 10)).toEqual({ x: 8, y: 0 });
  });

  it('shows the held weapon: arrows only with a bow, knives only with a dagger', () => {
    expect(shotLook('Volley', 'bow')).toBe('fx_arrow');
    expect(shotLook('Volley', 'sword')).toBe('fx_bolt');
    expect(shotLook('Rain of Arrows', null)).toBe('fx_bolt');
    expect(shotLook('Fan of Knives', 'dagger')).toBe('fx_knife');
    expect(shotLook('Fan of Knives', 'bow')).toBe('fx_bolt');
    expect(shotLook('Cleaver Throw', 'axe')).toBe('fx_axe');
    expect(shotLook('Cleaver Throw', 'hammer')).toBe('fx_bolt');
  });

  it('spreads directions evenly around a circle', () => {
    const d = circleDirections(4);
    expect(d).toHaveLength(4);
    expect(d[0]!.x).toBeCloseTo(1);
    expect(d[1]!.y).toBeCloseTo(1);
  });
});
