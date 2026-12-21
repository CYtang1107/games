import { describe, expect, it } from 'vitest';
import { SHRINE_ID, STARTING_SHRINE } from '../../src/core/state';
import { ASH_MAP } from '../../src/world/ashMap';
import { isSolid, parseMap, reachable, tileAt } from '../../src/world/map';
import { ASH_SHRINES, respawnTile } from '../../src/world/shrines';
import {
  REGION_IDS, TOWN_RADIUS, allGateSpawnIds, deathChoices, exitAt, inTown, isRegion, region, regionMap, regionOfShrine, regionOfSpawn, roadOpen,
} from '../../src/world/regions';

const near = (r: boolean[][], x: number, y: number) =>
  [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => r[y + dy]?.[x + dx]);

describe('the Ashen Highlands map', () => {
  const m = parseMap(ASH_MAP);

  it('parses at the home map size, with an anvil, ore, monsters and three gate spawns', () => {
    expect(m.width).toBe(48);
    expect(m.height).toBe(32);
    expect(m.gateSpawns).toHaveLength(3);
    expect(m.monsterSpawns.length).toBeGreaterThanOrEqual(4);
    expect(m.monsterSpawns.length).toBeLessThanOrEqual(5);
    expect(m.oreNodes.length).toBeGreaterThanOrEqual(3);
    expect(tileAt(m, m.anvil.x, m.anvil.y)).toBe('anvil');
  });

  it('has a lava river (solid water) crossed by two bridges', () => {
    const bridgeRows = new Set<number>();
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (tileAt(m, x, y) === 'bridge') bridgeRows.add(y);
    expect(bridgeRows.size).toBeGreaterThanOrEqual(2);
    const runs = [...bridgeRows].sort((a, b) => a - b).filter((y, i, a) => i === 0 || a[i - 1] !== y - 1);
    expect(runs).toHaveLength(2);
    expect(isSolid(m, 22, 3)).toBe(true);
  });

  it('can reach every spawn, the anvil, the ore, the shrines, the signs and the exit from the entrance', () => {
    const r = reachable(m, m.playerSpawn);
    for (const p of [...m.gateSpawns, ...m.monsterSpawns]) expect(r[p.y][p.x], `${p.id}`).toBe(true);
    for (const o of m.oreNodes) expect(near(r, o.x, o.y), o.id).toBe(true);
    expect(near(r, m.anvil.x, m.anvil.y)).toBe(true);
    for (const s of ASH_SHRINES) {
      expect(tileAt(m, s.x, s.y), s.id).toBe('grass');
      const t = respawnTile(s);
      expect(r[t.y][t.x], s.id).toBe(true);
    }
    const ash = region('ash');
    for (const sign of [ash.signs.board, ash.signs.merchant]) expect(r[sign.y + 1][sign.x]).toBe(true);
    for (const e of ash.exits) for (const t of e.tiles) expect(r[t.y][t.x]).toBe(true);
  });
});

describe('regions', () => {
  it('knows home and the Highlands', () => {
    expect(REGION_IDS).toEqual(['home', 'ash', 'coast']);
    expect(isRegion('ash')).toBe(true);
    expect(isRegion('moon')).toBe(false);
    expect(isRegion(undefined)).toBe(false);
  });

  it('has three Highland shrines with ash: ids', () => {
    expect(ASH_SHRINES.map((s) => s.id)).toEqual(['ash:emberfall', 'ash:ridge', 'ash:caldera']);
    for (const s of ASH_SHRINES) expect(s.id).toMatch(SHRINE_ID);
    expect(regionOfShrine('ash:ridge')).toBe('ash');
    expect(regionOfShrine(STARTING_SHRINE)).toBe('home');
    expect(regionOfShrine('moon:well')).toBeNull();
  });

  it('prefixes Highland gate spawns, so each gate knows its region', () => {
    expect(regionMap('home').gateSpawns.map((g) => g.id)).toEqual(['gate_spawn1', 'gate_spawn2', 'gate_spawn3']);
    expect(regionMap('ash').gateSpawns.map((g) => g.id)).toEqual(['ash:gate_spawn1', 'ash:gate_spawn2', 'ash:gate_spawn3']);
    expect(allGateSpawnIds()).toHaveLength(9);
    expect(regionOfSpawn('ash:gate_spawn2')).toBe('ash');
    expect(regionOfSpawn('gate_spawn2')).toBe('home');
    expect(regionOfSpawn('tower')).toBe('home');
  });

  it('opens the road east at rank C', () => {
    expect(roadOpen('E')).toBe(false);
    expect(roadOpen('D')).toBe(false);
    expect(roadOpen('C')).toBe(true);
    expect(roadOpen('S')).toBe(true);
  });

  it('links the home east edge and the Highland west edge both ways', () => {
    const home = parseMap(region('home').rows);
    const east = exitAt('home', 47, 16)!;
    expect(east.to).toBe('ash');
    expect(exitAt('home', 46, 16)).toBeNull();
    const west = exitAt('ash', 0, 16)!;
    expect(west.to).toBe('home');
    // Every exit tile is walkable from its map's start, and arrivals are not themselves exits.
    const rh = reachable(home, home.playerSpawn);
    for (const t of east.tiles) expect(rh[t.y][t.x]).toBe(true);
    expect(rh[west.arrive.y][west.arrive.x]).toBe(true);
    expect(exitAt('home', west.arrive.x, west.arrive.y)).toBeNull();
    expect(exitAt('ash', east.arrive.x, east.arrive.y)).toBeNull();
  });

  it('offers Highland shrines on death there, with home as the fallback', () => {
    const from = { x: 38, y: 14 };
    expect(deathChoices('ash', [STARTING_SHRINE], from).map((s) => s.id)).toEqual([STARTING_SHRINE]);
    expect(deathChoices('ash', [STARTING_SHRINE, 'ash:emberfall', 'ash:ridge'], from).map((s) => s.id))
      .toEqual(['ash:ridge', 'ash:emberfall', STARTING_SHRINE]);
    expect(deathChoices('home', [STARTING_SHRINE, 'ash:ridge'], { x: 8, y: 29 }).map((s) => s.id)).toEqual([STARTING_SHRINE]);
  });
});

describe('towns, where shades stay calm', () => {
  it('counts the house and Emberfall as town, out to 6 tiles', () => {
    expect(TOWN_RADIUS).toBe(6);
    const house = regionMap('home').playerSpawn;
    expect(inTown('home', house.x, house.y)).toBe(true);
    expect(inTown('home', house.x + 6, house.y)).toBe(true);
    expect(inTown('home', house.x + 6.5, house.y)).toBe(false);
    // Emberfall: between the Highlands job board and merchant stall.
    const { board, merchant } = region('ash').signs;
    const mid = { x: (board.x + merchant.x) / 2, y: (board.y + merchant.y) / 2 };
    expect(inTown('ash', mid.x, mid.y)).toBe(true);
    expect(inTown('ash', mid.x, mid.y - 6)).toBe(true);
    expect(inTown('ash', mid.x, mid.y - 6.5)).toBe(false);
  });

  it('leaves the fields, the field monsters and the gates outside town', () => {
    for (const id of REGION_IDS) {
      const m = regionMap(id);
      for (const sp of [...m.monsterSpawns, ...m.gateSpawns]) expect(inTown(id, sp.x, sp.y), `${id} ${sp.id}`).toBe(false);
    }
    // The home house is not a town in the Highlands, at the same tile.
    const house = regionMap('home').playerSpawn;
    expect(inTown('ash', house.x + 8, house.y - 10)).toBe(false);
  });
});