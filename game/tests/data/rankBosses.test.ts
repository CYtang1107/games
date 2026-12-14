import { describe, expect, it } from 'vitest';
import { generateDungeon } from '../../src/core/gates/dungeon';
import { RANKS } from '../../src/core/types';
import { MONSTERS } from '../../src/data/monsters';

describe('rank bosses', () => {
  it('every rank has its own boss and at least one normal monster', () => {
    const names = new Set<string>();
    for (const rank of RANKS) {
      const bosses = MONSTERS.filter((m) => m.rank === rank && m.boss);
      expect(bosses, rank).toHaveLength(1);
      expect(MONSTERS.some((m) => m.rank === rank && !m.boss), rank).toBe(true);
      names.add(bosses[0]!.name);
    }
    expect(names.size).toBe(RANKS.length);
  });

  it('a gate of every rank can be built, with that rank boss in the boss room', () => {
    for (const rank of RANKS) {
      const d = generateDungeon(31, rank, MONSTERS);
      const boss = MONSTERS.find((m) => m.rank === rank && m.boss)!;
      expect(d.rooms[d.bossId]!.monsterIds).toEqual([boss.id]);
    }
  });

  it('bosses get stronger with rank', () => {
    const hp = RANKS.map((r) => MONSTERS.find((m) => m.rank === r && m.boss)!.hp);
    for (let i = 1; i < hp.length; i++) expect(hp[i]!).toBeGreaterThan(hp[i - 1]!);
  });
});
