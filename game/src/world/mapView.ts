import { CELL_H, CELL_W, type DungeonMap } from './dungeonMap';
import type { TileKind } from './map';

/** Map colour of each tile kind. */
export const MAP_COLORS: Readonly<Record<TileKind, number>> = {
  grass: 0x4c8a3c, tree: 0x24502a, water: 0x2f6fa8, bridge: 0x9a7445, rock: 0x4a3a34,
  cave: 0xc8955c, ore: 0xd08a3c, wall: 0x7a5a3a, floor: 0xb08a5a, anvil: 0xff9a40,
};

/** Colour of map tiles not yet seen. */
export const FOG_COLOR = 0x0a0a12;

/** The room whose cell holds this tile (its walls and doors included), or null. */
export function roomAt(m: DungeonMap, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= m.width || y >= m.height) return null;
  const cx = Math.floor(x / CELL_W);
  const cy = Math.floor(y / CELL_H);
  const room = m.rooms.find((r) => Math.floor(r.center.x / CELL_W) === cx && Math.floor(r.center.y / CELL_H) === cy);
  return room ? room.id : null;
}

/** Is this tile in a room the player has entered? */
export function revealed(m: DungeonMap, visited: readonly number[], x: number, y: number): boolean {
  const r = roomAt(m, x, y);
  return r !== null && visited.includes(r);
}
