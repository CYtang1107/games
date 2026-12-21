import { describe, expect, it } from 'vitest';
import { SHRINE_ID, STARTING_SHRINE } from '../../src/core/state';
import { COAST_MAP } from '../../src/world/coastMap';
import { isSolid, parseMap, reachable, tileAt } from '../../src/world/map';
import { COAST_SHRINES, respawnTile } from '../../src/world/shrines';
import {
  COAST_RANK, REGION_IDS, allGateSpawnIds, deathChoices, exitAt, inTown, nextRoad, region, regionMap, regionOfShrine, regionOfSpawn, roadOpen,
} from '../../src/world/regions';

const near = (r: boolean[][], x: number, y: number) =>
  [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => r[y + dy]?.[x + dx]);

describe('the Sunken Coast map', () => {
  const m = parseMap(COAST_MAP);

  it('parses at the home map size, with an anvil, 4-5 monsters and three gate spawns', () => {
    expect(COAST_MAP.every((row) => row.length === 48)).toBe(true);
    expect(m.width).toBe(48);
    expect(m.height).toBe(32);
    expect(m.gateSpawns).toHaveLength(3);
    expect(m.monsterSpawns.length).toBeGreaterThanOrEqual(4);
    expect(m.monsterSpawns.length).toBeLessThanOrEqual(5);
    expect(tileAt(m, m.anvil.x, m.anvil.y)).toBe('anvil');
  });

  it('has the sea and tide pools (solid water), a rock reef and a pier', () => {
    let water = 0, pools = 0, bridges = 0;
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
      const k = tileAt(m, x, y);
      if (k === 'water') { water++; if (y >= 9 && x < 46) pools++; }
      if (k === 'bridge') bridges++;
    }
    expect(water).toBeGreaterThan(300);
    expect(pools).toBeGreaterThanOrEqual(4);
    expect(bridges).toBeGreaterThan(0);
    expect(isSolid(m, 10, 2)).toBe(true);
    expect(tileAt(m, 21, 2)).toBe('rock');
  });

  it('can reach every spawn, the anvil, the shrines, the signs and the exit from the entrance', () => {
    const r = reachable(m, m.playerSpawn);
    for (const p of [...m.gateSpawns, ...m.monsterSpawns]) expect(r[p.y][p.x], `${p.id}`).toBe(true);
    expect(near(r, m.anvil.x, m.anvil.y)).toBe(true);
    for (const s of COAST_SHRINES) {
      expect(tileAt(m, s.x, s.y), s.id).toBe('grass');
      const t = respawnTile(s);
      expect(r[t.y][t.x], s.id).toBe(true);
    }
    const coast = region('coast');
    for (const sign of [coast.signs.board, coast.signs.merchant]) expect(r[sign.y + 1][sign.x]).toBe(true);
    for (const e of coast.exits) for (const t of e.tiles) expect(r[t.y][t.x]).toBe(true);
  });

  it('keeps the field monsters and gates out of Saltmere, where shades stay calm', () => {
    for (const sp of [...m.monsterSpawns, ...m.gateSpawns]) expect(inTown('coast', sp.x, sp.y), sp.id).toBe(false);
    const { board, merchant } = region('coast').signs;
    expect(inTown('coast', (board.x + merchant.x) / 2, board.y)).toBe(true);
    expect(inTown('ash', (board.x + merchant.x) / 2, board.y - 20)).toBe(false);
  });
});

describe('the coast region', () => {
  it('is the third region, with coast: shrines and prefixed gate spawns', () => {
    expect(REGION_IDS).toEqual(['home', 'ash', 'coast']);
    expect(COAST_SHRINES.map((s) => s.id)).toEqual(['coast:saltmere', 'coast:reef', 'coast:lighthouse']);
    for (const s of COAST_SHRINES) expect(s.id).toMatch(SHRINE_ID);
    expect(regionOfShrine('coast:reef')).toBe('coast');
    expect(regionMap('coast').gateSpawns.map((g) => g.id)).toEqual(['coast:gate_spawn1', 'coast:gate_spawn2', 'coast:gate_spawn3']);
    expect(allGateSpawnIds()).toHaveLength(9);
    expect(regionOfSpawn('coast:gate_spawn3')).toBe('coast');
  });

  it('opens the road to the coast at rank A; the Highlands still open at C, home always', () => {
    expect(COAST_RANK).toBe('A');
    expect(roadOpen('B', 'coast')).toBe(false);
    expect(roadOpen('A', 'coast')).toBe(true);
    expect(roadOpen('S', 'coast')).toBe(true);
    expect(roadOpen('D', 'ash')).toBe(false);
    expect(roadOpen('C', 'ash')).toBe(true);
    expect(roadOpen('E', 'home')).toBe(true);
    // The old one-argument form still means the road east.
    expect(roadOpen('C')).toBe(true);
    expect(roadOpen('D')).toBe(false);
  });

  it('links the Highlands east edge and the coast west edge both ways, keeping the Highlands west road', () => {
    const ash = parseMap(region('ash').rows);
    const coast = parseMap(region('coast').rows);
    expect(exitAt('ash', 0, 16)!.to).toBe('home');
    const out = exitAt('ash', 47, 17)!;
    expect(out.to).toBe('coast');
    const back = exitAt('coast', 0, 16)!;
    expect(back.to).toBe('ash');
    const ra = reachable(ash, ash.playerSpawn);
    for (const t of out.tiles) expect(ra[t.y][t.x]).toBe(true);
    expect(ra[back.arrive.y][back.arrive.x]).toBe(true);
    const rc = reachable(coast, coast.playerSpawn);
    expect(rc[out.arrive.y][out.arrive.x]).toBe(true);
    expect(exitAt('ash', back.arrive.x, back.arrive.y)).toBeNull();
    expect(exitAt('coast', out.arrive.x, out.arrive.y)).toBeNull();
    // Home keeps its road east.
    expect(exitAt('home', 47, 16)!.to).toBe('ash');
  });

  it('has A-rank gates, the coast monsters, fishing, a cool grade and no lava', () => {
    const c = region('coast');
    expect(c.minGateRank).toBe('A');
    expect(c.monsters).toEqual(['hive_drone', 'void_acolyte']);
    expect(c.fishing).toBe(true);
    expect(c.fishLuck).toBeGreaterThan(0);
    expect(region('home').fishLuck).toBe(0);
    expect(c.grade).not.toBeNull();
    expect(c.waterWash?.lava).toBe(false);
    expect(region('ash').waterWash?.lava).toBe(true);
    expect(region('home').waterWash).toBeNull();
  });

  it('knows which road leads toward a region, for the journal arrow', () => {
    expect(nextRoad('home', 'ash')).toBe('ash');
    expect(nextRoad('home', 'coast')).toBe('ash');
    expect(nextRoad('ash', 'coast')).toBe('coast');
    expect(nextRoad('ash', 'home')).toBe('home');
    expect(nextRoad('coast', 'home')).toBe('ash');
    expect(nextRoad('coast', 'coast')).toBeNull();
  });

  it('offers coast shrines on death there, with home as the fallback', () => {
    const from = { x: 24, y: 4 };
    expect(deathChoices('coast', [STARTING_SHRINE], from).map((s) => s.id)).toEqual([STARTING_SHRINE]);
    expect(deathChoices('coast', [STARTING_SHRINE, 'coast:saltmere', 'coast:reef'], from).map((s) => s.id))
      .toEqual(['coast:reef', 'coast:saltmere', STARTING_SHRINE]);
  });
});
