import { SOLID_KINDS, tileAt, type Grid, type Point, type TileKind } from './map';

/** One drawing step of a composed tile: a frame of a Kenney sheet, or a shape drawn in code. */
export type ArtOp =
  | { sheet: 'town' | 'dungeon'; frame: number }
  | { draw: 'water'; mask: number }
  | { draw: 'bridge' | 'planks' | 'ore' | 'rubble' };

/** Frames in Kenney's Tiny Town tilemap_packed.png (row * 12 + column). */
export const TOWN = {
  // Trees 4 and 5 are filled with the grass colour, so on grass only their outline shows; 15, 16 and 28 read well.
  grass: 0, grassTuft: 1, grassFlower: 2, autumn: 15, pine: 16, bush: 5, oak: 28, roof: 52, woodWall: 72,
} as const;

/** Frames in Kenney's Tiny Dungeon tilemap_packed.png (row * 12 + column). */
export const DUNGEON = {
  top: 0, topRocky: 12, faceBars: 28, torch: 29, face: 40, sand: 48, sandSpeck: 49, anvil: 74,
  player: 88, knight: 96, slime: 108, cyclops: 109, beast: 123, hornedBeast: 124,
  wizard: 84, crab: 110, hooded: 111, bat: 120, ghost: 121, spider: 122,
} as const;

/** Water foam sides in a water mask: set when that neighbour is land. */
export const FOAM_N = 1;
export const FOAM_E = 2;
export const FOAM_S = 4;
export const FOAM_W = 8;

const town = (frame: number): ArtOp => ({ sheet: 'town', frame });
const dungeon = (frame: number): ArtOp => ({ sheet: 'dungeon', frame });

function buildArt(): Record<string, readonly ArtOp[]> {
  const grass = town(TOWN.grass);
  const sand = dungeon(DUNGEON.sand);
  const art: Record<string, readonly ArtOp[]> = {
    grass: [grass],
    grass_tuft: [town(TOWN.grassTuft)],
    grass_flower: [town(TOWN.grassFlower)],
    // Trees and props have transparent backgrounds, so grass goes underneath.
    pine: [grass, town(TOWN.pine)],
    oak: [grass, town(TOWN.oak)],
    bush: [grass, town(TOWN.bush)],
    autumn: [grass, town(TOWN.autumn)],
    bridge: [{ draw: 'bridge' }],
    wall_top: [dungeon(DUNGEON.top)],
    wall_top_rocky: [dungeon(DUNGEON.topRocky)],
    wall_face: [dungeon(DUNGEON.face)],
    wall_face_bars: [dungeon(DUNGEON.faceBars)],
    sand: [sand],
    sand_speck: [dungeon(DUNGEON.sandSpeck)],
    ore: [sand, { draw: 'ore' }],
    ore_spent: [sand, { draw: 'rubble' }],
    house_face: [town(TOWN.woodWall)],
    roof: [town(TOWN.roof)],
    planks: [{ draw: 'planks' }],
    anvil: [{ draw: 'planks' }, dungeon(DUNGEON.anvil)],
  };
  for (let mask = 0; mask < 16; mask++) art[`water${mask}`] = [{ draw: 'water', mask }];
  return art;
}

/** Every composed tile picture, by key. Scenes bake them into one strip in ART_KEYS order. */
export const ART: Readonly<Record<string, readonly ArtOp[]>> = buildArt();
export const ART_KEYS: readonly string[] = Object.keys(ART);

/** A fixed pseudo-random number 0–99 per tile, so variants never change between visits. */
export function tileHash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 100;
}

/** Water, a bridge and the map edge never get foam against them. */
const wet = (k: TileKind | null) => k === null || k === 'water' || k === 'bridge';

/** Which sides of a water tile touch land (FOAM_N | FOAM_E | FOAM_S | FOAM_W). */
export function waterMask(g: Grid, x: number, y: number): number {
  return (wet(tileAt(g, x, y - 1)) ? 0 : FOAM_N)
    | (wet(tileAt(g, x + 1, y)) ? 0 : FOAM_E)
    | (wet(tileAt(g, x, y + 1)) ? 0 : FOAM_S)
    | (wet(tileAt(g, x - 1, y)) ? 0 : FOAM_W);
}

/** Open ground below a wall shows its brick face. An ore vein sits on the floor, so it counts. */
const openGround = (k: TileKind | null) => k !== null && (k === 'ore' || !SOLID_KINDS.has(k));

/** A wall-mounted torch: on rock above cave floor, every eighth column (sparse, so gates stay dark). */
export function isTorchSpot(g: Grid, x: number, y: number): boolean {
  return x % 8 === 4 && tileAt(g, x, y) === 'rock' && tileAt(g, x, y + 1) === 'cave';
}

export function torchSpots(g: Grid): Point[] {
  const out: Point[] = [];
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (isTorchSpot(g, x, y)) out.push({ x, y });
  return out;
}

/** The picture (an ART key) for one tile, from its kind, its neighbours and its position hash. */
export function artFor(g: Grid, x: number, y: number): string {
  const kind = tileAt(g, x, y);
  const h = tileHash(x, y);
  switch (kind) {
    case 'grass':
      return h < 6 ? 'grass_flower' : h < 16 ? 'grass_tuft' : 'grass';
    case 'tree':
      return h < 10 ? 'oak' : h < 18 ? 'bush' : h < 24 ? 'autumn' : 'pine';
    case 'water':
      return `water${waterMask(g, x, y)}`;
    case 'bridge':
      return 'bridge';
    case 'rock':
      if (openGround(tileAt(g, x, y + 1))) return h < 12 && !isTorchSpot(g, x, y) ? 'wall_face_bars' : 'wall_face';
      return h < 8 ? 'wall_top_rocky' : 'wall_top';
    case 'cave':
      return h < 20 ? 'sand_speck' : 'sand';
    case 'ore':
      return 'ore';
    case 'wall':
      return tileAt(g, x, y + 1) === 'wall' ? 'roof' : 'house_face';
    case 'floor':
      return 'planks';
    case 'anvil':
      return 'anvil';
    default:
      return 'wall_top';
  }
}
