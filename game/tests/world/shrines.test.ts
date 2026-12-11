import { describe, expect, it } from 'vitest';
import { SHRINE_ID, STARTING_SHRINE } from '../../src/core/state';
import { HOME_MAP } from '../../src/world/homeMap';
import { isSolid, parseMap, tileAt, type Grid, type Point } from '../../src/world/map';
import { HOME_SHRINES, respawnChoices, respawnTile, type Shrine } from '../../src/world/shrines';

function reachable(g: Grid, from: Point, to: Point): boolean {
  const seen = new Set([`${from.x},${from.y}`]);
  const queue: Point[] = [from];
  while (queue.length > 0) {
    const p = queue.shift()!;
    if (p.x === to.x && p.y === to.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = { x: p.x + dx, y: p.y + dy };
      const k = `${n.x},${n.y}`;
      if (seen.has(k) || tileAt(g, n.x, n.y) === null || isSolid(g, n.x, n.y)) continue;
      seen.add(k);
      queue.push(n);
    }
  }
  return false;
}

describe('home shrines', () => {
  const map = parseMap(HOME_MAP);

  it('have unique, well-formed ids, starting with the one every game has', () => {
    const ids = HOME_SHRINES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(SHRINE_ID);
    expect(ids[0]).toBe(STARTING_SHRINE);
  });

  it('stand on free grass, with a respawn tile below that the start can reach', () => {
    for (const s of HOME_SHRINES) {
      expect(tileAt(map, s.x, s.y)).toBe('grass');
      expect(map.gateSpawns.some((g) => g.x === s.x && g.y === s.y)).toBe(false);
      expect(map.monsterSpawns.some((m) => m.x === s.x && m.y === s.y)).toBe(false);
      const r = respawnTile(s);
      expect(tileAt(map, r.x, r.y)).toBe('grass');
      expect(reachable(map, map.playerSpawn, r)).toBe(true);
    }
  });
});

describe('respawnChoices', () => {
  const shrines: Shrine[] = [
    { id: 'a:one', name: 'One', x: 0, y: 0 },
    { id: 'a:two', name: 'Two', x: 10, y: 0 },
    { id: 'a:three', name: 'Three', x: 20, y: 0 },
  ];

  it('offers attuned shrines, nearest first', () => {
    expect(respawnChoices(['a:one', 'a:three'], shrines, { x: 18, y: 1 }).map((s) => s.id)).toEqual(['a:three', 'a:one']);
  });

  it('ignores shrines this map does not have', () => {
    expect(respawnChoices(['far:well', 'a:two'], shrines, { x: 0, y: 0 }).map((s) => s.id)).toEqual(['a:two']);
  });

  it('falls back to the first shrine when none here are attuned', () => {
    expect(respawnChoices([], shrines, { x: 20, y: 0 }).map((s) => s.id)).toEqual(['a:one']);
    expect(respawnChoices(['a:one'], [], { x: 0, y: 0 })).toEqual([]);
  });
});
