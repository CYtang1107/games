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
});
