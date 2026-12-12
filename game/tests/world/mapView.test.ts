import { describe, expect, it } from 'vitest';
import { generateDungeon } from '../../src/core/gates/dungeon';
import { DATA } from '../../src/data';
import { buildDungeonMap, CELL_H, CELL_W } from '../../src/world/dungeonMap';
import { TILE_KINDS } from '../../src/world/map';
import { MAP_COLORS, revealed, roomAt } from '../../src/world/mapView';

const m = buildDungeonMap(generateDungeon(11, 'E', DATA.monsters));

describe('roomAt', () => {
  it('finds each room from its centre', () => {
    for (const r of m.rooms) expect(roomAt(m, r.center.x, r.center.y)).toBe(r.id);
  });

  it("counts a room's walls as part of it", () => {
    for (const r of m.rooms) {
      const ox = Math.floor(r.center.x / CELL_W) * CELL_W;
      const oy = Math.floor(r.center.y / CELL_H) * CELL_H;
      expect(roomAt(m, ox, oy)).toBe(r.id);
      expect(roomAt(m, ox + CELL_W - 1, oy + CELL_H - 1)).toBe(r.id);
    }
  });

  it('is null outside the map and in cells without a room', () => {
    expect(roomAt(m, -1, 0)).toBeNull();
    expect(roomAt(m, m.width, 0)).toBeNull();
    expect(roomAt(m, 0, m.height)).toBeNull();
    for (let cy = 0; cy < m.height / CELL_H; cy++) {
      for (let cx = 0; cx < m.width / CELL_W; cx++) {
        const used = m.rooms.some((r) => Math.floor(r.center.x / CELL_W) === cx && Math.floor(r.center.y / CELL_H) === cy);
        if (!used) expect(roomAt(m, cx * CELL_W + 1, cy * CELL_H + 1)).toBeNull();
      }
    }
  });
});

describe('revealed', () => {
  it('shows only tiles in visited rooms', () => {
    const [a, b] = m.rooms;
    expect(revealed(m, [a!.id], a!.center.x, a!.center.y)).toBe(true);
    expect(revealed(m, [a!.id], b!.center.x, b!.center.y)).toBe(false);
    expect(revealed(m, [], a!.center.x, a!.center.y)).toBe(false);
  });
});

describe('MAP_COLORS', () => {
  it('has a colour for every tile kind', () => {
    for (const k of TILE_KINDS) expect(MAP_COLORS[k]).toBeTypeOf('number');
  });
});
