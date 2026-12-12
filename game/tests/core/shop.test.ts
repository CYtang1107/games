import { expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { newGameState } from '../../src/core/state';
import { PRAYER_ODDS } from '../../src/core/items/anvil';

it('grants one free prayer, persists it and never spends on refusals', () => {
  const core = new GameCore(newGameState(17));
  expect(core.pray().ok).toBe(true);
  const saved = JSON.stringify(core.state);
  const next = new GameCore(JSON.parse(saved));
  expect(next.pray().ok).toBe(false);
  expect(JSON.stringify(next.state)).toBe(saved);
  next.state.loot.essence = 3;
  core.state.loot.essence = 3;
  expect(next.pray()).toEqual(core.pray());
  expect(next.state.inventory.gear).toHaveLength(2);
  expect(next.state.loot.essence).toBe(0);
  expect(PRAYER_ODDS.reduce((n, o) => n + o.weight, 0)).toBe(100);
});

it('charges only for stock and delivers the advertised item', () => {
  const core = new GameCore(newGameState(9));
  core.state.loot.essence = 9;
  expect(core.buyEquipment('missing').ok).toBe(false);
  expect(core.buyEquipment('iron_armor').ok).toBe(true);
  expect(core.buyEquipment('iron_armor').ok).toBe(false);
  expect(core.state.loot.essence).toBe(0);
  expect(core.state.inventory.gear.map(g => g.baseId)).toEqual(['iron_armor']);
});
