import { rankIndex, type Rank } from '../core/types';
import { ASH_MAP } from './ashMap';
import { HOME_MAP } from './homeMap';
import { parseMap, type Point, type TileKind, type WorldMap } from './map';
import { ASH_SHRINES, HOME_SHRINES, respawnChoices, type Shrine } from './shrines';

/** The overworld regions. Saves store these ids in `world.region` and `world.visited`. */
export const REGION_IDS = ['home', 'ash'] as const;
export type RegionId = (typeof REGION_IDS)[number];

/** The rank that opens the road east, and the lowest rank of a Highland gate. */
export const HIGHLANDS_RANK: Rank = 'C';

/** A gap in a map's edge: standing on one of `tiles` takes the player to `to`, at `arrive`. */
export interface Exit {
  tiles: readonly Point[];
  to: RegionId;
  arrive: Point;
}

export interface Region {
  id: RegionId;
  rows: readonly string[];
  shrines: readonly Shrine[];
  /** Field monster ids, dealt to the map's monster spawns in turn. */
  monsters: readonly string[];
  exits: readonly Exit[];
  /** The job board and the merchant stall, by tile; the player uses them from the tile below. */
  signs: { board: Point; merchant: Point };
  /** Tints laid over the shared tile art (the same colours colour the M map). */
  tint: Partial<Record<TileKind, number>>;
  /** A colour grade over the tile art (WebGL): saturation (1 = unchanged) and brightness, or null. */
  grade: { saturation: number; brightness: number } | null;
  /** Map colours that differ from the home palette. */
  mapColors: Partial<Record<TileKind, number>>;
  /** The lowest rank of a daily gate here (home: none). */
  minGateRank: Rank | null;
  /** Merchant buy prices, as a fraction of the list price. */
  priceFactor: number;
  /** Fishing works in this region's water. */
  fishing: boolean;
}

const column = (x: number, ys: readonly number[]): Point[] => ys.map((y) => ({ x, y }));

const REGIONS: Record<RegionId, Region> = {
  home: {
    id: 'home', rows: HOME_MAP, shrines: HOME_SHRINES, monsters: ['slime', 'wolf'],
    exits: [{ tiles: column(47, [15, 16, 17]), to: 'ash', arrive: { x: 2, y: 16 } }],
    signs: { board: { x: 5, y: 28 }, merchant: { x: 11, y: 28 } },
    tint: {}, grade: null, mapColors: {}, minGateRank: null, priceFactor: 1, fishing: true,
  },
  ash: {
    id: 'ash', rows: ASH_MAP, shrines: ASH_SHRINES, monsters: ['cave_bat', 'ember_crab'],
    exits: [{ tiles: column(0, [15, 16, 17]), to: 'home', arrive: { x: 45, y: 16 } }],
    signs: { board: { x: 5, y: 27 }, merchant: { x: 10, y: 27 } },
    tint: { grass: 0xc0a48c, tree: 0x80746a, water: 0xff7a2a, bridge: 0xb09a88, rock: 0x9a8f8f, cave: 0xc0aa98, ore: 0xd8c8b8 },
    grade: { saturation: 0.5, brightness: 0.86 },
    mapColors: { grass: 0x5d5c52, tree: 0x2e2b28, water: 0xe0602a, rock: 0x2a2526, cave: 0x77665e },
    minGateRank: HIGHLANDS_RANK, priceFactor: 0.9, fishing: false,
  },
};

export function isRegion(x: unknown): x is RegionId {
  return typeof x === 'string' && (REGION_IDS as readonly string[]).includes(x);
}

export function region(id: RegionId): Region {
  return REGIONS[id];
}

const maps = new Map<RegionId, WorldMap>();

/**
 * A region's parsed map. Highland gate spawns are prefixed `ash:` so a saved gate knows its region;
 * home spawns keep their old ids, so older saves still match.
 */
export function regionMap(id: RegionId): WorldMap {
  let m = maps.get(id);
  if (!m) {
    m = parseMap(REGIONS[id].rows);
    if (id !== 'home') m = { ...m, gateSpawns: m.gateSpawns.map((g) => ({ ...g, id: `${id}:${g.id}` })) };
    maps.set(id, m);
  }
  return m;
}

/** The daily gate spawn ids of every region. */
export function allGateSpawnIds(): string[] {
  return REGION_IDS.flatMap((id) => regionMap(id).gateSpawns.map((g) => g.id));
}

/** The region of a gate spawn id: `ash:...` is the Highlands, anything else (old ids, the tower) is home. */
export function regionOfSpawn(spawnPointId: string): RegionId {
  const prefix = spawnPointId.includes(':') ? spawnPointId.slice(0, spawnPointId.indexOf(':')) : '';
  return isRegion(prefix) ? prefix : 'home';
}

/** The region of a `region:name` shrine id, or null when no region has that prefix. */
export function regionOfShrine(id: string): RegionId | null {
  const prefix = id.slice(0, id.indexOf(':'));
  return isRegion(prefix) ? prefix : null;
}

export function shrineById(id: string): Shrine | undefined {
  return REGION_IDS.flatMap((r) => REGIONS[r].shrines).find((s) => s.id === id);
}

/** The road east opens at rank C. */
export function roadOpen(rank: Rank): boolean {
  return rankIndex(rank) >= rankIndex(HIGHLANDS_RANK);
}

/** The exit whose gap holds this tile, or null. */
export function exitAt(id: RegionId, x: number, y: number): Exit | null {
  return REGIONS[id].exits.find((e) => e.tiles.some((t) => t.x === x && t.y === y)) ?? null;
}

/**
 * The death screen's shrines: the attuned ones in the region where the player fell, nearest first.
 * Away from home, the house shrine is always offered last as the way home.
 */
export function deathChoices(id: RegionId, attuned: readonly string[], from: Point): Shrine[] {
  const here = REGIONS[id].shrines.filter((s) => attuned.includes(s.id));
  const out = here.length > 0 || id === 'home' ? respawnChoices(attuned, REGIONS[id].shrines, from) : [];
  if (id !== 'home') out.push(HOME_SHRINES[0]!);
  return out;
}

/** Shades stay calm (follow, never attack) this many tiles around a town centre. */
export const TOWN_RADIUS = 6;

/** A region's town centre, by tile: the house at home, Emberfall (between its board and stall) elsewhere. */
export function townCentre(id: RegionId): Point {
  if (id === 'home') return regionMap('home').playerSpawn;
  const { board, merchant } = REGIONS[id].signs;
  return { x: (board.x + merchant.x) / 2, y: (board.y + merchant.y) / 2 };
}

/** True when a tile position (fractions allowed) is within TOWN_RADIUS tiles of the region's town centre. */
export function inTown(id: RegionId, x: number, y: number): boolean {
  const c = townCentre(id);
  return Math.hypot(x - c.x, y - c.y) <= TOWN_RADIUS;
}