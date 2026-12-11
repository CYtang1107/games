import { describe, expect, it } from 'vitest';
import { generateDungeon } from '../../src/core/gates/dungeon';
import { DATA } from '../../src/data';
import { buildDungeonMap } from '../../src/world/dungeonMap';
import { reachable, tileAt } from '../../src/world/map';

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

describe('buildDungeonMap', () => {
  it('is the same for the same dungeon', () => {
    const d = generateDungeon(77, 'E', DATA.monsters);
    expect(buildDungeonMap(d)).toEqual(buildDungeonMap(d));
  });

  it('connects every room, monster and ore node to the entrance, for many seeds', () => {
    for (const rank of ['E', 'D'] as const) {
      for (let seed = 1; seed <= 60; seed++) {
        const d = generateDungeon(seed, rank, DATA.monsters);
        const m = buildDungeonMap(d);
        const r = reachable(m, m.entrance);
        expect(m.rooms).toHaveLength(d.rooms.length);
        expect(r[m.boss.y]![m.boss.x]).toBe(true);
        for (const room of m.rooms) {
          const src = d.rooms[room.id]!;
          expect(r[room.center.y]![room.center.x]).toBe(true);
          expect(room.monsterSpots).toHaveLength(src.monsterIds.length);
          for (const p of room.monsterSpots) {
            expect(tileAt(m, p.x, p.y)).toBe('cave');
            expect(r[p.y]![p.x]).toBe(true);
          }
          expect(room.oreSpots).toHaveLength(src.oreNodes);
          for (const p of room.oreSpots) {
            expect(tileAt(m, p.x, p.y)).toBe('ore');
            expect(STEPS.some(([dx, dy]) => r[p.y + dy!]?.[p.x + dx!])).toBe(true);
          }
        }
      }
    }
  });

  it('puts a free floor tile three rows above the entrance for the home portal', () => {
    const m = buildDungeonMap(generateDungeon(5, 'E', DATA.monsters));
    expect(tileAt(m, m.entrance.x, m.entrance.y - 3)).toBe('cave');
  });
});
