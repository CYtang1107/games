import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng';

describe('Rng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = new Rng(123);
    const b = new Rng(123);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('gives different sequences for different seeds', () => {
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });

  it('returns floats in [0, 1)', () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('int() is inclusive at both ends', () => {
    const r = new Rng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(r.int(1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it('continues the same sequence from a saved state', () => {
    const r = new Rng(55);
    r.next();
    r.next();
    const resumed = new Rng(r.state);
    expect(resumed.next()).toBe(r.next());
  });

  it('weighted() never picks zero-weight entries and follows weights', () => {
    const r = new Rng(3);
    let a = 0;
    for (let i = 0; i < 10000; i++) {
      const pick = r.weighted([
        { item: 'a', weight: 3 },
        { item: 'b', weight: 1 },
        { item: 'never', weight: 0 },
      ]);
      expect(pick).not.toBe('never');
      if (pick === 'a') a++;
    }
    expect(a / 10000).toBeGreaterThan(0.72);
    expect(a / 10000).toBeLessThan(0.78);
  });

  it('pick() throws on an empty list', () => {
    expect(() => new Rng(1).pick([])).toThrow('pick from empty list');
  });

  it('chance(1) is always true and chance(0) always false', () => {
    const r = new Rng(4);
    for (let i = 0; i < 100; i++) {
      expect(r.chance(1)).toBe(true);
      expect(r.chance(0)).toBe(false);
    }
  });
});
