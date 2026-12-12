import { describe, expect, it } from 'vitest';
import type { Skill } from '../../src/core/types';
import { castPlan, Cooldowns, distToSegment, skillShort } from '../../src/game/skillCast';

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
