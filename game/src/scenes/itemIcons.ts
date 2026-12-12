import type { Rarity } from '../core/types';
import { DATA, type GameData } from '../data';
import { ICON_ART } from './iconArt';

/**
 * Which picture shows an item: a frame of the Kenney dungeon sheet, or a baked `icon_<id>` texture.
 * Pure mapping (no Phaser), so tests can check every item has a picture.
 */
export interface Icon { texture: string; frame?: number; tint?: number }

export const RARITY_COLOR: Record<Rarity, number> = {
  common: 0xb8c0c8,
  uncommon: 0x5ad26a,
  rare: 0x5aa0ff,
  epic: 0xb070ff,
  legendary: 0xffc840,
};

/** The border of an empty slot. */
export const EMPTY_SLOT_COLOR = 0x3a4656;

export const UNKNOWN_ICON: Icon = { texture: 'icon_unknown' };

const generated = (id: string): Icon | null => (ICON_ART[id] ? { texture: `icon_${id}` } : null);

export function gearIcon(baseId: string, data: GameData = DATA): Icon {
  if (!data.gearBases.some(b => b.id === baseId)) return UNKNOWN_ICON;
  return generated(baseId) ?? UNKNOWN_ICON;
}

export function materialIcon(id: string): Icon {
  return generated(id) ?? UNKNOWN_ICON;
}

/** Each enchantment has its own cover. The shelf border indicates rarity. */
export function tomeIcon(affixId: string, data: GameData = DATA): Icon {
  const affix = data.affixes.find((a) => a.id === affixId);
  return affix ? generated('tome_' + affix.id) ?? UNKNOWN_ICON : UNKNOWN_ICON;
}

export type IconItem = { gear: string } | { material: string } | { tome: string };

export function iconFor(item: IconItem, data: GameData = DATA): Icon {
  if ('gear' in item) return gearIcon(item.gear, data);
  if ('material' in item) return materialIcon(item.material);
  return tomeIcon(item.tome, data);
}

/** The icon for a recipe's product. */
export function recipeIcon(recipe: { gearBaseId?: string; output?: { material: string } }, data: GameData = DATA): Icon {
  if (recipe.gearBaseId) return gearIcon(recipe.gearBaseId, data);
  if (recipe.output) return materialIcon(recipe.output.material);
  return UNKNOWN_ICON;
}
