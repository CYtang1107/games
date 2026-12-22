import type { GearSlot } from '../core/types';

export const WEAPON_KINDS = ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow'] as const;
export type WeaponKind = (typeof WEAPON_KINDS)[number];

export interface GearBase {
  id: string;
  name: string;
  slot: GearSlot;
  tier: 1 | 2 | 3;
  attack: number;
  defense: number;
  /** For weapons: how it attacks. */
  weapon?: WeaponKind;
  /** Boss set pieces: the boss id of their set (data/bossSets.ts). Never dropped or sold. */
  set?: string;
  /** Made at the anvil only: never dropped, drawn, found in a chest or sold. */
  craftOnly?: boolean;
  /** Given once by the story: never dropped, drawn, found, sold or made at the anvil. */
  storyOnly?: boolean;
  /** Use another base's body art when worn (set chests). */
  look?: string;
}

export const GEAR_BASES: GearBase[] = [
  { id: 'copper_sword', name: 'Copper Sword', slot: 'weapon', tier: 1, attack: 8, defense: 0, weapon: 'sword' },
  { id: 'iron_sword', name: 'Iron Sword', slot: 'weapon', tier: 2, attack: 14, defense: 0, weapon: 'sword' },
  { id: 'copper_armor', name: 'Copper Armor', slot: 'armor', tier: 1, attack: 0, defense: 5 },
  { id: 'iron_armor', name: 'Iron Armor', slot: 'armor', tier: 2, attack: 0, defense: 10 },
  { id: 'iron_pickaxe', name: 'Iron Pickaxe', slot: 'tool', tier: 2, attack: 0, defense: 0 },
  { id: 'silver_rod', name: 'Silver Fishing Rod', slot: 'tool', tier: 2, attack: 0, defense: 0 },
  { id: 'copper_dagger', name: 'Copper Dagger', slot: 'weapon', tier: 1, attack: 6, defense: 0, weapon: 'dagger' },
  { id: 'iron_dagger', name: 'Iron Dagger', slot: 'weapon', tier: 2, attack: 11, defense: 0, weapon: 'dagger' },
  { id: 'copper_axe', name: 'Copper Axe', slot: 'weapon', tier: 1, attack: 10, defense: 0, weapon: 'axe' },
  { id: 'iron_axe', name: 'Iron Axe', slot: 'weapon', tier: 2, attack: 17, defense: 0, weapon: 'axe' },
  { id: 'copper_spear', name: 'Copper Spear', slot: 'weapon', tier: 1, attack: 9, defense: 0, weapon: 'spear' },
  { id: 'iron_spear', name: 'Iron Spear', slot: 'weapon', tier: 2, attack: 15, defense: 0, weapon: 'spear' },
  { id: 'copper_hammer', name: 'Copper Hammer', slot: 'weapon', tier: 1, attack: 12, defense: 0, weapon: 'hammer' },
  { id: 'iron_hammer', name: 'Iron Hammer', slot: 'weapon', tier: 2, attack: 20, defense: 0, weapon: 'hammer' },
  { id: 'copper_bow', name: 'Copper Bow', slot: 'weapon', tier: 1, attack: 7, defense: 0, weapon: 'bow' },
  { id: 'iron_bow', name: 'Iron Bow', slot: 'weapon', tier: 2, attack: 12, defense: 0, weapon: 'bow' },
  // Mythril: 6 attack over iron and 2 under a tier III boss set weapon, so the sets stay on top.
  { id: 'mythril_sword', name: 'Mythril Sword', slot: 'weapon', tier: 3, attack: 20, defense: 0, weapon: 'sword', craftOnly: true },
  { id: 'mythril_dagger', name: 'Mythril Dagger', slot: 'weapon', tier: 3, attack: 17, defense: 0, weapon: 'dagger', craftOnly: true },
  { id: 'mythril_axe', name: 'Mythril Axe', slot: 'weapon', tier: 3, attack: 23, defense: 0, weapon: 'axe', craftOnly: true },
  { id: 'mythril_spear', name: 'Mythril Spear', slot: 'weapon', tier: 3, attack: 21, defense: 0, weapon: 'spear', craftOnly: true },
  { id: 'mythril_hammer', name: 'Mythril Hammer', slot: 'weapon', tier: 3, attack: 26, defense: 0, weapon: 'hammer', craftOnly: true },
  { id: 'mythril_bow', name: 'Mythril Bow', slot: 'weapon', tier: 3, attack: 18, defense: 0, weapon: 'bow', craftOnly: true },
  { id: 'mythril_armor', name: 'Mythril Armor', slot: 'armor', tier: 3, attack: 0, defense: 14, craftOnly: true },
  // The First Gate's reward (core/finale.ts).
  { id: 'climbers_oath', name: "Climber's Oath", slot: 'charm', tier: 3, attack: 0, defense: 0, storyOnly: true },
];

/** Gear the merchant sells and drops, chests and the Lucky Draw can give. Boss sets and mythril are made at the anvil; the story gives its own. */
export const isStock = (b: GearBase): boolean => !b.set && !b.craftOnly && !b.storyOnly;
