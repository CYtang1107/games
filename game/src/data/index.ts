import { AFFIXES, type AffixDef } from './affixes';
import { FISH, ORES, type CatchDef } from './catches';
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
  monsters: MonsterDef[];
  skillParts: Record<TagId, TagParts>;
  uniqueSkills: UniqueSkillDef[];
}

export const DATA: GameData = {
  affixes: AFFIXES,
  gearBases: GEAR_BASES,
  recipes: RECIPES,
  fish: FISH,
  ores: ORES,
  monsters: MONSTERS,
  skillParts: SKILL_PARTS,
  uniqueSkills: UNIQUE_SKILLS,
};
