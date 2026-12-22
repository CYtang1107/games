import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { RIFT_REWARD, riftSpot, riftWave } from '../../src/core/rifts';
import { exportSave, importSave } from '../../src/core/save';
import { isSolid } from '../../src/world/map';
import { REGION_IDS, region, regionMap, townCentre } from '../../src/world/regions';

/** A game past the first quests, at level 3. */
function ready(): GameCore {
  const core = GameCore.newGame(4);
  core.state.player.level = 3;
  (core.state as any).tutorial = { step: 9, done: true };
  return core;
}

describe('rift spots', () => {
  it('every region has one each day, on open ground, away from the town and the gates, and it moves', () => {
    for (const id of REGION_IDS) {
      const map = regionMap(id);
      const avoid = [...map.gateSpawns, ...region(id).shrines];
      const seen = new Set<string>();
      for (let day = 1; day <= 30; day++) {
        const p = riftSpot(map, day, id, townCentre(id), avoid)!;
        expect(p, `${id} day ${day}`).not.toBeNull();
        expect(riftSpot(map, day, id, townCentre(id), avoid)).toEqual(p);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) expect(isSolid(map, p.x + dx, p.y + dy)).toBe(false);
        for (const a of avoid) expect(Math.hypot(a.x - p.x, a.y - p.y)).toBeGreaterThanOrEqual(4);
        seen.add(`${p.x},${p.y}`);
      }
      expect(seen.size, id).toBeGreaterThan(5);
    }
  });

  it('can be walked to from where the player starts', () => {
    for (const id of REGION_IDS) {
      const map = regionMap(id);
      const start = id === 'home' ? map.playerSpawn : { x: region(id).shrines[0]!.x, y: region(id).shrines[0]!.y + 1 };
      const reach = new Set([`${start.x},${start.y}`]);
      const queue = [start];
      while (queue.length) {
        const p = queue.pop()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const n = { x: p.x + dx, y: p.y + dy };
          if (isSolid(map, n.x, n.y) || reach.has(`${n.x},${n.y}`)) continue;
          reach.add(`${n.x},${n.y}`);
          queue.push(n);
        }
      }
      for (let day = 1; day <= 60; day++) {
        const p = riftSpot(map, day, id, townCentre(id), [...map.gateSpawns, ...region(id).shrines])!;
        expect(reach.has(`${p.x},${p.y}`), `${id} day ${day} at ${p.x},${p.y}`).toBe(true);
      }
    }
  });
});

describe('rift waves', () => {
  it('grow, and the last has one elite of the stronger kind', () => {
    expect(riftWave(1, ['slime', 'wolf']).length).toBeLessThan(riftWave(2, ['slime', 'wolf']).length);
    expect(riftWave(3, ['slime', 'wolf']).filter((f) => f.elite)).toEqual([{ monsterId: 'wolf', elite: true }]);
  });
});

describe('closing a rift', () => {
  it('waits for level 3 and the end of the first quests', () => {
    const core = GameCore.newGame(4);
    core.state.player.level = 3;
    expect(core.riftOpen()).toBe(core.state.tutorial === undefined || core.state.tutorial.done);
    const low = ready();
    low.state.player.level = 2;
    expect(low.riftOpen()).toBe(false);
    expect(low.closeRift().ok).toBe(false);
  });

  it('pays Essence and a tome once a day per region, and opens again the next day', () => {
    const core = ready();
    const before = core.state.loot.essence;
    const r = core.closeRift();
    expect(r.ok && r.value.essence).toBe(RIFT_REWARD.home.essence);
    expect(core.state.loot.essence).toBe(before + RIFT_REWARD.home.essence);
    expect(core.state.inventory.tomes).toHaveLength(1);
    expect(core.closeRift().ok).toBe(false);
    expect(core.riftOpen('ash')).toBe(true);
    core.state.world.day += 1;
    expect(core.riftOpen()).toBe(true);
  });

  it('gives mythril past home: 1 in the Highlands, 2 on the coast', () => {
    for (const [id, n] of [['home', undefined], ['ash', 1], ['coast', 2]] as const) {
      const core = ready();
      core.state.world.region = id;
      expect(core.closeRift().ok).toBe(true);
      expect(core.state.inventory.materials.mythril).toBe(n);
    }
  });

  it('is kept in the save, and a broken record is refused', () => {
    const core = ready();
    core.closeRift();
    const text = exportSave(core.snapshot());
    const back = importSave(text);
    expect(back.ok && back.value.rift).toEqual({ day: core.state.world.day, done: ['home'] });
    const bad = JSON.parse(text);
    (bad.state ?? bad).rift = { day: 'x', done: 3 };
    expect(importSave(JSON.stringify(bad)).ok).toBe(false);
  });
});
