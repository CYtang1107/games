import type { GearSlot } from '../core/types';

export interface GearBase {
  id: string;
  name: string;
  slot: GearSlot;
  tier: 1 | 2 | 3;
  attack: number;
  defense: number;
}

export const GEAR_BASES: GearBase[] = [
  { id: 'copper_sword', name: 'Copper Sword', slot: 'weapon', tier: 1, attack: 8, defense: 0 },
  { id: 'iron_sword', name: 'Iron Sword', slot: 'weapon', tier: 2, attack: 14, defense: 0 },
  { id: 'copper_armor', name: 'Copper Armor', slot: 'armor', tier: 1, attack: 0, defense: 5 },
  { id: 'iron_armor', name: 'Iron Armor', slot: 'armor', tier: 2, attack: 0, defense: 10 },
  { id: 'iron_pickaxe', name: 'Iron Pickaxe', slot: 'tool', tier: 2, attack: 0, defense: 0 },
  { id: 'silver_rod', name: 'Silver Fishing Rod', slot: 'tool', tier: 2, attack: 0, defense: 0 },
];
