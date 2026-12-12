export interface CatchDef {
  id: string;
  name: string;
  tier: 1 | 2 | 3;
  weight: number;
  masteryRequired: number;
  xp: number;
}

export const FISH: CatchDef[] = [
  { id: 'minnow', name: 'Minnow', tier: 1, weight: 50, masteryRequired: 1, xp: 5 },
  { id: 'carp', name: 'Carp', tier: 1, weight: 30, masteryRequired: 1, xp: 8 },
  { id: 'trout', name: 'Trout', tier: 2, weight: 12, masteryRequired: 3, xp: 14 },
  { id: 'silver_carp', name: 'Silver Carp', tier: 2, weight: 6, masteryRequired: 8, xp: 20 },
  { id: 'moonfish', name: 'Moonfish', tier: 3, weight: 1.5, masteryRequired: 15, xp: 40 },
  { id: 'abyssal_eel', name: 'Abyssal Eel', tier: 3, weight: 0.5, masteryRequired: 25, xp: 70 },
];

export const ORES: CatchDef[] = [
  { id: 'copper', name: 'Copper Ore', tier: 1, weight: 60, masteryRequired: 1, xp: 6 },
  { id: 'iron', name: 'Iron Ore', tier: 2, weight: 28, masteryRequired: 5, xp: 12 },
  { id: 'silver', name: 'Silver Ore', tier: 2, weight: 10, masteryRequired: 10, xp: 20 },
  { id: 'mythril', name: 'Mythril Ore', tier: 3, weight: 2, masteryRequired: 20, xp: 45 },
];

/** Materials that are made rather than caught. */
export interface SupplyDef {
  id: string;
  name: string;
}

export const SUPPLIES: SupplyDef[] = [
  { id: 'arrow', name: 'Arrow' },
];
