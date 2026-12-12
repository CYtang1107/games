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
  // C to S: reached once BALANCE.maxRank is raised; each has a normal monster so its gate can be built.
  { id: 'cave_bat', name: 'Cave Bat', rank: 'C', hp: 140, damage: 24, xp: 55, boss: false },
  { id: 'ember_crab', name: 'Ember Crab', rank: 'B', hp: 230, damage: 34, xp: 90, boss: false },
  { id: 'hive_drone', name: 'Hive Drone', rank: 'A', hp: 330, damage: 46, xp: 140, boss: false },
  { id: 'void_acolyte', name: 'Void Acolyte', rank: 'S', hp: 480, damage: 60, xp: 210, boss: false },
  { id: 'lantern_wraith', name: 'Lantern Wraith', rank: 'C', hp: 1300, damage: 40, xp: 550, boss: true },
  { id: 'bell_colossus', name: 'Bell Colossus', rank: 'B', hp: 2200, damage: 55, xp: 900, boss: true },
  { id: 'hive_sovereign', name: 'Hive Sovereign', rank: 'A', hp: 3400, damage: 70, xp: 1400, boss: true },
  { id: 'eclipse_monarch', name: 'Eclipse Monarch', rank: 'S', hp: 5000, damage: 90, xp: 2100, boss: true },
];
