import { DATA, type GameData } from '../data';
import { BALANCE } from '../data/balance';
import { fail, ok, type Notice, type Result } from './notices';
import { SAVE_VERSION } from './state';
import { ACTIVITIES, RANKS, STATS, TAGS, type GameState } from './types';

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
export const MIGRATIONS: Record<number, Migration> = {};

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

function checkNumbers(errors: string[], label: string, obj: unknown, keys: readonly string[]): void {
  if (!obj || typeof obj !== 'object') {
    errors.push(`${label} is missing.`);
    return;
  }
  for (const k of keys) {
    if (!isNum((obj as Record<string, unknown>)[k])) errors.push(`${label}.${k} is not a number.`);
  }
}

/**
 * Deep check of a loaded save against the game data. Returns a list of problems (empty = fine).
 * Also repairs nextId in place if it would reuse an existing id.
 */
export function validateState(s: GameState, data: GameData = DATA): string[] {
  const errors: string[] = [];
  checkNumbers(errors, 'player.stats', s.player.stats, STATS);
  checkNumbers(errors, 'behaviour.tags', s.behaviour.tags, TAGS);
  checkNumbers(errors, 'behaviour.thresholdsHit', s.behaviour.thresholdsHit, TAGS);
  if (!s.player.masteries || typeof s.player.masteries !== 'object') {
    errors.push('player.masteries is missing.');
  } else {
    for (const a of ACTIVITIES) {
      checkNumbers(errors, `player.masteries.${a}`, s.player.masteries[a], ['level', 'xp']);
    }
  }
  if (!(RANKS as readonly string[]).includes(s.player.rank)) errors.push('player.rank is not a known rank.');
  if (s.hotkeys.length !== BALANCE.hotkeySlots) errors.push(`hotkeys must have ${BALANCE.hotkeySlots} slots.`);
  if (s.world.activeGate === undefined) errors.push('world.activeGate is missing.');
  else if (s.world.activeGate !== null && typeof s.world.activeGate !== 'object') errors.push('world.activeGate is invalid.');

  const gearIds = new Set(s.inventory.gear.map((g) => g.id));
  for (const [slot, id] of Object.entries(s.equipped ?? {})) {
    if (id !== null && !gearIds.has(id as string)) errors.push(`Equipped ${slot} points to missing gear.`);
  }
  const bases = new Set(data.gearBases.map((b) => b.id));
  const affixes = new Set(data.affixes.map((a) => a.id));
  for (const g of s.inventory.gear) {
    if (!bases.has(g.baseId)) errors.push(`Gear ${g.id} has unknown base ${g.baseId}.`);
    for (const r of g.affixes ?? []) {
      if (!affixes.has(r.affixId)) errors.push(`Gear ${g.id} has unknown affix ${r.affixId}.`);
    }
  }
  for (const t of s.inventory.tomes) {
    if (!affixes.has(t.affixId)) errors.push(`Tome ${t.id} has unknown affix ${t.affixId}.`);
  }

  const ids: string[] = [
    ...s.inventory.gear.map((g) => g.id),
    ...s.inventory.tomes.map((t) => t.id),
    ...s.world.gates.map((g) => g.id),
  ];
  const unique = new Set(ids);
  if (unique.size !== ids.length) errors.push('Some gear, tome or gate ids are duplicated.');

  // Repair: never hand out an id that already exists. Loot held in the active gate counts too.
  const loot = s.world.activeGate?.loot;
  const all = [...ids, ...(loot ? [...loot.gear.map((g) => g.id), ...loot.tomes.map((t) => t.id)] : [])];
  for (const id of all) {
    const m = /(\d+)$/.exec(id);
    if (m && Number(m[1]) >= s.nextId) s.nextId = Number(m[1]) + 1;
  }
  return errors;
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
  if (!looksLikeGameState(migrated)) return fail('Save file is missing required fields.');
  const problems = validateState(migrated, data);
  if (problems.length > 0) return fail(`Save file is invalid: ${problems.join(' ')}`);
  return ok(migrated);
}

/** Writes to the slot that is not the latest, then points `latest` at it. */
export function writeSave(store: SaveStore, state: GameState): void {
  const slot = store.getItem(SAVE_KEYS.latest) === SAVE_KEYS.a ? SAVE_KEYS.b : SAVE_KEYS.a;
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
      if (i === 0 && !pointerMissing) return { state: r.value, notices: [] };
      store.setItem(SAVE_KEYS.latest, key);
      const why =
        firstProblem === 'missing'
          ? 'The latest save slot was missing, so the other save was loaded.'
          : 'Your latest save was damaged, so the previous save was loaded. The damaged copy was kept.';
      return { state: r.value, notices: [{ type: 'warning', message: why }] };
    }
    if (!keptCorrupt) {
      store.setItem(SAVE_KEYS.corrupt, text);
      keptCorrupt = true;
    }
    if (i === 0 && !pointerMissing) firstProblem = 'damaged';
  }

  return {
    state: null,
    notices: [{ type: 'warning', message: 'No readable save was found. The damaged copy was kept; choose whether to start a new game.' }],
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
