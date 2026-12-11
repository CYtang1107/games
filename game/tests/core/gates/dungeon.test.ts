import { describe, expect, it } from 'vitest';
import { distancesFrom, generateDungeon } from '../../../src/core/gates/dungeon';
import { MONSTERS } from '../../../src/data/monsters';

describe('generateDungeon', () => {
  it('is the same for the same seed', () => {
    expect(generateDungeon(77, 'E', MONSTERS)).toEqual(generateDungeon(77, 'E', MONSTERS));
  });

  it('always has 5–8 connected rooms with the boss farthest from the entrance', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const d = generateDungeon(seed, 'D', MONSTERS);
      expect(d.rooms.length).toBeGreaterThanOrEqual(5);
      expect(d.rooms.length).toBeLessThanOrEqual(8);
      const dist = distancesFrom(d.rooms, d.entranceId);
      expect(dist.every((x) => x >= 0)).toBe(true);
      expect(d.bossId).not.toBe(d.entranceId);
      expect(dist[d.bossId]).toBe(Math.max(...dist));
    }
  });

  it('links rooms both ways and only to grid neighbours', () => {
    const d = generateDungeon(5, 'E', MONSTERS);
    for (const room of d.rooms) {
      for (const nId of room.neighbors) {
        const other = d.rooms[nId]!;
        expect(other.neighbors).toContain(room.id);
        expect(Math.abs(other.x - room.x) + Math.abs(other.y - room.y)).toBe(1);
      }
    }
  });

  it('puts the rank boss in the boss room and rank monsters elsewhere', () => {
    const d = generateDungeon(9, 'E', MONSTERS);
    expect(d.rooms[d.bossId]!.monsterIds).toEqual(['slime_king']);
    expect(d.rooms[d.entranceId]!.monsterIds).toEqual([]);
    for (const room of d.rooms.filter((r) => r.kind === 'normal')) {
      expect(room.monsterIds.length).toBeGreaterThanOrEqual(2);
      for (const m of room.monsterIds) expect(['slime', 'wolf']).toContain(m);
    }
  });
});

describe('ore nodes', () => {
  it('gives every dungeon at least one ore node, none in the entrance', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const d = generateDungeon(seed, 'E', MONSTERS);
      expect(d.rooms.reduce((n, r) => n + r.oreNodes, 0)).toBeGreaterThanOrEqual(1);
      expect(d.rooms[d.entranceId]!.oreNodes).toBe(0);
      for (const r of d.rooms) expect(r.oreNodes).toBeLessThanOrEqual(2);
    }
  });

  it('is identical for the same seed', () => {
    expect(generateDungeon(9, 'E', MONSTERS)).toEqual(generateDungeon(9, 'E', MONSTERS));
  });

  it('leaves monster contents unchanged for seed 9 rank E', () => {
    const d = generateDungeon(9, 'E', MONSTERS);
    expect(d.rooms.map((r) => r.monsterIds)).toEqual([
      [], ['slime', 'wolf', 'slime'], ['wolf', 'slime', 'wolf', 'wolf'], ['slime_king'], ['slime', 'wolf', 'slime', 'wolf'],
    ]);
  });
});
