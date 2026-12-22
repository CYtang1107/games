import { validSlide, isSlider } from './gates/slider';
import { boardSize, solver } from './gates/runeLock';
import { JOBS, MAX_PLUS } from './adventure';
import { DATA, type GameData } from '../data';
import { BALANCE } from '../data/balance';
import { fail, ok, type Notice, type Result } from './notices';
import { SAVE_VERSION, SHRINE_ID, STARTING_SHRINE } from './state';
import { isRegion, regionMap, regionOfShrine, regionOfSpawn } from '../world/regions';
import { CALLING_RANK } from './classes';
import { MAX_SHADE_LEVEL, ROSTER_CAP, trimActiveShades } from './companions';
import { QUEST_COUNT, validTutorial } from './tutorial';
import { MAX_FLOOR, WEEK_ID, validWeekly } from './weekly';
import { validFinale } from './finale';
import { backfillCodex, cleanCodex } from './codex';
import { CALLINGS, GEAR_SLOTS, PATHS, PASSIVES, FLOOR_COUNT, ACTIVITIES, RANKS, RARITIES, STATS, TAGS, type GameState, type Gear, type Tome } from './types';

/** Anything with getItem/setItem — browser localStorage fits as-is. */
export interface SaveStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SAVE_KEYS = {
  a: 'ascent.save.a',
  b: 'ascent.save.b',
  latest: 'ascent.save.latest',
  corrupt: 'ascent.save.corrupt',
  newer: 'ascent.save.newer',
};

// Migrations work on untyped JSON from older versions.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Migration = (state: any) => any;

/** Key = the version a migration upgrades FROM. Add one entry whenever SAVE_VERSION goes up. */
export const MIGRATIONS: Record<number, Migration> = {
  // Version 2 added respawn shrines: older games start attuned to the one by the house.
  1: (s) => (s.world && typeof s.world === 'object' ? { ...s, world: { ...s.world, shrines: [STARTING_SHRINE] } } : s),
  // Version 3 added the guard tag (shield blocks).
  2: (s) => (s.behaviour && typeof s.behaviour === 'object' && s.behaviour.tags && s.behaviour.thresholdsHit
    ? { ...s, behaviour: { ...s.behaviour, tags: { ...s.behaviour.tags, guard: 0 }, thresholdsHit: { ...s.behaviour.thresholdsHit, guard: 0 } } }
    : s),
  // Version 4 added one tag per weapon kind (hits with that weapon).
  3: (s) => {
    if (!(s.behaviour && typeof s.behaviour === 'object' && s.behaviour.tags && s.behaviour.thresholdsHit)) return s;
    const zero = { sword: 0, dagger: 0, axe: 0, spear: 0, hammer: 0, bow: 0 };
    return { ...s, behaviour: { ...s.behaviour, tags: { ...s.behaviour.tags, ...zero }, thresholdsHit: { ...s.behaviour.thresholdsHit, ...zero } } };
  },
  // Version 5 added the Luck stat.
  4: (s) => (s.player && typeof s.player === 'object' && s.player.stats && typeof s.player.stats === 'object'
    ? { ...s, player: { ...s.player, stats: { ...s.player.stats, luk: 0 } } }
    : s),
  // Version 6 added the boss record and the helm and charm slots for boss sets.
  5: (s) => ({
    ...s,
    bossRecord: {},
    ...(s.equipped && typeof s.equipped === 'object' ? { equipped: { ...s.equipped, helm: null, charm: null } } : {}),
  }),
  // Version 7 added achievements (id to unlock time).
  6: (s) => ({ ...s, achievements: {} }),
  // Version 8 added the Ascension Tower record.
  7: (s) => ({ ...s, towerBest: 0 }),
  // Version 9 added the class path (player.calling). Older saves have none: a rank C or higher
  // hero is offered the choice on load.
  8: (s) => s,
  // Version 10 added bound shades (see core/companions.ts): an empty roster.
  9: (s) => ({ ...s, companions: [], activeShades: [] }),
  // Version 11 added regions: every older game stands at home, the only region it has seen.
  10: (s) => (s.world && typeof s.world === 'object' ? { ...s, world: { ...s.world, region: 'home', visited: ['home'] } } : s),
  // Version 12 added the story intro and the first-steps quests: an existing player has seen and done both.
  11: (s) => ({
    ...s,
    tutorial: { step: QUEST_COUNT, done: true },
    ...(s.world && typeof s.world === 'object' ? { world: { ...s.world, introSeen: true } } : {}),
  }),
  // Version 13 added the Weekly Climb record; it is optional, so there is nothing to add.
  12: (s) => s,
  // Version 14 added the Hunter's Codex, back-filled from what the save already holds (see core/codex.ts).
  13: (s) => ({ ...s, codex: backfillCodex(s) }),
  // Version 15 added the Sunken Coast: a new region id and shrine ids, nothing an older save lacks.
  14: (s) => s,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrate(raw: { version: number }, migrations: Record<number, Migration> = MIGRATIONS, target = SAVE_VERSION): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let s: any = raw;
  if (s.version > target) throw new Error(`Save version ${s.version} is newer than this game (${target}).`);
  while (s.version < target) {
    const step = migrations[s.version];
    if (!step) throw new Error(`No migration from save version ${s.version}.`);
    s = { ...step(s), version: s.version + 1 };
  }
  return s;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function looksLikeGameState(x: any): x is GameState {
  return (
    !!x && typeof x === 'object' &&
    typeof x.version === 'number' &&
    typeof x.rngState === 'number' &&
    typeof x.nextId === 'number' &&
    !!x.player && typeof x.player.level === 'number' &&
    !!x.behaviour && !!x.behaviour.tags &&
    Array.isArray(x.skills) && Array.isArray(x.hotkeys) &&
    !!x.inventory && Array.isArray(x.inventory.gear) && Array.isArray(x.inventory.tomes) &&
    !!x.loot && typeof x.loot.pity === 'number' &&
    !!x.world && Array.isArray(x.world.gates)
  );
}

const isNum = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x);
const isCount = (x: unknown): boolean => isNum(x) && (x as number) >= 0;
const isObj = (x: unknown): boolean => !!x && typeof x === 'object' && !Array.isArray(x);

