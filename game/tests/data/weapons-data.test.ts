import { describe, expect, it } from 'vitest';
import { DATA } from '../../src/data';
import { GameCore } from '../../src/core/GameCore';
import { rollGear } from '../../src/core/items/gear';
import { Rng } from '../../src/core/rng';
import { validateData } from '../../src/core/validate';

describe('weapon data', () => {
  it('has copper, iron and mythril versions of six weapon kinds', () => {
    const kinds = ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow'] as const;
    for (const k of kinds) {
      for (const metal of ['copper', 'iron', 'mythril']) {
        const b = DATA.gearBases.find((g) => g.id === `${metal}_${k}`);
        expect(b, `${metal}_${k}`).toBeDefined();
        expect(b!.slot).toBe('weapon');
        expect(b!.weapon).toBe(k);
      }
    }
  });
  it('has a recipe for every weapon, iron ones at Smithing 5, mythril at 12', () => {
    // Boss set weapons are tested with their sets (bossSets.test.ts).
    for (const b of DATA.gearBases.filter((g) => g.weapon && !g.set)) {
      const r = DATA.recipes.find((x) => x.gearBaseId === b.id);
      expect(r, b.id).toBeDefined();
      expect(r!.masteryRequired).toBe([1, 5, 12][b.tier - 1]);
    }
  });
  it('puts mythril above iron and below the tier III boss sets', () => {
    const base = (id: string) => DATA.gearBases.find((g) => g.id === id)!;
    for (const k of ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow']) expect(base(`mythril_${k}`).attack).toBe(base(`iron_${k}`).attack + 6);
    for (const b of DATA.gearBases.filter((g) => g.set && g.tier === 3 && g.weapon)) expect(b.attack).toBeGreaterThan(base(`mythril_${b.weapon}`).attack);
    expect(base('mythril_armor').defense).toBeGreaterThan(base('iron_armor').defense);
    expect(base('mythril_armor').defense).toBeLessThan(base('eclipse_monarch_armor').defense);
  });
  it('never drops, draws or sells mythril gear', () => {
    const core = GameCore.newGame(8);
    core.state.loot.essence = 1_000_000;
    expect(core.buyEquipment('mythril_sword').ok).toBe(false);
    const rng = new Rng(5);
    for (let i = 0; i < 400; i++) {
      expect(rollGear('g', DATA.gearBases, 6, 0, DATA.affixes, rng).baseId).not.toMatch(/^mythril/);
      const r = core.pray();
      expect(r.ok && r.value.baseId).not.toMatch(/^mythril/);
    }
  });
  it('makes 20 arrows from 1 copper', () => {
    const r = DATA.recipes.find((x) => x.id === 'arrows')!;
    expect(r.materials).toEqual({ copper: 1 });
    expect(r.output).toEqual({ material: 'arrow', qty: 20 });
    expect(r.gearBaseId).toBeUndefined();
  });
  it('knows arrow as a material and still validates', () => {
    expect(DATA.supplies.map((s) => s.id)).toContain('arrow');
    expect(validateData(DATA)).toEqual([]);
  });
  it('rejects a recipe with both or neither of gear and output, or a bad output', () => {
    const r0 = DATA.recipes[0]!;
    const both = { ...DATA, recipes: [{ ...r0, output: { material: 'arrow', qty: 1 } }] };
    expect(validateData(both).join('\n')).toContain(`recipe ${r0.id}: needs exactly one of gearBaseId or output`);
    const neither = { ...DATA, recipes: [{ ...r0, gearBaseId: undefined }] };
    expect(validateData(neither).join('\n')).toContain(`recipe ${r0.id}: needs exactly one of gearBaseId or output`);
    const badOut = { ...DATA, recipes: [{ id: 'x', materials: { copper: 1 }, output: { material: 'gold', qty: 0 }, masteryRequired: 1, xp: 1 }] };
    const text = validateData(badOut).join('\n');
    expect(text).toContain('recipe x: unknown output material gold');
    expect(text).toContain('recipe x: output quantity must be positive');
  });
});
