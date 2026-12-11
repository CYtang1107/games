import { describe, expect, it } from 'vitest';
import { HOME_MAP } from '../../src/world/homeMap';
import { isSolid, parseMap, reachable, tileAt, touches } from '../../src/world/map';

describe('parseMap', () => {
  const m = parseMap(HOME_MAP);

  it('reads the home region', () => {
    expect(m.width).toBe(48);
    expect(m.height).toBe(32);
    expect(m.playerSpawn).toEqual({ x: 8, y: 29 });
    expect(m.anvil).toEqual({ x: 6, y: 22 });
    expect(m.oreNodes).toHaveLength(5);
    expect(m.oreNodes[0]).toEqual({ id: 'ore1', x: 37, y: 3 });
    expect(m.gateSpawns.map((g) => g.id)).toEqual(['gate_spawn1', 'gate_spawn2', 'gate_spawn3']);
    expect(m.monsterSpawns).toHaveLength(7);
  });

  it('turns marker characters into walkable ground', () => {
    expect(tileAt(m, 8, 29)).toBe('grass');
    expect(tileAt(m, 6, 4)).toBe('grass');
    expect(tileAt(m, 6, 22)).toBe('anvil');
  });

  it('knows what blocks movement', () => {
    expect(isSolid(m, 30, 5)).toBe(true);   // river
    expect(isSolid(m, 30, 15)).toBe(false); // bridge
    expect(isSolid(m, 37, 3)).toBe(true);   // ore node
    expect(isSolid(m, -1, 0)).toBe(true);   // outside the map
    expect(tileAt(m, 99, 99)).toBeNull();
  });

  it('finds neighbouring tiles of a kind', () => {
    expect(touches(m, 29, 5, 'water')).toBe(true);
    expect(touches(m, 20, 20, 'water')).toBe(false);
  });

  it('can reach every point of interest from the player spawn', () => {
    const r = reachable(m, m.playerSpawn);
    const besideReachable = (x: number, y: number) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => r[y + dy]?.[x + dx]);
    for (const p of [...m.gateSpawns, ...m.monsterSpawns]) expect(r[p.y][p.x]).toBe(true);
    for (const o of m.oreNodes) expect(besideReachable(o.x, o.y)).toBe(true);
    expect(besideReachable(m.anvil.x, m.anvil.y)).toBe(true);
    expect(besideReachable(29, 5)).toBe(true); // a fishing spot by the river
  });

  it('rejects broken maps with a clear message', () => {
    expect(() => parseMap([])).toThrow('Map has no rows');
    expect(() => parseMap(['PA', 'x.'])).toThrow('Unknown map character "x" at 0,1');
    expect(() => parseMap(['PA.', '..'])).toThrow('Map row 1 has 2 columns, expected 3');
    expect(() => parseMap(['A.'])).toThrow('Map needs exactly one P');
    expect(() => parseMap(['P.'])).toThrow('Map needs exactly one A');
  });
});
