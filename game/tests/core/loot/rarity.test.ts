import { describe, expect, it } from 'vitest';
import { rarityWeights, rollRarity } from '../../../src/core/loot/rarity';
import { Rng } from '../../../src/core/rng';

const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

describe('rarityWeights', () => {
  it('equals the base table with no luck', () => {
    expect(rarityWeights(0)).toEqual({ common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 });
  });

  it('moves 0.2 points per Luck from Common to the others, in proportion', () => {
    const w = rarityWeights(50);
    expect(w.common).toBeCloseTo(50);
    expect(w.uncommon).toBeCloseTo(31.25);
    expect(w.rare).toBeCloseTo(12.5);
    expect(w.legendary).toBeCloseTo(1.25);
    expect(sum(w)).toBeCloseTo(100);
  });

  it('caps the shift at 30 points', () => {
    expect(rarityWeights(1000).common).toBeCloseTo(30);
  });
});

describe('rarityWeights with non-finite Luck', () => {
  it('treats NaN as no luck', () => {
    expect(rarityWeights(NaN)).toEqual(rarityWeights(0));
  });

  it('treats Infinity as no luck', () => {
    expect(rarityWeights(Infinity)).toEqual(rarityWeights(0));
  });
});

describe('rollRarity', () => {
  it('matches the base odds over many rolls', () => {
    const rng = new Rng(11);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 20000; i++) {
      const r = rollRarity(rng, 0);
      counts[r] = (counts[r] ?? 0) + 1;
    }
    expect(counts.common! / 20000).toBeGreaterThan(0.58);
    expect(counts.common! / 20000).toBeLessThan(0.62);
    expect(counts.rare! / 20000).toBeGreaterThan(0.09);
    expect(counts.rare! / 20000).toBeLessThan(0.11);
  });
});
