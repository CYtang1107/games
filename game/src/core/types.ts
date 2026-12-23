import type { RegionId } from '../world/regions';
import type { FinaleRecord } from './finale';
export const TAGS = [
  'stealth', 'aggression', 'evasion', 'precision',
  'endurance', 'patience', 'water', 'earth', 'guard',
  // One per weapon kind: grown by hits with that weapon.
  'sword', 'dagger', 'axe', 'spear', 'hammer', 'bow',
] as const;
export type TagId = (typeof TAGS)[number];

export const ACTIVITIES = ['combat', 'mining', 'fishing', 'smithing'] as const;
export type ActivityId = (typeof ACTIVITIES)[number];

export const STATS = ['str', 'agi', 'vit', 'per', 'luk'] as const;
export type StatId = (typeof STATS)[number];

export const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'] as const;
export type Rank = (typeof RANKS)[number];

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type Rarity = (typeof RARITIES)[number];

export const rankIndex = (r: Rank): number => RANKS.indexOf(r);
export const rarityIndex = (r: Rarity): number => RARITIES.indexOf(r);

export type TomeTier = 1 | 2 | 3;
/** Helm and charm hold boss set pieces only. */
export type GearSlot = 'weapon' | 'armor' | 'tool' | 'helm' | 'charm';
export const GEAR_SLOTS: readonly GearSlot[] = ['weapon', 'armor', 'tool', 'helm', 'charm'];
export type SkillAction = 'Strike' | 'Dash' | 'Burst' | 'Aura' | 'Trap'
  // Signature moves, two per weapon kind (see SKILL_WEAPON).
  | 'Dash Strike' | 'Blade Storm' | 'Shadow Step' | 'Fan of Knives' | 'Whirlwind' | 'Cleaver Throw'
  | 'Lance' | 'Impale' | 'Quake' | 'Meteor Leap' | 'Volley' | 'Rain of Arrows';
export type SkillElement = 'Frost' | 'Stone' | 'Tide' | 'Shadow' | 'none';
export type SkillModifier = 'Chain' | 'Lingering' | 'Piercing' | 'Quick';

export interface AffixRoll { affixId: string; tier: TomeTier }

export interface Gear {
  locked?: boolean;
  plus?: number;
  id: string;
  baseId: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  affixes: AffixRoll[];
}

export interface Tome { id: string; affixId: string; tier: TomeTier }

export interface Skill {
  id: string;
  name: string;
  source: 'generated' | 'unique';
  action: SkillAction;
  element: SkillElement;
  modifier: SkillModifier | null;
  uses: number;
  level: number;
  /** Written by Claude with the name (see GameCore.nameSkill); absent for built-in names. */
  description?: string;
  /** Why the player earned it, written with the name. */
  why?: string;
}

export interface Mastery { level: number; xp: number }

export const PASSIVES=['angler','vitality','guard','stride'] as const;
export type Passive=typeof PASSIVES[number];
/** Class paths, chosen at rank C (see core/classes.ts). */
export const CALLINGS = ['warden', 'hunter', 'arcanist'] as const;
export type Calling = (typeof CALLINGS)[number];
export interface PlayerState {
  /** The class path, once chosen (rank C or higher). */
  calling?: Calling;
  passives?:Partial<Record<Passive,number>>;
  level: number;
  xp: number;
  statPoints: number;
  pendingSkills?: number;
  stats: Record<StatId, number>;
  rank: Rank;
  masteries: Record<ActivityId, Mastery>;
}

export interface BehaviourState {
  tags: Record<TagId, number>;
  /** How many of the tag thresholds each tag has crossed (0–3). */
  thresholdsHit: Record<TagId, number>;
}

export interface UniqueState {
  counters: Record<string, number>;
  hintsShown: number;
  unlocked: boolean;
}

export interface Inventory {
  gear: Gear[];
  tomes: Tome[];
  materials: Record<string, number>;
}

export interface Gate {
  id: string;
  rank: Rank;
  seed: number;
  spawnPointId: string;
  trial: boolean;
  /** The Ascension Tower: an endless climb (see core/tower.ts). */
  tower?: boolean;
  /** A Weekly Climb (a tower gate seeded by the week): the ISO week id, e.g. `2026-W52` (see core/weekly.ts). */
  weekly?: string;
}

export const FLOOR_COUNT = 5;
export const PATHS=['haven','storm','wager'] as const;
export type GatePath=typeof PATHS[number];
export const RECOVERY:Record<GatePath,number>={haven:.6,storm:.35,wager:0};
/** `path` is the descent choice for gate floors 2+; tower runs never set it. */
export interface ActiveGate { /** Weekly Climb run time in ms of play (not paused time). */ climbMs?: number; path?:GatePath; essence?: number; cleared?: boolean; slider?: string; runes?: number; runeWide?: boolean; eventUsed?: boolean; floor?: number; opened?: ('cache' | 'vault')[]; gateId: string; loot: Inventory; bossKilled: boolean; pityAtEntry: number }

/** A bound shade: an elite monster that fights for the player. Level 1-10. */
export interface Companion { id: string; monsterId: string; level: number; xp: number }

export interface GameState {
  /** Kills and fastest kill time per boss id (see core/bosses.ts). */
  bossRecord: Record<string, { kills: number; bestMs: number | null }>;
  /** Unlocked achievements: id to unlock time in epoch ms (see core/achievements.ts). */
  achievements?: Record<string, number>;
  /** Highest Ascension Tower floor reached. */
  towerBest?: number;
  /** This week's Weekly Climb best and the milestones paid (save version 13, see core/weekly.ts). */
  weekly?: { week: string; best: number; bestMs: number; paid: number[] };
  /** The Hunter's Codex (save version 14, see core/codex.ts): kills per monster, shades bound, sets owned, milestones paid. */
  codex?: { kills: Record<string, number>; bound: string[]; sets: string[]; paid: number[] };
  souls?: number[];
  equippedSoul?: number;
  /** Bound shades (see core/companions.ts). */
  companions?: Companion[];
  /** Ids of the shades that fight beside the player. */
  activeShades?: string[];
  jobs?: { day:number; counts:number[] };
  /** Rifts closed on `day`, by region (core/rifts.ts). */
  rift?: { day: number; done: string[] };
  /** The First Gate: wins, best time, endings seen and the last day it paid (core/finale.ts). */
  finale?: FinaleRecord;
  /** Play counts for the AI skill summary, keyed by tallyKey(). Counts only, nothing personal. */
  tally?: Record<string, number>;
  /** First-steps quests (save version 12, see core/tutorial.ts): the active step, and whether the chain is over. */
  tutorial?: { step: number; done: boolean };
  version: number;
  rngState: number;
  nextId: number;
  player: PlayerState;
  behaviour: BehaviourState;
  unique: Record<string, UniqueState>;
  skills: Skill[];
  hotkeys: (string | null)[];
  inventory: Inventory;
  equipped: Record<GearSlot, string | null>;
  loot: { pity: number; essence: number; prayed?: boolean; epicMisses?:number; legendMisses?:number };
  world: {
    day: number;
    started?: boolean;
    gates: Gate[];
    activeGate: ActiveGate | null;
    /** Shrines the player has attuned to and can respawn at, as `region:name` ids. */
    shrines: string[];
    /** The overworld region the player stands in (save version 11). */
    region: RegionId;
    /** Regions entered at least once, home included. */
    visited: string[];
    /** The story intro has played (save version 12). */
    introSeen?: boolean;
  };
}
