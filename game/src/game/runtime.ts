import type { Session } from './session';

export interface HotkeyView {
  slot: number;
  label: string;
  /** 0 = just used, 1 = ready. */
  ready: number;
  empty: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  prompt: string;
  hotkeys: HotkeyView[];
  boss: { name: string; hp: number; maxHp: number } | null;
}

/** What the UI needs from whichever scene the player is in (home or a gate). */
export interface PlayScene {
  readonly player?: { hp: number };
  uiOpen: boolean;
  hud(): HudState;
}

let current: Session | null = null;
let play: PlayScene | null = null;

export function setSession(s: Session): void {
  current = s;
}

/** The running session. Scenes call this after BootScene has set it. */
export function session(): Session {
  if (!current) throw new Error('The game session has not started yet.');
  return current;
}

export function setPlayScene(s: PlayScene): void {
  play = s;
}

/** The scene the player is in now, or null before the first one starts. */
export function playScene(): PlayScene | null {
  return play;
}