const isStr = (x: unknown): x is string => typeof x === 'string';
const isTier = (x: unknown): boolean => x === 1 || x === 2 || x === 3;
const SLOTS: readonly string[] = GEAR_SLOTS;
const ACTIONS: readonly string[] = ['Strike', 'Dash', 'Burst', 'Aura', 'Trap',
  'Dash Strike', 'Blade Storm', 'Shadow Step', 'Fan of Knives', 'Whirlwind', 'Cleaver Throw',
  'Lance', 'Impale', 'Quake', 'Meteor Leap', 'Volley', 'Rain of Arrows'];
const optStr = (x: unknown): boolean => x === undefined || typeof x === 'string';
const ELEMENTS: readonly string[] = ['Frost', 'Stone', 'Tide', 'Shadow', 'none'];
const MODIFIERS: readonly (string | null)[] = ['Chain', 'Lingering', 'Piercing', 'Quick', null];

function checkGearList(errors: string[], label: string, list: Gear[]): void {
  for (const g of list) {
    if (g.locked !== undefined && typeof g.locked !== 'boolean') errors.push('Invalid gear lock.');
    if (g.plus !== undefined && (!Number.isInteger(g.plus) || g.plus<0 || g.plus>MAX_PLUS)) errors.push('Invalid enhancement.');
    if (!isStr(g.baseId) || !isStr(g.name) || !SLOTS.includes(g.slot) || !(RARITIES as readonly string[]).includes(g.rarity)) {
      errors.push(`${label} ${g.id} is invalid.`);
    } else if (!Array.isArray(g.affixes) || g.affixes.some((r) => !isObj(r) || !isStr(r.affixId) || !isTier(r.tier))) {
      errors.push(`${label} ${g.id} has invalid affixes.`);
    }
  }
}

function checkTomeList(errors: string[], label: string, list: Tome[]): void {
  for (const t of list) if (!isStr(t.affixId) || !isTier(t.tier)) errors.push(`${label} ${t.id} is invalid.`);
}

function checkMaterials(errors: string[], label: string, m: unknown): void {
  if (!isObj(m)) {
    errors.push(`${label} is missing.`);
    return;
  }
  for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
    if (!isCount(v)) errors.push(`${label}.${k} is not a valid amount.`);
  }
}

