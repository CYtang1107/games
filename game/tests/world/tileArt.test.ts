import { describe, expect, it } from 'vitest';
import { generateDungeon } from '../../src/core/gates/dungeon';
import { DATA } from '../../src/data';
import { buildDungeonMap } from '../../src/world/dungeonMap';
import { HOME_MAP } from '../../src/world/homeMap';
import { parseMap, tileAt, type Grid, type TileKind } from '../../src/world/map';
import {
  ART, ART_KEYS, artFor, FOAM_E, FOAM_N, FOAM_S, FOAM_W, tileHash, torchSpots, waterMask,
} from '../../src/world/tileArt';

const KIND: Record<string, TileKind> = {
  '.': 'grass', T: 'tree', '~': 'water', '=': 'bridge', '#': 'rock', ',': 'cave', o: 'ore', H: 'wall', _: 'floor', A: 'anvil',
};
const grid = (rows: string[]): Grid => ({
  width: rows[0]!.length, height: rows.length, tiles: rows.map((r) => [...r].map((c) => KIND[c]!)),
});
const allArt = (g: Grid) => g.tiles.flatMap((row, y) => row.map((_, x) => artFor(g, x, y)));
const dungeon = (seed: number) => buildDungeonMap(generateDungeon(seed, 'E', DATA.monsters));

describe('tile art', () => {
  it('gives every picture at least one drawing step', () => {
    expect(ART_KEYS.length).toBeGreaterThan(20);
    for (const k of ART_KEYS) expect(ART[k]!.length, k).toBeGreaterThan(0);
  });

  it('picks a known picture for every tile of the home map and of dungeons', () => {
    for (const m of [parseMap(HOME_MAP), dungeon(1), dungeon(2), dungeon(3)]) {
      for (const k of allArt(m)) expect(ART[k], k).toBeDefined();
    }
  });

  it('is the same every time, with some variety on grass', () => {
    const home = parseMap(HOME_MAP);
    expect(allArt(home)).toEqual(allArt(home));
    const grassArt = new Set(home.tiles.flatMap((row, y) => row.flatMap((k, x) => (k === 'grass' ? [artFor(home, x, y)] : []))));
    expect(grassArt.size).toBeGreaterThan(1);
  });

  it('hashes tiles into 0..99', () => {
    for (let x = 0; x < 40; x++) for (let y = 0; y < 40; y++) {
      const h = tileHash(x, y);
      expect(Number.isInteger(h) && h >= 0 && h < 100).toBe(true);
    }
  });

  it('shows a brick face only where open ground lies below', () => {
    const g = grid(['###', '#,#', '###']);
    expect(artFor(g, 1, 0)).toMatch(/^wall_face/); // cave floor below
    expect(artFor(g, 0, 0)).toMatch(/^wall_top/); // rock below
    expect(artFor(g, 1, 2)).toMatch(/^wall_top/); // map edge below
    expect(artFor(grid(['#', 'o']), 0, 0)).toMatch(/^wall_face/); // an ore vein sits on the floor
  });

  it('roofs house walls that stand on walls, and shows a wall face otherwise', () => {
    const g = grid(['HHH', 'H_H', 'HHH', '...']);
    expect(artFor(g, 1, 0)).toBe('house_face'); // floor below
    expect(artFor(g, 0, 0)).toBe('roof'); // wall below
    expect(artFor(g, 0, 2)).toBe('house_face'); // grass below
    expect(artFor(g, 1, 1)).toBe('planks');
  });

  it('puts foam on the land sides of water only', () => {
    const g = grid(['.~~.', '.~~.', '.==.']);
    expect(waterMask(g, 1, 1) & FOAM_W).toBe(FOAM_W); // grass to the west
    expect(waterMask(g, 1, 1) & FOAM_E).toBe(0); // water to the east
    expect(waterMask(g, 1, 1) & FOAM_S).toBe(0); // a bridge counts as water
    expect(waterMask(g, 1, 0) & FOAM_N).toBe(0); // so does the map edge
    expect(artFor(g, 2, 1)).toBe(`water${waterMask(g, 2, 1)}`);
  });

  it('places torches on plain brick faces above cave floor', () => {
    for (const m of [parseMap(HOME_MAP), dungeon(5)]) {
      const spots = torchSpots(m);
      expect(spots.length).toBeGreaterThan(0);
      for (const p of spots) {
        expect(tileAt(m, p.x, p.y)).toBe('rock');
        expect(tileAt(m, p.x, p.y + 1)).toBe('cave');
        expect(artFor(m, p.x, p.y)).toBe('wall_face');
      }
    }
  });
});
