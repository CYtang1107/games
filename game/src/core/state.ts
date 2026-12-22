import { DATA, type GameData } from '../data';
import { BALANCE } from '../data/balance';
import {
  ACTIVITIES, TAGS,
  type ActivityId, type GameState, type Inventory, type Mastery, type TagId,
} from './types';

export const SAVE_VERSION = 15;

/** The shrine every game starts attuned to: the one by the house. */
export const STARTING_SHRINE = 'home:house';
/** Shrine ids are `region:name`, so each future town or village can add its own. */
export const SHRINE_ID = /^[a-z0-9_]+:[a-z0-9_]+$/;

export function emptyInventory(): Inventory {
  return { gear: [], tomes: [], materials: {} };
}

export function mergeInventory(into: Inventory, from: Inventory): void {
  into.gear.push(...from.gear);
  into.tomes.push(...from.tomes);
  for (const [id, qty] of Object.entries(from.materials)) {
    into.materials[id] = (into.materials[id] ?? 0) + qty;
  }
}

export function newId(state: GameState, prefix: string): string {
  return `${prefix}${state.nextId++}`;
}

export function newGameState(seed: number, data: GameData = DATA): GameState {
  const zeroTags = Object.fromEntries(TAGS.map((t) => [t, 0])) as Record<TagId, number>;
  const masteries = Object.fromEntries(
    ACTIVITIES.map((a) => [a, { level: 1, xp: 0 }]),
  ) as Record<ActivityId, Mastery>;

  return {
    version: SAVE_VERSION,
    rngState: seed >>> 0,
    nextId: 1,
    player: {
      level: 1,
      xp: 0,
      statPoints: 0,
      stats: { str: 5, agi: 5, vit: 5, per: 5, luk: 0 },
      rank: 'E',
      masteries,
    },
    behaviour: { tags: { ...zeroTags }, thresholdsHit: { ...zeroTags } },
    unique: Object.fromEntries(
      data.uniqueSkills.map((u) => [u.id, { counters: {}, hintsShown: 0, unlocked: false }]),
    ),
    skills: [],
    hotkeys: Array.from({ length: BALANCE.hotkeySlots }, () => null),
    inventory: emptyInventory(),
    equipped: { weapon: null, armor: null, tool: null, helm: null, charm: null },
    bossRecord: {},
    achievements: {},
    companions: [],
    activeShades: [],
    codex: { kills: {}, bound: [], sets: [], paid: [] },
    loot: { pity: 0, essence: 0 },
    tutorial: { step: 0, done: false },
    world: { day: 1, gates: [], activeGate: null, shrines: [STARTING_SHRINE], region: 'home', visited: ['home'], introSeen: false },
  };
}
