import { SAVE_KEYS, type SaveStore } from '../core/save';
import { DAY_CLOCK_KEY, GATE_RUN_KEY } from '../game/session';

/** What goes to the cloud: the browser save keys, plus a summary for the title screen. */
export interface CloudBundle {
  v: 1;
  /** The latest save text, as stored in the slot SAVE_KEYS.latest points at. */
  save: string;
  dayClock: string | null;
  gateRun: string | null;
  /** ms since epoch, when this bundle was made. */
  savedAt: number;
  summary: { level: number; rank: string; day: number };
}

export type Decision =
  | { kind: 'new' }
  | { kind: 'useLocal'; upload: boolean }
  | { kind: 'useCloud' }
  | { kind: 'ask'; local: CloudBundle; cloud: CloudBundle };

/** The latest save text, picked the way loadSave picks it: the pointer, then slot a, then slot b. */
function latestSave(store: SaveStore): string | null {
  const latest = store.getItem(SAVE_KEYS.latest);
  if (latest === SAVE_KEYS.a || latest === SAVE_KEYS.b) {
    const text = store.getItem(latest);
    if (text !== null) return text;
  }
  return store.getItem(SAVE_KEYS.a) ?? store.getItem(SAVE_KEYS.b);
}

function summarise(save: string): CloudBundle['summary'] {
  try {
    const s = JSON.parse(save);
    const level = s?.player?.level;
    const rank = s?.player?.rank;
    const day = s?.world?.day;
    if (typeof level === 'number' && typeof rank === 'string' && typeof day === 'number') return { level, rank, day };
  } catch {
    // fall through
  }
  return { level: 0, rank: '?', day: 0 };
}

export function bundleFromStore(store: SaveStore, now: number): CloudBundle | null {
  const save = latestSave(store);
  if (save === null) return null;
  return {
    v: 1,
    save,
    dayClock: store.getItem(DAY_CLOCK_KEY),
    gateRun: store.getItem(GATE_RUN_KEY),
    savedAt: now,
    summary: summarise(save),
  };
}

/** Put a bundle in the browser store so loadSave reads it next. */
export function writeBundleToStore(store: SaveStore, b: CloudBundle): void {
  store.setItem(SAVE_KEYS.a, b.save);
  store.setItem(SAVE_KEYS.latest, SAVE_KEYS.a);
  if (b.dayClock !== null) store.setItem(DAY_CLOCK_KEY, b.dayClock);
  if (b.gateRun !== null) store.setItem(GATE_RUN_KEY, b.gateRun);
}

/** FNV-1a 32-bit, as 8 hex characters. */
export function hashText(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const strOrNull = (x: unknown): boolean => x === null || typeof x === 'string';

/** Is something read from the cloud a bundle? Anything else counts as no cloud save. */
export function isBundle(x: unknown): x is CloudBundle {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const b = x as Record<string, unknown>;
  const sum = b.summary as Record<string, unknown> | null | undefined;
  return b.v === 1 && typeof b.save === 'string' && b.save.length > 0
    && strOrNull(b.dayClock) && strOrNull(b.gateRun) && isNum(b.savedAt)
    && !!sum && typeof sum === 'object' && isNum(sum.level) && typeof sum.rank === 'string' && isNum(sum.day);
}

/** Which save to play, from the browser bundle, the cloud bundle and the hash of the save last synced. */
export function decide(local: CloudBundle | null, cloud: CloudBundle | null, lastSyncedHash: string | null): Decision {
  if (!local && !cloud) return { kind: 'new' };
  if (!cloud) return { kind: 'useLocal', upload: true };
  if (!local) return { kind: 'useCloud' };
  const lh = hashText(local.save);
  const ch = hashText(cloud.save);
  if (lh === ch) return { kind: 'useLocal', upload: false };
  if (lastSyncedHash !== null && ch === lastSyncedHash) return { kind: 'useLocal', upload: true };
  if (lastSyncedHash !== null && lh === lastSyncedHash) return { kind: 'useCloud' };
  return { kind: 'ask', local, cloud };
}
