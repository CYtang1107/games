export interface RecipeDef {
  id: string;
  /** Recipes make either a piece of gear or a stack of a material, never both. */
  gearBaseId?: string;
  output?: { material: string; qty: number };
  materials: Record<string, number>;
  masteryRequired: number;
  xp: number;
}

export const RECIPES: RecipeDef[] = [
  { id: 'copper_sword', gearBaseId: 'copper_sword', materials: { copper: 5 }, masteryRequired: 1, xp: 10 },
  { id: 'copper_armor', gearBaseId: 'copper_armor', materials: { copper: 8 }, masteryRequired: 1, xp: 14 },
  { id: 'iron_pickaxe', gearBaseId: 'iron_pickaxe', materials: { iron: 4, copper: 2 }, masteryRequired: 3, xp: 20 },
  { id: 'iron_sword', gearBaseId: 'iron_sword', materials: { iron: 5, copper: 2 }, masteryRequired: 5, xp: 25 },
  { id: 'iron_armor', gearBaseId: 'iron_armor', materials: { iron: 8 }, masteryRequired: 5, xp: 32 },
  { id: 'silver_rod', gearBaseId: 'silver_rod', materials: { silver: 3, iron: 2 }, masteryRequired: 10, xp: 40 },
  { id: 'copper_dagger', gearBaseId: 'copper_dagger', materials: { copper: 3 }, masteryRequired: 1, xp: 8 },
  { id: 'copper_axe', gearBaseId: 'copper_axe', materials: { copper: 6 }, masteryRequired: 1, xp: 12 },
  { id: 'copper_spear', gearBaseId: 'copper_spear', materials: { copper: 6 }, masteryRequired: 1, xp: 12 },
  { id: 'copper_hammer', gearBaseId: 'copper_hammer', materials: { copper: 8 }, masteryRequired: 1, xp: 14 },
  { id: 'copper_bow', gearBaseId: 'copper_bow', materials: { copper: 4 }, masteryRequired: 1, xp: 10 },
  { id: 'iron_dagger', gearBaseId: 'iron_dagger', materials: { iron: 3, copper: 1 }, masteryRequired: 5, xp: 22 },
  { id: 'iron_axe', gearBaseId: 'iron_axe', materials: { iron: 6, copper: 2 }, masteryRequired: 5, xp: 27 },
  { id: 'iron_spear', gearBaseId: 'iron_spear', materials: { iron: 6, copper: 2 }, masteryRequired: 5, xp: 27 },
  { id: 'iron_hammer', gearBaseId: 'iron_hammer', materials: { iron: 8, copper: 2 }, masteryRequired: 5, xp: 30 },
  { id: 'iron_bow', gearBaseId: 'iron_bow', materials: { iron: 4, copper: 2 }, masteryRequired: 5, xp: 24 },
  { id: 'arrows', materials: { copper: 1 }, output: { material: 'arrow', qty: 20 }, masteryRequired: 1, xp: 2 },
  { id: 'mythril_sword', gearBaseId: 'mythril_sword', materials: { mythril: 3, silver: 4 }, masteryRequired: 12, xp: 80 },
  { id: 'mythril_dagger', gearBaseId: 'mythril_dagger', materials: { mythril: 2, silver: 4 }, masteryRequired: 12, xp: 70 },
  { id: 'mythril_axe', gearBaseId: 'mythril_axe', materials: { mythril: 3, silver: 5 }, masteryRequired: 12, xp: 85 },
  { id: 'mythril_spear', gearBaseId: 'mythril_spear', materials: { mythril: 3, silver: 5 }, masteryRequired: 12, xp: 85 },
  { id: 'mythril_hammer', gearBaseId: 'mythril_hammer', materials: { mythril: 4, silver: 4 }, masteryRequired: 12, xp: 90 },
  { id: 'mythril_bow', gearBaseId: 'mythril_bow', materials: { mythril: 2, silver: 5 }, masteryRequired: 12, xp: 75 },
  { id: 'mythril_armor', gearBaseId: 'mythril_armor', materials: { mythril: 4, silver: 6 }, masteryRequired: 12, xp: 95 },
];
