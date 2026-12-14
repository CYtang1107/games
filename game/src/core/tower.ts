import { Rng } from './rng';
import { FLOOR_COUNT, type Rarity } from './types';

/** The Ascension Tower: an endless climb. Pure rules; the scenes apply them. */
export const TOWER_MODS = ['swift', 'haste', 'brittle', 'fog', 'leech', 'elite', 'drought'] as const;
export type TowerMod = (typeof TOWER_MODS)[number];

export interface ModEffects {
  monsterSpeed: number;
  /** Skill cooldown multiplier. */
  cooldown: number;
  /** Damage the player deals and takes. */
  dealt: number;
  taken: number;
  /** Extra darkness, 0 to 1. */
  fog: number;
  /** Share of damage dealt that heals the dealer, player and monsters alike. */
  leech: number;
  monsterHp: number;
  monsterDamage: number;
  /** False: no heal between floors and no spring. */
  healing: boolean;
}

export const BOSS_EVERY = 5;
export const isBossFloor = (floor: number): boolean => floor > 0 && floor % BOSS_EVERY === 0;

/** Which depth (1-5) a floor looks like; boss floors rotate the depth bosses. */
export const towerDepth = (floor: number): number =>
  isBossFloor(floor) ? ((floor / BOSS_EVERY - 1) % 5) + 1 : (Math.floor((floor - 1) / BOSS_EVERY) % 5) + 1;

export const towerScale = (floor: number): { hp: number; damage: number } => ({
  hp: Math.round((1 + 0.15 * (floor - 1)) * 100) / 100,
  damage: Math.round((1 + 0.08 * (floor - 1)) * 100) / 100,
});

/** Essence added to the run's pool when a floor is cleared. */
export const towerEssence = (floor: number): number => 20 + 6 * floor;

export const modCount = (floor: number): number => (floor >= 10 ? 2 : floor >= 2 ? 1 : 0);

/** The floor's modifiers, from the floor's dungeon seed. */
export function rollMods(seed: number, floor: number): TowerMod[] {
  const rng = new Rng((seed ^ 0x70e3) >>> 0 || 1);
  const pool: TowerMod[] = [...TOWER_MODS];
  const out: TowerMod[] = [];
  for (let i = 0; i < modCount(floor); i++) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!);
  return out;
}

export function modEffects(mods: readonly TowerMod[]): ModEffects {
  const e: ModEffects = { monsterSpeed: 1, cooldown: 1, dealt: 1, taken: 1, fog: 0, leech: 0, monsterHp: 1, monsterDamage: 1, healing: true };
  for (const m of mods) {
    if (m === 'swift') e.monsterSpeed = 1.35;
    if (m === 'haste') e.cooldown = 0.6;
    if (m === 'brittle') { e.dealt = 1.4; e.taken = 1.4; }
    if (m === 'fog') e.fog = 0.35;
    if (m === 'leech') e.leech = 0.15;
    if (m === 'elite') { e.monsterHp = 1.6; e.monsterDamage = 1.2; }
    if (m === 'drought') e.healing = false;
  }
  return e;
}

/** The HUD's floor: `F12` in the tower, `B2/5` in a gate. */
export const floorLabel = (floor: number, tower: boolean): string => (tower ? `F${floor}` : `B${floor}/${FLOOR_COUNT}`);

/** The tower vault's lowest rarity: Uncommon from floor 5, Rare from 10, Epic from 25. */
export const towerVaultMinimum = (floor: number): Rarity =>
  floor >= 25 ? 'epic' : floor >= 10 ? 'rare' : floor >= 5 ? 'uncommon' : 'common';
