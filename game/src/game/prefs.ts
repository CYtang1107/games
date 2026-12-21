/**
 * Display choices: fullscreen, screen shake and reduced motion. Kept in the browser (like zoom,
 * language and sound), never in the save, and they change nothing in play.
 */
export const DISPLAY_KEY = 'ascent.display';
export interface DisplayPrefs {
  fullscreen: boolean;
  shake: boolean;
  /** null: follow the system's "reduce motion" setting. */
  reduceMotion: boolean | null;
}
export const DEFAULT_DISPLAY: Readonly<DisplayPrefs> = Object.freeze({ fullscreen: false, shake: true, reduceMotion: null });

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export function readDisplay(store: Pick<Store, 'getItem'>): DisplayPrefs {
  try {
    const v = JSON.parse(store.getItem(DISPLAY_KEY) ?? 'null') as Partial<DisplayPrefs> | null;
    if (v && typeof v.fullscreen === 'boolean' && typeof v.shake === 'boolean' && (v.reduceMotion === null || typeof v.reduceMotion === 'boolean')) {
      return { fullscreen: v.fullscreen, shake: v.shake, reduceMotion: v.reduceMotion };
    }
  } catch {
    // Damaged: fall back to the defaults.
  }
  return { ...DEFAULT_DISPLAY };
}

export function writeDisplay(store: Pick<Store, 'setItem'>, p: DisplayPrefs): void {
  try {
    store.setItem(DISPLAY_KEY, JSON.stringify(p));
  } catch {
    // Storage full or blocked: the choice lasts until the page closes.
  }
}

/** The player's choice, else what the system asks for. */
export const motionReduced = (p: DisplayPrefs, systemSays: boolean): boolean => p.reduceMotion ?? systemSays;

/** Show my name on boards (the Weekly Climb board): on unless the player turned it off. */
export const BOARD_NAME_KEY = 'ascent.boardName';
export function readBoardName(store: Pick<Store, 'getItem'>): boolean {
  try {
    return store.getItem(BOARD_NAME_KEY) !== '0';
  } catch {
    return true;
  }
}
export function writeBoardName(store: Pick<Store, 'setItem'>, on: boolean): void {
  try {
    store.setItem(BOARD_NAME_KEY, on ? '1' : '0');
  } catch {
    // Storage full or blocked: the choice lasts until the page closes.
  }
}

let live: DisplayPrefs = { ...DEFAULT_DISPLAY };
/** The choices in force now. */
export const display = (): Readonly<DisplayPrefs> => live;
export function loadDisplay(store: Pick<Store, 'getItem'>): DisplayPrefs {
  live = readDisplay(store);
  return live;
}
export function setDisplay(p: DisplayPrefs, store: Pick<Store, 'setItem'>): void {
  live = { ...p };
  writeDisplay(store, live);
}
