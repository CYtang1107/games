import type { Grid, Point, TileKind } from '../world/map';
import type { Session } from './session';

export interface HotkeyView {
  slot: number;
  label: string;
  /** 0 = just used, 1 = ready. */
  ready: number;
  empty: boolean;
  /** The equipped weapon kind matches the skill's signature weapon (+30% power). */
  match?: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  prompt: string;
  hotkeys: HotkeyView[];
  boss: { name: string; hp: number; maxHp: number } | null;
  /** Arrows in the bag while a bow is equipped, else null. */
  arrows: number | null;
  /** Ascension Tower floor and modifiers, or null outside the tower. */
  tower?: string | null;
}

export interface MapMarker {
  x: number;
  y: number;
  kind: 'chest' | 'deeper' | 'gate' | 'trial' | 'anvil' | 'draw' | 'ore' | 'spent' | 'portal' | 'clear' | 'boss' | 'shrine' | 'shrine_off' | 'road' | 'rift' | 'finale';
  /** For a road: the region it leads to. */
  to?: string;
}

/** What the map shows of the scene the player is in. All positions are in tiles. */
export interface MapView {
  grid: Grid;
  /** Changes whenever the terrain or the explored area changes, so the UI knows to repaint. */
  version: number;
  /** Is this tile shown? (Inside gates, only explored rooms are.) */
  known(x: number, y: number): boolean;
  player: Point;
  markers: MapMarker[];
  title: string;
  /** Map colours that differ from the usual ones (the Highlands' ash and lava). */
  colors?: Partial<Record<TileKind, number>>;
}

/** What the death screen shows. */
export interface DeathInfo {
  /** The monster that landed the last blow, if known. */
  cause: string | null;
  /** True when the death also lost a gate's loot. */
  lootLost: boolean;
  /** Attuned shrines to wake at, nearest first. */
  choices: { id: string; name: string }[];
}

/** What the UI needs from whichever scene the player is in (home or a gate). */
export interface PlayScene {
  readonly player?: { hp: number };
  /** True from the moment HP hits 0 until the player respawns. */
  readonly dead?: boolean;
  uiOpen: boolean;
  readonly introducingBoss?: boolean;
  /** A place with its own name and music that is neither a region nor a gate. */
  readonly place?: 'finale';
  /** A spoken line stands where the System log is drawn. */
  readonly speaking?: boolean;
  pauseForChoice(paused: boolean): void;
  hud(): HudState;
  mapView(): MapView;
  /** Set the world camera's zoom. The HUD stays at 1×. */
  applyZoom(zoom: number): void;
  /** Leave the death screen: wake beside this shrine (an unknown id wakes at the first shrine). */
  respawn(shrineId: string): void;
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
