import { expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { migrate } from '../../src/core/save';
import { towerEssence } from '../../src/core/tower';

it('a tower run climbs past B5, records the best floor and banks Essence only on leaving', () => {
  const core = GameCore.newGame(11);
  expect(core.enterTower().ok).toBe(true);
  expect(core.towerRun()?.floor ?? 1).toBe(1);
  expect(core.descend().ok).toBe(false);
  for (let f = 1; f <= 6; f++) {
    expect(core.clearTowerFloor().ok).toBe(true);
    expect(core.clearTowerFloor().ok).toBe(false);
    expect(core.descend().ok).toBe(true);
  }
  expect(core.towerRun()!.floor).toBe(7);
  expect(core.state.towerBest).toBe(7);
  const before = core.state.loot.essence;
  const pool = core.towerRun()!.essence!;
  expect(pool).toBe([1, 2, 3, 4, 5, 6].reduce((a, f) => a + towerEssence(f), 0));
  core.handle({ type: 'GateLeft' });
  expect(core.state.loot.essence).toBe(before + pool);
  expect(core.state.world.gates.some((g) => g.tower)).toBe(false);
});

it('falling in the tower loses the pool', () => {
  const core = GameCore.newGame(12);
  core.enterTower();
  core.clearTowerFloor();
  const before = core.state.loot.essence;
  core.handle({ type: 'GateFailed' });
  expect(core.state.loot.essence).toBe(before);
  expect(core.state.towerBest).toBe(1);
});

it('save v8 adds towerBest', () => {
  expect(migrate({ version: 7 } as any).towerBest).toBe(0);
});

it('tower achievements unlock from the best floor', () => {
  const core = GameCore.newGame(13);
  (core.state as { towerBest?: number }).towerBest = 25;
  const got = core.takeAchievements();
  expect(got).toContain('tower_10');
  expect(got).toContain('tower_25');
  expect(got).not.toContain('tower_50');
});

it('a tower vault follows the tower floor, not the five-floor gate rule', () => {
  const vaultAt = (floor: number, seed: number) => {
    const core = GameCore.newGame(seed);
    core.enterTower();
    core.towerRun()!.floor = floor;
    core.clearTowerFloor();
    expect(core.openChest('vault').ok).toBe(true);
    return core.towerRun()!.loot.gear.at(-1)!.rarity;
  };
  const rank = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  for (let seed = 1; seed <= 12; seed++) {
    expect(rank.indexOf(vaultAt(10, seed))).toBeGreaterThanOrEqual(2);
    expect(rank.indexOf(vaultAt(25, seed))).toBeGreaterThanOrEqual(3);
  }
  // Floors 3 and 5 of the tower no longer get the gate's Rare and Epic minimums.
  const low = Array.from({ length: 30 }, (_, i) => vaultAt(5, 100 + i));
  expect(low.some((r) => rank.indexOf(r) < 2)).toBe(true);
});
