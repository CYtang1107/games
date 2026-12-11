export interface RecipeDef {
  id: string;
  gearBaseId: string;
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
];
