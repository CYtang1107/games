import type { RecipeDef } from '../../data/recipes';
import { fail, ok, type Result } from '../notices';

export function checkRecipe(recipe: RecipeDef, materials: Record<string, number>, smithingLevel: number): Result {
  if (smithingLevel < recipe.masteryRequired) return fail(`Requires Smithing ${recipe.masteryRequired}.`);
  for (const [id, need] of Object.entries(recipe.materials)) {
    const have = materials[id] ?? 0;
    if (have < need) return fail(`Not enough ${id}: need ${need}, have ${have}.`);
  }
  return ok(undefined);
}

export function consumeMaterials(materials: Record<string, number>, recipe: RecipeDef): void {
  for (const [id, need] of Object.entries(recipe.materials)) {
    materials[id] = (materials[id] ?? 0) - need;
  }
}