/** Shapes that the first validation pass does not cover. Adds errors; repairs missing unique-skill records. */
function checkShapes(errors: string[], warnings: string[], s: GameState, data: GameData): void {
  checkGearList(errors, 'Gear', s.inventory.gear);
  checkTomeList(errors, 'Tome', s.inventory.tomes);
  checkMaterials(errors, 'inventory.materials', s.inventory.materials);

  for (const k of s.skills) {
    if (!isStr(k.name) || (k.source !== 'generated' && k.source !== 'unique') || !ACTIONS.includes(k.action)
      || !ELEMENTS.includes(k.element) || !MODIFIERS.includes(k.modifier) || !isCount(k.uses)
      || !isNum(k.level) || k.level < 1 || !optStr(k.description) || !optStr(k.why)) {
      errors.push(`Skill ${k.id} is invalid.`);
    }
  }
  if (s.tally !== undefined) {
    if (!s.tally || typeof s.tally !== 'object' || Array.isArray(s.tally)) errors.push('tally is invalid.');
    else checkMaterials(errors, 'tally', s.tally);
  }
  for (const g of s.world.gates) {
    if (!(RANKS as readonly string[]).includes(g.rank) || !isNum(g.seed) || !isStr(g.spawnPointId) || typeof g.trial !== 'boolean'
      || (g.weekly !== undefined && (!isStr(g.weekly) || !WEEK_ID.test(g.weekly) || g.tower !== true))) {
      errors.push(`Gate ${g.id} is invalid.`);
    } else if (RANKS.indexOf(g.rank) > RANKS.indexOf(BALANCE.maxRank)) {
      errors.push(`Gate ${g.id} is above the highest rank in this version.`);
    } else if (g.spawnPointId.includes(':') && !regionMap(regionOfSpawn(g.spawnPointId)).gateSpawns.some((p) => p.id === g.spawnPointId)) {
      errors.push(`Gate ${g.id} stands on a spawn point its region does not have.`);
    }
  }

  if (!isObj(s.equipped)) errors.push('equipped is missing.');
  else {
    for (const slot of SLOTS) {
      const v = (s.equipped as Record<string, unknown>)[slot];
      if (v !== null && !isStr(v)) errors.push(`equipped.${slot} is invalid.`);
    }
  }

  const gate = s.world.activeGate;
  if (gate) {
    if (!isStr(gate.gateId) || !isCount(gate.pityAtEntry)) errors.push('world.activeGate is invalid.');
    checkGearList(errors, 'Gate loot gear', gate.loot.gear);
    checkTomeList(errors, 'Gate loot tome', gate.loot.tomes);
    checkMaterials(errors, 'activeGate.loot.materials', gate.loot.materials);
  }

  if (!isObj(s.unique)) {
    errors.push('unique is missing.');
    return;
  }
  for (const def of data.uniqueSkills) {
    const u = s.unique[def.id];
    if (u === undefined) {
      s.unique[def.id] = { counters: {}, hintsShown: 0, unlocked: false };
      warnings.push(`Added missing progress for ${def.name}.`);
    } else if (!isObj(u) || !isObj(u.counters) || !isNum(u.hintsShown) || typeof u.unlocked !== 'boolean') {
      errors.push(`unique.${def.id} is invalid.`);
    }
  }
}

/** The shade roster: ids, known non-boss monsters, levels 1-10, the cap, and active ids that exist. */
function checkShades(errors: string[], s: GameState, data: GameData): void {
  const list: unknown = s.companions;
  const active: unknown = s.activeShades;
  if (list === undefined && active === undefined) return;
  if (!Array.isArray(list) || !Array.isArray(active)) {
    errors.push('Invalid shades.');
    return;
  }
  const normal = new Set(data.monsters.filter((m) => !m.boss).map((m) => m.id));
  const ids = new Set<string>();
  for (const c of list as unknown[]) {
    const e = c as Record<string, unknown>;
    if (!isObj(c) || !isStr(e.id) || ids.has(e.id) || !isStr(e.monsterId) || !normal.has(e.monsterId)
      || !Number.isInteger(e.level) || (e.level as number) < 1 || (e.level as number) > MAX_SHADE_LEVEL || !isCount(e.xp)) {
      errors.push('Invalid shade.');
      return;
    }
    ids.add(e.id);
  }
  if (list.length > ROSTER_CAP) errors.push(`More than ${ROSTER_CAP} shades.`);
  if ((active as unknown[]).some((id) => !isStr(id) || !ids.has(id)) || new Set(active).size !== active.length) {
    errors.push('Invalid active shades.');
  }
}

