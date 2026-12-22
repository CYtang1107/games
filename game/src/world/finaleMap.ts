import { TILE } from '../game/tuning';
import type { Grid, Point, TileKind } from './map';

/** Floor size of the arena behind the First Gate, in tiles, and the rock around it (the view is 30 x 17). */
const W = 22, H = 16, SIDE = 7, TOP = 5, BOTTOM = 4;

export interface FinaleMap extends Grid {
  /** Middle positions are half tiles. */
  entrance: Point;
  boss: Point;
  /** The middle of the Gate, in the wall above the floor. */
  gate: Point;
  /** Ten banked lanterns, one per winter. */
  lanterns: Point[];
}

export function buildFinaleMap(): FinaleMap {
  const width = W + SIDE * 2, height = H + TOP + BOTTOM;
  const tiles: TileKind[][] = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) =>
    x >= SIDE && x < SIDE + W && y >= TOP && y < TOP + H ? 'cave' : 'rock'));
  // The floor is an even number of tiles wide, so its middle is between two of them.
  const mid = SIDE + W / 2 - 0.5;
  // Five down each side, close to the walls and out of the way.
  const lanterns = [0, 1, 2, 3, 4].flatMap((i) => [{ x: SIDE, y: TOP + 1 + i * 3 }, { x: SIDE + W - 1, y: TOP + 1 + i * 3 }]);
  return { width, height, tiles, entrance: { x: mid, y: TOP + H - 3 }, boss: { x: mid, y: TOP + 2 }, gate: { x: mid, y: TOP - 1 }, lanterns };
}

/** The floor's edges in world pixels. */
export function finaleArena(): { west: number; east: number; north: number; south: number } {
  return { west: SIDE * TILE, east: (SIDE + W) * TILE, north: TOP * TILE, south: (TOP + H) * TILE };
}
