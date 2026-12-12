import { describe, expect, it } from 'vitest';
import { candidateSkills, generateSkill, rankTags, skillName } from '../../../src/core/skills/generator';
import { Rng } from '../../../src/core/rng';
import { newGameState } from '../../../src/core/state';
import { SKILL_PARTS } from '../../../src/data/skillParts';
import type { Skill, TagId } from '../../../src/core/types';

function tags(values: Partial<Record<TagId, number>>): Record<TagId, number> {
  return { ...newGameState(1).behaviour.tags, ...values };
}

/** A generated skill with the recipe its built-in name spells ("Piercing Tide Strike"): the recipe is its identity. */
const owned = (name: string): Skill => {
  const [modifier, element, action] = name.split(' ') as [Skill['modifier'], Skill['element'], Skill['action']];
  return { id: 'x', name, source: 'generated', action, element, modifier, uses: 0, level: 1 };
};

describe('rankTags', () => {
  it('sorts by points and breaks ties by tag order', () => {
    expect(rankTags(tags({ water: 50, earth: 20 })).slice(0, 4)).toEqual(['water', 'earth', 'stealth', 'aggression']);
  });
});

describe('skillName', () => {
  it('leaves out the element when it is none', () => {
    expect(skillName({ action: 'Strike', element: 'none', modifier: 'Chain' })).toBe('Chain Strike');
    expect(skillName({ action: 'Burst', element: 'Tide', modifier: 'Lingering' })).toBe('Lingering Tide Burst');
  });
});

describe('candidateSkills', () => {
  it('takes the action from the crossing tag and element/modifier from the next two other tags', () => {
    const c = candidateSkills('stealth', tags({ stealth: 100, water: 50, earth: 20 }), SKILL_PARTS);
    expect(c).toHaveLength(4);
    for (const r of c) {
      expect(['Strike', 'Trap']).toContain(r.action);
      expect(['Tide', 'Frost']).toContain(r.element);
      expect(r.modifier).toBe('Piercing');
    }
  });

  it('uses the strongest OTHER tags when the crossing tag is not the top tag', () => {
    const c = candidateSkills('earth', tags({ earth: 100, water: 400, stealth: 200 }), SKILL_PARTS);
    expect(c).toHaveLength(8);
    for (const r of c) {
      expect(['Burst', 'Trap']).toContain(r.action);
      expect(['Tide', 'Frost']).toContain(r.element);
      expect(['Quick', 'Piercing']).toContain(r.modifier);
    }
  });

  it('falls back to tag order when every tag is zero', () => {
    const c = candidateSkills('water', tags({}), SKILL_PARTS);
    expect(c.length).toBeGreaterThan(0);
    for (const r of c) {
      expect(r.element).toBe('Shadow');
      expect(r.modifier).toBe('Chain');
    }
  });
});

describe('generateSkill', () => {
  const t = tags({ stealth: 100, water: 50, earth: 20 });

  it('is deterministic for a seed', () => {
    const a = generateSkill('stealth', t, [], SKILL_PARTS, new Rng(5));
    const b = generateSkill('stealth', t, [], SKILL_PARTS, new Rng(5));
    expect(a).toEqual(b);
    expect(a.kind).toBe('new');
  });

  it('skips skills the player already owns', () => {
    const own = [owned('Piercing Tide Strike'), owned('Piercing Frost Strike'), owned('Piercing Tide Trap')];
    const out = generateSkill('stealth', t, own, SKILL_PARTS, new Rng(1));
    expect(out).toEqual({ kind: 'new', name: 'Piercing Frost Trap', recipe: { action: 'Trap', element: 'Frost', modifier: 'Piercing' } });
  });

  it('empowers the first candidate when every combination is owned', () => {
    const own = ['Piercing Tide Strike', 'Piercing Frost Strike', 'Piercing Tide Trap', 'Piercing Frost Trap'].map(owned);
    expect(generateSkill('stealth', t, own, SKILL_PARTS, new Rng(1))).toEqual({ kind: 'empower', name: 'Piercing Tide Strike' });
  });
});
