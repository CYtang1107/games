import { describe, expect, it } from 'vitest';
import { rollDailyGates } from '../../../src/core/gates/spawner';
import { Rng } from '../../../src/core/rng';

const ids = () => {
  let n = 0;
  return () => `gate${++n}`;
};

describe('rollDailyGates', () => {
  it('opens 1–2 gates on distinct spawn points', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const gates = rollDailyGates('E', ['a', 'b', 'c'], new Rng(seed), ids());
      expect(gates.length).toBeGreaterThanOrEqual(1);
      expect(gates.length).toBeLessThanOrEqual(2);
      expect(new Set(gates.map((g) => g.spawnPointId)).size).toBe(gates.length);
      for (const g of gates) expect(g.trial).toBe(false);
    }
  });

  it('opens nothing without spawn points', () => {
    expect(rollDailyGates('E', [], new Rng(1), ids())).toEqual([]);
  });

  it('is one rank higher about a quarter of the time', () => {
    let higher = 0;
    let total = 0;
    for (let seed = 1; seed <= 400; seed++) {
      for (const g of rollDailyGates('E', ['a', 'b', 'c'], new Rng(seed), ids())) {
        total++;
        if (g.rank === 'D') higher++;
      }
    }
    expect(higher / total).toBeGreaterThan(0.18);
    expect(higher / total).toBeLessThan(0.32);
  });

  it('never goes above the first-version max rank', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const g of rollDailyGates('D', ['a', 'b'], new Rng(seed), ids())) expect(g.rank).toBe('D');
    }
  });
});
