import { BALANCE } from '../../data/balance';
import type { MonsterDef } from '../../data/monsters';
import { Rng } from '../rng';
import type { Rank } from '../types';

export interface Room {
  id: number;
  x: number;
  y: number;
  kind: 'entrance' | 'normal' | 'boss';
  neighbors: number[];
  monsterIds: string[];
  /** Ore nodes to mine in this room (Deep Vein counts ore mined inside gates). */
  oreNodes: number;
}

export interface Dungeon {
  seed: number;
  rank: Rank;
  rooms: Room[];
  entranceId: number;
  bossId: number;
}

const DIRS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Breadth-first distances from `start`; -1 means unreachable. */
export function distancesFrom(rooms: readonly Room[], start: number): number[] {
  const dist = rooms.map(() => -1);
  dist[start] = 0;
  const queue = [start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const n of rooms[id]!.neighbors) {
      if (dist[n] === -1) {
        dist[n] = dist[id]! + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

/** Grows a tree of rooms on a grid from the entrance; the farthest room holds the boss. */
export function generateDungeon(seed: number, rank: Rank, monsters: readonly MonsterDef[]): Dungeon {
  const rng = new Rng(seed);
  const count = rng.int(BALANCE.dungeonRooms.min, BALANCE.dungeonRooms.max);
  const rooms: Room[] = [{ id: 0, x: 0, y: 0, kind: 'entrance', neighbors: [], monsterIds: [], oreNodes: 0 }];
  const taken = new Set(['0,0']);

  while (rooms.length < count) {
    const from = rng.pick(rooms);
    const [dx, dy] = rng.pick(DIRS);
    const x = from.x + dx;
    const y = from.y + dy;
    if (taken.has(`${x},${y}`)) continue;
    const room: Room = { id: rooms.length, x, y, kind: 'normal', neighbors: [from.id], monsterIds: [], oreNodes: 0 };
    from.neighbors.push(room.id);
    rooms.push(room);
    taken.add(`${x},${y}`);
  }

  const dist = distancesFrom(rooms, 0);
  const far = Math.max(...dist);
  const bossId = dist.indexOf(far);
  rooms[bossId]!.kind = 'boss';

  const boss = monsters.find((m) => m.rank === rank && m.boss);
  const normals = monsters.filter((m) => m.rank === rank && !m.boss);
  if (!boss || normals.length === 0) throw new Error(`No monsters for rank ${rank}`);

  for (const room of rooms) {
    if (room.kind === 'boss') room.monsterIds = [boss.id];
    else if (room.kind === 'normal') {
      room.monsterIds = Array.from({ length: rng.int(2, 4) }, () => rng.pick(normals).id);
    }
  }

  // Drawn after every room's monsters so monster contents do not change.
  for (const room of rooms) {
    if (room.kind !== 'entrance') room.oreNodes = rng.int(0, 2);
  }
  if (rooms.every((r) => r.oreNodes === 0)) rooms[bossId]!.oreNodes = 1;

  return { seed, rank, rooms, entranceId: 0, bossId };
}