function checkNumbers(errors: string[], label: string, obj: unknown, keys: readonly string[]): void {
  if (!isObj(obj)) {
    errors.push(`${label} is missing.`);
    return;
  }
  for (const k of keys) {
    if (!isNum((obj as Record<string, unknown>)[k])) errors.push(`${label}.${k} is not a number.`);
  }
}

function checkEntries(errors: string[], label: string, list: unknown): boolean {
  if (!Array.isArray(list)) {
    errors.push(`${label} is not a list.`);
    return false;
  }
  let good = true;
  for (const e of list) {
    if (!isObj(e) || typeof (e as { id?: unknown }).id !== 'string') {
      errors.push(`${label} has an invalid entry.`);
      good = false;
    }
  }
  return good;
}

/**
 * Deep check of a loaded save against the game data. Never throws.
 * errors = structural problems (the save must be rejected).
 * warnings = stale content that was repaired in place (unknown affixes, bases, hotkeys, equipped ids).
 * Also repairs nextId in place if it would reuse an existing id.
 */
export function validateState(s: GameState, data: GameData = DATA): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  try {
    checkNumbers(errors, 'player', s.player, ['xp', 'level', 'statPoints']);
    for (const k of ['xp', 'level', 'statPoints'] as const) {
      if (isNum(s.player[k]) && s.player[k] < 0) errors.push(`player.${k} is negative.`);
    }
    if (s.souls !== undefined && (!Array.isArray(s.souls) || s.souls.some(id=>!Number.isInteger(id)||id<1||id>FLOOR_COUNT)
      || new Set(s.souls).size!==s.souls.length)) errors.push('Invalid souls.');
    if (s.equippedSoul!==undefined && !s.souls?.includes(s.equippedSoul)) errors.push('Unknown soul.');
    const record: unknown = s.bossRecord;
    if (!isObj(record) || Object.values(record as Record<string, unknown>).some((e) => !isObj(e)
      || !Number.isInteger((e as { kills: unknown }).kills) || (e as { kills: number }).kills < 1
      || ((e as { bestMs: unknown }).bestMs !== null && !isCount((e as { bestMs: unknown }).bestMs)))) errors.push('Invalid boss record.');
    const got: unknown = s.achievements;
    if (got !== undefined && (!isObj(got) || Array.isArray(got) || Object.values(got as Record<string, unknown>)
      .some((t) => !isNum(t) || (t as number) <= 0))) errors.push('Invalid achievements.');
    const ranks=s.player.passives;
    if(ranks!==undefined && (!isObj(ranks)||Array.isArray(ranks)||Object.entries(ranks).some(([key,v])=>
      !PASSIVES.some(id=>id===key)||!Number.isInteger(v)||v<1||v>5)))errors.push('Invalid passive skills.');
    for(const [key,max] of [['epicMisses',10],['legendMisses',50]] as const){
      const n=s.loot[key];
      if(n!==undefined && (!Number.isInteger(n)||n<0||n>=max))errors.push('Invalid draw counter.');
    }
    const pending = s.player.pendingSkills;
    if (pending !== undefined && (!Number.isInteger(pending) || pending < 0 || pending >= s.player.level))
      errors.push('Invalid pending skill count.');
    checkNumbers(errors, 'loot', s.loot, ['essence', 'pity']);
    if (s.jobs !== undefined && (!s.jobs || !Number.isInteger(s.jobs.day) || !Array.isArray(s.jobs.counts) ||
      s.jobs.counts.length!==JOBS.length || s.jobs.counts.some((v,i)=>!Number.isInteger(v)||v< -1||v>JOBS[i]!.target))) errors.push('Invalid job progress.');
    if (s.rift !== undefined && (!s.rift || !Number.isInteger(s.rift.day) || !Array.isArray(s.rift.done) || !s.rift.done.every(isStr))) errors.push('Invalid rift record.');
    if (!validFinale(s.finale)) errors.push('Invalid finale record.');
    if (s.loot.prayed !== undefined && typeof s.loot.prayed !== 'boolean') errors.push('Invalid prayer flag.');
    if (!validTutorial(s.tutorial)) errors.push('Invalid tutorial progress.');
    if (!validWeekly(s.weekly)) errors.push('Invalid Weekly Climb record.');
    if (s.codex !== undefined) {
      const c = cleanCodex(s.codex);
      if (!c) errors.push('Invalid codex.');
      else {
        // Unknown ids (from a newer or edited save) are dropped, not refused.
        if (c.dropped > 0) warnings.push(`Dropped ${c.dropped} unknown codex entr${c.dropped === 1 ? 'y' : 'ies'}.`);
        s.codex = c.codex;
      }
    }
    if (s.world.introSeen !== undefined && typeof s.world.introSeen !== 'boolean') errors.push('Invalid intro flag.');
    checkNumbers(errors, 'world', s.world, ['day']);
    for (const [k, v] of [['nextId', s.nextId], ['rngState', s.rngState]] as const) {
      if (!isCount(v)) errors.push(`${k} is not a valid number.`);
    }
    for (const [label, obj, keys] of [
      ['player.stats', s.player.stats, STATS], ['behaviour.tags', s.behaviour.tags, TAGS],
      ['behaviour.thresholdsHit', s.behaviour.thresholdsHit, TAGS],
    ] as const) checkNumbers(errors, label, obj, keys);
    if (!isObj(s.player.masteries)) {
      errors.push('player.masteries is missing.');
    } else {
      for (const a of ACTIVITIES) checkNumbers(errors, `player.masteries.${a}`, s.player.masteries[a], ['level', 'xp']);
    }
    const calling: unknown = s.player.calling;
    if (calling !== undefined && (!(CALLINGS as readonly unknown[]).includes(calling)
      || RANKS.indexOf(s.player.rank) < RANKS.indexOf(CALLING_RANK))) errors.push('Invalid class path.');
    checkShades(errors, s, data);
    if (!(RANKS as readonly string[]).includes(s.player.rank)) errors.push('player.rank is not a known rank.');
    else if (RANKS.indexOf(s.player.rank) > RANKS.indexOf(BALANCE.maxRank)) errors.push('player.rank is above the highest rank in this version.');
    if (s.hotkeys.length !== BALANCE.hotkeySlots) errors.push(`hotkeys must have ${BALANCE.hotkeySlots} slots.`);

    const gate = s.world.activeGate;
    let lootOk = false;
    if (gate === undefined) errors.push('world.activeGate is missing.');
    else if (gate !== null) {
      if (!isObj(gate) || !isObj(gate.loot) || typeof gate.bossKilled !== 'boolean') {
        errors.push('world.activeGate is invalid.');
      } else {
        if(gate.slider!==undefined && (!isSlider(gate)||!validSlide(gate.slider))) errors.push('Invalid sliding puzzle.');
        if(gate.runeWide!==undefined && (gate.runeWide!==true || (gate.floor??1)<3 || gate.runes===undefined)) errors.push('Invalid rune size.');
        if(gate.runes!==undefined && (!Number.isInteger(gate.runes) || !((solver(gate.floor??1,boardSize(gate)).distance[gate.runes]??-1)>=0)))
          errors.push('Invalid rune lock.');
        if(gate.eventUsed!==undefined && typeof gate.eventUsed!=='boolean') errors.push('Invalid encounter.');
        if(gate.path!==undefined && (!PATHS.includes(gate.path) || (gate.floor??1)<2))errors.push('Invalid gate path.');
        // Tower gates climb past B5 (up to MAX_FLOOR); ordinary gates stop at B5.
        const top = s.world.gates.some((g) => g.id === gate.gateId && g.tower) ? MAX_FLOOR : FLOOR_COUNT;
        if (gate.floor !== undefined && (!Number.isInteger(gate.floor) || gate.floor < 1 || gate.floor > top)) errors.push('Invalid dungeon floor.');
        if (gate.climbMs !== undefined && !(isCount(gate.climbMs) && Number.isFinite(gate.climbMs))) errors.push('Invalid climb time.');
        if (gate.opened !== undefined && (!Array.isArray(gate.opened) || gate.opened.some(k => k !== 'cache' && k !== 'vault'))) errors.push('Invalid chest data.');
        lootOk = checkEntries(errors, 'activeGate.loot.gear', gate.loot.gear) && checkEntries(errors, 'activeGate.loot.tomes', gate.loot.tomes);
      }
    }
    const shrines: unknown = s.world.shrines;
    if (!Array.isArray(shrines)) errors.push('world.shrines must be a list.');
    else if (shrines.some((id) => typeof id !== 'string' || !SHRINE_ID.test(id))) errors.push('world.shrines has an invalid shrine id.');
    else if (new Set(shrines).size !== shrines.length) errors.push('world.shrines lists a shrine twice.');
    else if (shrines.some((id) => regionOfShrine(id) === null)) errors.push('world.shrines has a shrine of no known region.');
    if (!isRegion(s.world.region)) errors.push('world.region is not a known region.');
    const visited: unknown = s.world.visited;
    if (!Array.isArray(visited) || visited.some((r) => !isRegion(r)) || new Set(visited).size !== visited.length) {
      errors.push('world.visited must list known regions once each.');
    }
    const listsOk = [
      checkEntries(errors, 'inventory.gear', s.inventory.gear),
      checkEntries(errors, 'inventory.tomes', s.inventory.tomes),
      checkEntries(errors, 'world.gates', s.world.gates),
      checkEntries(errors, 'skills', s.skills),
    ].every(Boolean);
    if (!listsOk || errors.length > 0) return { errors, warnings };
    checkShapes(errors, warnings, s, data);

    const ids: string[] = [
      ...s.inventory.gear.map((g) => g.id), ...s.inventory.tomes.map((t) => t.id),
      ...s.world.gates.map((g) => g.id), ...s.skills.map((k) => k.id),
    ];
    if (lootOk) ids.push(...s.world.activeGate!.loot.gear.map((g) => g.id), ...s.world.activeGate!.loot.tomes.map((t) => t.id));
    if (new Set(ids).size !== ids.length) errors.push('Some gear, tome, gate or skill ids are duplicated.');
    if (errors.length > 0) return { errors, warnings };

    // Repairs: stale content is dropped with a warning, never a rejection.
    const bases = new Set(data.gearBases.map((b) => b.id));
    const affixes = new Set(data.affixes.map((a) => a.id));
    const repairGear = (list: Gear[]): Gear[] => {
      const kept = list.filter((g) => {
        if (bases.has(g.baseId)) return true;
        warnings.push(`Removed gear ${g.id}: unknown base ${g.baseId}.`);
        return false;
      });
      for (const g of kept) {
        g.affixes = g.affixes.filter((r) => {
          if (affixes.has(r.affixId)) return true;
          warnings.push(`Removed unknown affix ${r.affixId} from gear ${g.id}.`);
          return false;
        });
      }
      return kept;
    };
    const repairTomes = (list: Tome[]): Tome[] => list.filter((t) => {
      if (affixes.has(t.affixId)) return true;
      warnings.push(`Removed tome ${t.id}: unknown affix ${t.affixId}.`);
      return false;
    });
    s.inventory.gear = repairGear(s.inventory.gear);
    s.inventory.tomes = repairTomes(s.inventory.tomes);
    if (lootOk) {
      const loot = s.world.activeGate!.loot;
      loot.gear = repairGear(loot.gear);
      loot.tomes = repairTomes(loot.tomes);
    }
    const gearIds = new Set(s.inventory.gear.map((g) => g.id));
    const equipped = s.equipped as Record<string, string | null>;
    for (const slot of Object.keys(equipped)) {
      if (equipped[slot] !== null && !gearIds.has(equipped[slot]!)) {
        warnings.push(`Unequipped ${slot}: gear ${String(equipped[slot])} no longer exists.`);
        equipped[slot] = null;
      }
    }
    const skillIds = new Set(s.skills.map((k) => k.id));
    s.hotkeys = s.hotkeys.map((h, i) => {
      if (h === null || skillIds.has(h)) return h;
      warnings.push(`Cleared hotkey ${i + 1}: unknown skill ${String(h)}.`);
      return null;
    });

    // Too many active shades for the rank: keep the first ones rather than refuse the save.
    const trimmed = trimActiveShades(s);
    if (trimmed > 0) warnings.push(`Rested ${trimmed} shade(s): not enough active slots.`);

    // Never hand out an id that already exists. Loot held in the active gate counts too.
    const all = [...s.inventory.gear, ...s.inventory.tomes, ...s.world.gates, ...s.skills, ...(s.companions ?? [])].map((x) => x.id);
    if (lootOk) all.push(...s.world.activeGate!.loot.gear.map((g) => g.id), ...s.world.activeGate!.loot.tomes.map((t) => t.id));
    for (const id of all) {
      const m = /(\d+)$/.exec(id);
      if (m && Number(m[1]) >= s.nextId) s.nextId = Number(m[1]) + 1;
    }
  } catch {
    errors.push('Save file is invalid.');
  }
  return { errors, warnings };
}

