import { describe, expect, it } from 'vitest';
import { levelForUses, skillStats } from '../../../src/core/skills/stats';
import type { Skill } from '../../../src/core/types';

const skill = (over: Partial<Skill>): Skill => ({
  id: 's1', name: 'Test', source: 'generated', action: 'Strike', element: 'none', modifier: null, uses: 0, level: 1, ...over,
});

describe('skillStats', () => {
  it('uses the action base values at level 1', () => {
    expect(skillStats(skill({}))).toEqual({ power: 20, cooldownMs: 4000 });
  });

  it('adds 10% power and 3% shorter cooldown per level', () => {
    expect(skillStats(skill({ level: 3 }))).toEqual({ power: 24, cooldownMs: 3760 });
  });

  it('Quick cuts the cooldown by a quarter', () => {
    expect(skillStats(skill({ modifier: 'Quick' })).cooldownMs).toBe(3000);
  });
});

describe('levelForUses', () => {
  it('gains a level every 25 uses and caps at 10', () => {
    expect(levelForUses(0)).toBe(1);
    expect(levelForUses(24)).toBe(1);
    expect(levelForUses(25)).toBe(2);
    expect(levelForUses(10_000)).toBe(10);
  });
});
