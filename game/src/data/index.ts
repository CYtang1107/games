import { AFFIXES, type AffixDef } from './affixes';
import { SET_BASES, SET_RECIPES, TROPHIES } from './bossSets';
import { FISH, ORES, SUPPLIES, type CatchDef, type SupplyDef } from './catches';
import { GEAR_BASES, type GearBase } from './gear';
import { MONSTERS, type MonsterDef } from './monsters';
import { RECIPES, type RecipeDef } from './recipes';
import { SKILL_PARTS, type TagParts } from './skillParts';
import { UNIQUE_SKILLS, type UniqueSkillDef } from './uniqueSkills';
import type { TagId } from '../core/types';

export interface GameData {
  affixes: AffixDef[];
  gearBases: GearBase[];
  recipes: RecipeDef[];
  fish: CatchDef[];
  ores: CatchDef[];
  /** Materials made at the anvil (arrows). */
  supplies: SupplyDef[];
  /** Boss trophies (materials). */
  trophies: SupplyDef[];
  monsters: MonsterDef[];
  skillParts: Record<TagId, TagParts>;
  uniqueSkills: UniqueSkillDef[];
}

export const DATA: GameData = {
  affixes: AFFIXES,
  gearBases: [...GEAR_BASES, ...SET_BASES],
  recipes: [...RECIPES, ...SET_RECIPES],
  fish: FISH,
  ores: ORES,
  supplies: SUPPLIES,
  trophies: TROPHIES,
  monsters: MONSTERS,
  skillParts: SKILL_PARTS,
  uniqueSkills: UNIQUE_SKILLS,
};

/** A material's English name (fish, ore or made supply), or the id if unknown. */
export function materialName(id: string, d: GameData = DATA): string {
  return [...d.fish, ...d.ores, ...d.supplies, ...d.trophies].find((c) => c.id === id)?.name ?? id;
}
