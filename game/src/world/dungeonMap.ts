import type { Dungeon } from '../core/gates/dungeon';
import type { Point, TileKind } from './map';

/** Each room fills one cell of CELL_W × CELL_H tiles: a rock border around a cave floor. */
export const CELL_W = 16;
export const CELL_H = 12;

export interface DungeonRoomLayout {
  id: number;
  kind: 'entrance' | 'normal' | 'boss';
  center: Point;
  /** One tile per monster, in the order of the room's monsterIds. */
  monsterSpots: Point[];
  /** Tiles that hold an ore node. */
  oreSpots: Point[];
}

export interface DungeonMap {
  width: number;
  height: number;
  tiles: TileKind[][];
  rooms: DungeonRoomLayout[];
  entrance: Point;
  boss: Point;
}

const MONSTER_OFFSETS: readonly [number, number][] = [[-4, -2], [4, 2], [4, -2], [-4, 2]];
const ORE_OFFSETS: readonly [number, number][] = [[-6, -4], [6, 4]];

export function buildDungeonMap(d: Dungeon): DungeonMap {
  const minX = Math.min(...d.rooms.map((r) => r.x));
  const minY = Math.min(...d.rooms.map((r) => r.y));
  const maxX = Math.max(...d.rooms.map((r) => r.x));
  const maxY = Math.max(...d.rooms.map((r) => r.y));
  const width = (maxX - minX + 1) * CELL_W;
  const height = (maxY - minY + 1) * CELL_H;
  const tiles: TileKind[][] = Array.from({ length: height }, () => Array.from({ length: width }, (): TileKind => 'rock'));

  const centers = d.rooms.map((r) => ({ x: (r.x - minX) * CELL_W + CELL_W / 2, y: (r.y - minY) * CELL_H + CELL_H / 2 }));

  // Floors.
  d.rooms.forEach((r) => {
    const ox = (r.x - minX) * CELL_W;
    const oy = (r.y - minY) * CELL_H;
    for (let y = oy + 1; y < oy + CELL_H - 1; y++) for (let x = ox + 1; x < ox + CELL_W - 1; x++) tiles[y]![x] = 'cave';
  });

  // Three-tile-wide doors between neighbouring rooms, cut along the line between their centres.
  for (const r of d.rooms) {
    for (const n of r.neighbors) {
      if (n < r.id) continue;
      const a = centers[r.id]!;
      const b = centers[n]!;
      if (a.y === b.y) {
        for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) for (let dy = -1; dy <= 1; dy++) tiles[a.y + dy]![x] = 'cave';
      } else {
        for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let dx = -1; dx <= 1; dx++) tiles[y]![a.x + dx] = 'cave';
      }
    }
  }

  const rooms: DungeonRoomLayout[] = d.rooms.map((r) => {
    const c = centers[r.id]!;
    const monsterSpots = r.kind === 'boss'
      ? r.monsterIds.map(() => ({ ...c }))
      : r.monsterIds.map((_, i) => {
        const [dx, dy] = MONSTER_OFFSETS[i % MONSTER_OFFSETS.length]!;
        return { x: c.x + dx, y: c.y + dy };
      });
    const oreSpots = ORE_OFFSETS.slice(0, r.oreNodes).map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }));
    for (const p of oreSpots) tiles[p.y]![p.x] = 'ore';
    return { id: r.id, kind: r.kind, center: { ...c }, monsterSpots, oreSpots };
  });

  return { width, height, tiles, rooms, entrance: { ...centers[d.entranceId]! }, boss: { ...centers[d.bossId]! } };
}