export function exportSave(state: GameState): string {
  return JSON.stringify(state);
}

export function importSave(text: string, migrations: Record<number, Migration> = MIGRATIONS, data: GameData = DATA): Result<GameState> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('Save file is not valid JSON.');
  }
  if (!raw || typeof raw.version !== 'number') return fail('Save file has no version.');
  let migrated: unknown;
  try {
    migrated = migrate(raw, migrations);
  } catch (e) {
    return fail((e as Error).message);
  }
  try {
    if (!looksLikeGameState(migrated)) return fail('Save file is missing required fields.');
    const { errors, warnings } = validateState(migrated, data);
    if (errors.length > 0) return fail(`Save file is invalid: ${errors.join(' ')}`);
    return ok(migrated, warnings.map((message): Notice => ({ type: 'warning', message })));
  } catch {
    return fail('Save file is invalid.');
  }
}

/** Writes to the slot that is not the latest, then points `latest` at it. */
export function writeSave(store: SaveStore, state: GameState): void {
  const slot = store.getItem(SAVE_KEYS.latest) === SAVE_KEYS.a ? SAVE_KEYS.b : SAVE_KEYS.a;
  // Never overwrite a save from a newer game version without keeping a copy.
  const old = store.getItem(slot);
  if (old !== null && store.getItem(SAVE_KEYS.newer) === null && isNewerSave(old)) store.setItem(SAVE_KEYS.newer, old);
  store.setItem(slot, exportSave(state));
  store.setItem(SAVE_KEYS.latest, slot);
}

