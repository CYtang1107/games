import { describe, expect, it } from 'vitest';
import { checkRecipe, consumeMaterials } from '../../../src/core/items/smithing';
import { RECIPES } from '../../../src/data/recipes';

const recipe = (id: string) => RECIPES.find((r) => r.id === id)!;

describe('checkRecipe', () => {
  it('needs the Smithing level', () => {
    expect(checkRecipe(recipe('iron_sword'), { iron: 99, copper: 99 }, 4)).toEqual({ ok: false, reason: 'Requires Smithing 5.' });
  });

  it('needs every material', () => {
    expect(checkRecipe(recipe('iron_sword'), { iron: 5, copper: 1 }, 5)).toEqual({
      ok: false, reason: 'Not enough copper: need 2, have 1.',
    });
  });

  it('passes with enough of everything', () => {
    expect(checkRecipe(recipe('iron_sword'), { iron: 5, copper: 2 }, 5).ok).toBe(true);
  });
});

describe('consumeMaterials', () => {
  it('removes the recipe materials', () => {
    const mats = { iron: 6, copper: 2 };
    consumeMaterials(mats, recipe('iron_sword'));
    expect(mats).toEqual({ iron: 1, copper: 0 });
  });
});
