export type TileKind =
  | 'grass' | 'tree' | 'water' | 'bridge' | 'rock' | 'cave' | 'ore' | 'wall' | 'floor' | 'anvil';

/** Index order of the tileset texture drawn in scenes/textures.ts. */
export const TILE_KINDS: readonly TileKind[] = [
  'grass', 'tree', 'water', 'bridge', 'rock', 'cave', 'ore', 'wall', 'floor', 'anvil',
];

export const SOLID_KINDS: ReadonlySet<TileKind> = new Set<TileKind>(['tree', 'water', 'rock', 'ore', 'wall', 'anvil']);

export interface Point { x: number; y: number }
export interface NamedPoint extends Point { id: string }

export interface WorldMap {
  width: number;
  height: number;
  tiles: TileKind[][];
  playerSpawn: Point;
  anvil: Point;
  gateSpawns: NamedPoint[];
  oreNodes: NamedPoint[];
  monsterSpawns: NamedPoint[];
}

/** Anything with tiles: the home map or a dungeon map. */
export type Grid = Pick<WorldMap, 'width' | 'height' | 'tiles'>;

const LEGEND: Record<string, TileKind> = {
  '.': 'grass', T: 'tree', '~': 'water', '=': 'bridge', '#': 'rock', ',': 'cave', o: 'ore',
  H: 'wall', _: 'floor', A: 'anvil', P: 'grass', m: 'grass', G: 'grass',
};

export function parseMap(rows: readonly string[]): WorldMap {
  if (rows.length === 0) throw new Error('Map has no rows');
  const width = rows[0].length;
  const tiles: TileKind[][] = [];
  const players: Point[] = [];
  const anvils: Point[] = [];
  const gateSpawns: NamedPoint[] = [];
  const oreNodes: NamedPoint[] = [];
  const monsterSpawns: NamedPoint[] = [];
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`Map row ${y} has ${row.length} columns, expected ${width}`);
    const line: TileKind[] = [];
    [...row].forEach((ch, x) => {
      const kind = LEGEND[ch];
      if (!kind) throw new Error(`Unknown map character "${ch}" at ${x},${y}`);
      line.push(kind);
      if (ch === 'P') players.push({ x, y });
      if (ch === 'A') anvils.push({ x, y });
      if (ch === 'G') gateSpawns.push({ id: `gate_spawn${gateSpawns.length + 1}`, x, y });
      if (ch === 'o') oreNodes.push({ id: `ore${oreNodes.length + 1}`, x, y });
      if (ch === 'm') monsterSpawns.push({ id: `spawn${monsterSpawns.length + 1}`, x, y });
    });
    tiles.push(line);
  });
  if (players.length !== 1) throw new Error('Map needs exactly one P');
  if (anvils.length !== 1) throw new Error('Map needs exactly one A');
  return {
    width, height: rows.length, tiles,
    playerSpawn: players[0], anvil: anvils[0], gateSpawns, oreNodes, monsterSpawns,
  };
}

export function tileAt(m: Grid, x: number, y: number): TileKind | null {
  if (x < 0 || y < 0 || x >= m.width || y >= m.height) return null;
  return m.tiles[y][x];
}

/** Outside the map counts as solid. */
export function isSolid(m: Grid, x: number, y: number): boolean {
  const t = tileAt(m, x, y);
  return t === null || SOLID_KINDS.has(t);
}

const STEPS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** True when one of the four neighbouring tiles is of this kind. */
export function touches(m: Grid, x: number, y: number, kind: TileKind): boolean {
  return STEPS.some(([dx, dy]) => tileAt(m, x + dx, y + dy) === kind);
}

/** Which tiles can be walked to from `from` (4-way, through non-solid tiles). */
export function reachable(m: Grid, from: Point): boolean[][] {
  const seen = m.tiles.map((row) => row.map(() => false));
  const queue: Point[] = [from];
  seen[from.y][from.x] = true;
  while (queue.length > 0) {
    const p = queue.shift()!;
    for (const [dx, dy] of STEPS) {
      const x = p.x + dx;
      const y = p.y + dy;
      if (isSolid(m, x, y) || seen[y][x]) continue;
      seen[y][x] = true;
      queue.push({ x, y });
    }
  }
  return seen;
}
