/**
 * Keyboard bindings: a main and a second key for each action, by Phaser key name ('W', 'SPACE', ...).
 * Kept in the browser (like zoom and language), never in the save. The mouse buttons are not bindable.
 */
export const BINDINGS_KEY = 'ascent.keys';
export const ACTIONS = [
  'up', 'down', 'left', 'right', 'attack', 'guard', 'roll', 'interact',
  'skill1', 'skill2', 'skill3', 'skill4', 'soul', 'system', 'map',
] as const;
export type Action = (typeof ACTIONS)[number];
export type Bindings = Record<Action, readonly [string, string | null]>;
export type Slot = 0 | 1;

export const DEFAULT_BINDINGS: Bindings = Object.freeze({
  up: ['W', 'UP'], down: ['S', 'DOWN'], left: ['A', 'LEFT'], right: ['D', 'RIGHT'],
  attack: ['SPACE', 'J'], guard: ['Q', null], roll: ['SHIFT', 'K'], interact: ['E', null],
  skill1: ['ONE', null], skill2: ['TWO', null], skill3: ['THREE', null], skill4: ['FOUR', null],
  soul: ['R', null], system: ['TAB', 'I'], map: ['M', null],
});

/** Menu keys and the fixed hotkeys (fullscreen, mute, hide keys, zoom): never bindable. */
export const RESERVED: readonly string[] = ['ESC', 'ENTER', 'BACKSPACE', 'DELETE', 'F11', 'N', 'H', 'PLUS', 'MINUS', 'NUMPAD_ADD', 'NUMPAD_SUBTRACT'];

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export type Refusal = { ok: false; reason: 'reserved' } | { ok: false; reason: 'taken'; by: Action } | { ok: false; reason: 'main' };
export type Change = { ok: true; value: Bindings } | Refusal;

const KEY_NAME = /^[A-Z0-9_]+$/;

/** Every action present, every main key set, no reserved key, and no key used twice. */
export function validBindings(x: unknown): x is Bindings {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  if (Object.keys(o).length !== ACTIONS.length) return false;
  const seen = new Set<string>();
  for (const a of ACTIONS) {
    const v = o[a];
    if (!Array.isArray(v) || v.length !== 2) return false;
    const [main, second] = v as unknown[];
    if (typeof main !== 'string') return false;
    for (const k of second === null ? [main] : [main, second]) {
      if (typeof k !== 'string' || !KEY_NAME.test(k) || RESERVED.includes(k) || seen.has(k)) return false;
      seen.add(k);
    }
  }
  return true;
}

export function readBindings(store: Pick<Store, 'getItem'>): Bindings {
  try {
    const v: unknown = JSON.parse(store.getItem(BINDINGS_KEY) ?? 'null');
    if (validBindings(v)) return v;
  } catch {
    // Damaged: fall back to the defaults.
  }
  return { ...DEFAULT_BINDINGS };
}

export function writeBindings(store: Pick<Store, 'setItem'>, b: Bindings): void {
  try {
    store.setItem(BINDINGS_KEY, JSON.stringify(b));
  } catch {
    // Storage full or blocked: the bindings last until the page closes.
  }
}

export const keysFor = (b: Bindings, a: Action): string[] => b[a].filter((k): k is string => k !== null);
export const actionForKey = (b: Bindings, key: string): Action | null => ACTIONS.find((a) => b[a].includes(key)) ?? null;

/** Put `key` in one slot of `action`. Another action's key is refused; this action's other key swaps. */
export function rebind(b: Bindings, action: Action, slot: Slot, key: string): Change {
  if (RESERVED.includes(key)) return { ok: false, reason: 'reserved' };
  const by = actionForKey(b, key);
  if (by !== null && by !== action) return { ok: false, reason: 'taken', by };
  const pair: (string | null)[] = [...b[action]];
  const other: Slot = slot === 0 ? 1 : 0;
  if (pair[other] === key) {
    // Already this action's other key: swap them (or nothing to do when this slot is empty).
    if (pair[slot] === null) return { ok: true, value: b };
    pair[other] = pair[slot]!;
  }
  pair[slot] = key;
  return { ok: true, value: { ...b, [action]: [pair[0]!, pair[1] ?? null] } };
}

/** Empty the second key of an action (the main key cannot be empty). */
export function clearSlot(b: Bindings, action: Action, slot: Slot): Change {
  if (slot === 0) return { ok: false, reason: 'main' };
  return { ok: true, value: { ...b, [action]: [b[action][0], null] } };
}

const WORDS: Record<string, string> = {
  ZERO: '0', ONE: '1', TWO: '2', THREE: '3', FOUR: '4', FIVE: '5', SIX: '6', SEVEN: '7', EIGHT: '8', NINE: '9',
  BACKTICK: '`', COMMA: ',', PERIOD: '.', FORWARD_SLASH: '/', BACK_SLASH: '\\', SEMICOLON: ';', QUOTES: "'",
  OPEN_BRACKET: '[', CLOSED_BRACKET: ']', CTRL: 'Ctrl', ALT: 'Alt', CAPS_LOCK: 'Caps', PAGE_UP: 'PgUp', PAGE_DOWN: 'PgDn',
};

/** A key name as people write it: SPACE -> Space, ONE -> 1, NUMPAD_ONE -> Num 1. */
export function keyLabel(name: string): string {
  if (WORDS[name]) return WORDS[name];
  if (name.startsWith('NUMPAD_')) return `Num ${keyLabel(name.slice(7))}`;
  if (name.length === 1) return name;
  return name.charAt(0) + name.slice(1).toLowerCase().replace(/_/g, ' ');
}

/** The move keys in one label: 'WASD' when they are single letters, else 'Up/Left/Down/Right'. */
export function moveLabel(b: Bindings): string {
  const labels = (['up', 'left', 'down', 'right'] as const).map((a) => keyLabel(b[a][0]));
  return labels.every((l) => l.length === 1) ? labels.join('') : labels.join('/');
}

/** The key name for a browser key code, from Phaser's key table. */
export function keyNameFromCode(code: number, table: Readonly<Record<string, number>>): string | null {
  for (const [name, c] of Object.entries(table)) if (c === code) return name;
  return null;
}

let live: Bindings = { ...DEFAULT_BINDINGS };
let version = 0;
/** The bindings in force now. */
export const bindings = (): Bindings => live;
/** Goes up on every change, so readers can re-add their keys. */
export const bindingsVersion = (): number => version;
export function loadBindings(store: Pick<Store, 'getItem'>): Bindings {
  live = readBindings(store);
  version++;
  return live;
}
export function setBindings(b: Bindings, store: Pick<Store, 'setItem'>): void {
  live = { ...b };
  version++;
  writeBindings(store, live);
}
export function resetBindings(store: Pick<Store, 'setItem'>): void {
  setBindings({ ...DEFAULT_BINDINGS }, store);
}