function isNewerSave(text: string): boolean {
  try {
    const raw = JSON.parse(text);
    return !!raw && typeof raw.version === 'number' && raw.version > SAVE_VERSION;
  } catch {
    return false;
  }
}

/**
 * Loads the latest save; if it is damaged or missing, keeps a copy and loads the other slot.
 * A save from a newer game version is never treated as damaged: it is copied to SAVE_KEYS.newer.
 * When this returns state null with notices, the caller must NOT call writeSave until the
 * player has chosen what to do (update the game, import a file, or start a new game).
 */
export function loadSave(store: SaveStore, migrations: Record<number, Migration> = MIGRATIONS, data: GameData = DATA): { state: GameState | null; notices: Notice[] } {
  const latest = store.getItem(SAVE_KEYS.latest);
  const pointerMissing = latest === null;
  if (pointerMissing && store.getItem(SAVE_KEYS.a) === null && store.getItem(SAVE_KEYS.b) === null) {
    return { state: null, notices: [] };
  }
  const first = latest ?? SAVE_KEYS.a;
  const order = first === SAVE_KEYS.a ? [SAVE_KEYS.a, SAVE_KEYS.b] : [SAVE_KEYS.b, SAVE_KEYS.a];

  let firstProblem: 'missing' | 'damaged' | null = pointerMissing ? 'missing' : null;
  let keptCorrupt = false;
  const problems: string[] = [];
  for (let i = 0; i < order.length; i++) {
    const key = order[i]!;
    const text = store.getItem(key);
    if (text === null) {
      if (i === 0 && !pointerMissing) firstProblem = 'missing';
      continue;
    }
    if (isNewerSave(text)) {
      store.setItem(SAVE_KEYS.newer, text);
      return {
        state: null,
        notices: [{ type: 'warning', message: 'This save was made by a newer version of the game. Update the game to open it. The save was copied and left untouched.' }],
      };
    }
    const r = importSave(text, migrations, data);
    if (r.ok) {
      if (i === 0 && !pointerMissing) return { state: r.value, notices: r.notices };
      store.setItem(SAVE_KEYS.latest, key);
      const why =
        firstProblem === 'missing'
          ? 'The latest save slot was missing, so the other save was loaded.'
          : 'Your latest save was damaged, so the previous save was loaded. The damaged copy was kept.';
      return { state: r.value, notices: [{ type: 'warning', message: why }, ...r.notices] };
    }
    problems.push(r.reason);
    if (!keptCorrupt) {
      store.setItem(SAVE_KEYS.corrupt, text);
      keptCorrupt = true;
    }
    if (i === 0 && !pointerMissing) firstProblem = 'damaged';
  }

  return {
    state: null,
    notices: [{ type: 'warning', message: 'No readable save was found. The damaged copy was kept; choose whether to start a new game.' + (problems.length > 0 ? ` Problems found: ${problems.join(' | ')}` : '') }],
  };
}

/** In-memory SaveStore for tests and for running without a browser. */
export function memoryStore(): SaveStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
  };
}
