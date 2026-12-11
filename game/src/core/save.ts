import { fail, ok, type Notice, type Result } from './notices';
import { SAVE_VERSION } from './state';
import type { GameState } from './types';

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

export function exportSave(state: GameState): string {
  return JSON.stringify(state);
}

export function importSave(text: string, migrations: Record<number, Migration> = MIGRATIONS): Result<GameState> {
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
  return ok(migrated);
}

/** Writes to the slot that is not the latest, then points `latest` at it. */
export function writeSave(store: SaveStore, state: GameState): void {
  const slot = store.getItem(SAVE_KEYS.latest) === SAVE_KEYS.a ? SAVE_KEYS.b : SAVE_KEYS.a;
  store.setItem(slot, exportSave(state));
  store.setItem(SAVE_KEYS.latest, slot);
}

/**
 * Loads the latest save; if it is damaged, keeps a copy and loads the other slot.
 * Returns state null with a warning (never a silent new game) if nothing is readable.
 */
export function loadSave(store: SaveStore, migrations: Record<number, Migration> = MIGRATIONS): { state: GameState | null; notices: Notice[] } {
  const latest = store.getItem(SAVE_KEYS.latest);
  if (!latest) return { state: null, notices: [] };
  const other = latest === SAVE_KEYS.a ? SAVE_KEYS.b : SAVE_KEYS.a;

  const first = store.getItem(latest);
  if (first !== null) {
    const r = importSave(first, migrations);
    if (r.ok) return { state: r.value, notices: [] };
    store.setItem(SAVE_KEYS.corrupt, first);
  }

  const second = store.getItem(other);
  if (second !== null) {
    const r = importSave(second, migrations);
    if (r.ok) {
      return {
        state: r.value,
        notices: [{ type: 'warning', message: 'Your latest save was damaged, so the previous save was loaded. The damaged copy was kept.' }],
      };
    }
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
