import { describe, expect, it } from 'vitest';
import { availableCatches, rollCatch } from '../../../src/core/loot/catch';
import { Rng } from '../../../src/core/rng';
import { FISH } from '../../../src/data/catches';

describe('availableCatches', () => {
  it('hides catches above the mastery level', () => {
    expect(availableCatches(FISH, 1).map((f) => f.id)).toEqual(['minnow', 'carp']);
  });
});

describe('rollCatch', () => {
  it('never returns a fish the player cannot catch yet', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 2000; i++) expect(['minnow', 'carp']).toContain(rollCatch(FISH, 1, 0, rng).id);
  });

  it('more Luck means more tier-3 catches', () => {
    const count = (luck: number) => {
      const rng = new Rng(8);
      let rare = 0;
      for (let i = 0; i < 20000; i++) if (rollCatch(FISH, 30, luck, rng).tier === 3) rare++;
      return rare;
    };
    expect(count(100)).toBeGreaterThan(count(0) * 2);
  });
});
