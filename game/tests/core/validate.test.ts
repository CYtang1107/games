import { describe, expect, it } from 'vitest';
import { assertValidData, validateData } from '../../src/core/validate';
import { DATA } from '../../src/data';

describe('validateData', () => {
  it('accepts the bundled data', () => {
    expect(validateData(DATA)).toEqual([]);
  });

  it('reports a recipe that uses an unknown material', () => {
    const bad = { ...DATA, recipes: [{ ...DATA.recipes[0]!, materials: { unobtainium: 1 } }] };
    expect(validateData(bad).join('\n')).toContain('recipe copper_sword: unknown material unobtainium');
  });

  it('reports a recipe for an unknown gear base', () => {
    const bad = { ...DATA, recipes: [{ ...DATA.recipes[0]!, gearBaseId: 'nope' }] };
    expect(validateData(bad).join('\n')).toContain('recipe copper_sword: unknown gear base nope');
  });

  it('reports a playable rank with no boss', () => {
    const bad = { ...DATA, monsters: DATA.monsters.filter((m) => !(m.boss && m.rank === 'D')) };
    expect(validateData(bad).join('\n')).toContain('rank D has no boss');
  });

  it('reports duplicate ids', () => {
    const bad = { ...DATA, affixes: [...DATA.affixes, DATA.affixes[0]!] };
    expect(validateData(bad).join('\n')).toContain('duplicate affix id keen');
  });

  it('assertValidData throws with every problem listed', () => {
    const bad = { ...DATA, fish: [] };
    expect(() => assertValidData(bad)).toThrow('Game data is invalid');
  });

  it('reports fish and ores that cannot be caught at mastery 1', () => {
    const harder = (c: (typeof DATA.fish)[number]) => ({ ...c, masteryRequired: 2 });
    const bad = { ...DATA, fish: DATA.fish.map(harder), ores: DATA.ores.map(harder) };
    const text = validateData(bad).join('\n');
    expect(text).toContain('no fish catchable at mastery 1');
    expect(text).toContain('no ores catchable at mastery 1');
  });

  it('reports a catch with non-positive weight or xp', () => {
    const bad = { ...DATA, fish: [{ ...DATA.fish[0]!, weight: 0 }, ...DATA.fish.slice(1)] };
    expect(validateData(bad).join('\n')).toContain('catch minnow: weight and xp must be positive');
    const bad2 = { ...DATA, ores: [{ ...DATA.ores[0]!, xp: 0 }, ...DATA.ores.slice(1)] };
    expect(validateData(bad2).join('\n')).toContain('catch copper: weight and xp must be positive');
  });

  it('reports a recipe material with a non-positive quantity', () => {
    const bad = { ...DATA, recipes: [{ ...DATA.recipes[0]!, materials: { copper: 0 } }] };
    expect(validateData(bad).join('\n')).toContain('recipe copper_sword: material copper quantity must be positive');
  });

  it('reports mastery requirements above the maximum', () => {
    const bad = {
      ...DATA,
      fish: [...DATA.fish, { ...DATA.fish[0]!, id: 'huge_fish', masteryRequired: 31 }],
      recipes: [{ ...DATA.recipes[0]!, masteryRequired: 31 }],
    };
    const text = validateData(bad).join('\n');
    expect(text).toContain('catch huge_fish: masteryRequired above max mastery');
    expect(text).toContain('recipe copper_sword: masteryRequired above max mastery');
  });
});
