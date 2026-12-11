import type { Rank } from '../core/types';

export interface MonsterDef {
  id: string;
  name: string;
  rank: Rank;
  hp: number;
  damage: number;
  xp: number;
  boss: boolean;
}

export const MONSTERS: MonsterDef[] = [
  { id: 'slime', name: 'Slime', rank: 'E', hp: 30, damage: 5, xp: 10, boss: false },
  { id: 'wolf', name: 'Grey Wolf', rank: 'E', hp: 45, damage: 8, xp: 15, boss: false },
  { id: 'boar', name: 'Tusk Boar', rank: 'D', hp: 90, damage: 14, xp: 30, boss: false },
  { id: 'stone_imp', name: 'Stone Imp', rank: 'D', hp: 70, damage: 18, xp: 35, boss: false },
  { id: 'slime_king', name: 'Slime King', rank: 'E', hp: 300, damage: 15, xp: 120, boss: true },
  { id: 'stone_warden', name: 'Stone Warden', rank: 'D', hp: 700, damage: 28, xp: 300, boss: true },
];
