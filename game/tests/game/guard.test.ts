import { describe, expect, it } from 'vitest';
import { blockOutcome, PARRY_MS } from '../../src/game/guard';

describe('blockOutcome', () => {
  it('takes full damage with the guard down', () => {
    expect(blockOutcome(10, null, 5000)).toEqual({ taken: 10, blocked: false, parry: false });
  });
  it('blocks to a quarter (rounded up) with the guard up', () => {
    expect(blockOutcome(10, 1000, 5000)).toEqual({ taken: 3, blocked: true, parry: false });
    expect(blockOutcome(1, 1000, 5000)).toEqual({ taken: 1, blocked: true, parry: false });
  });
  it('parries a strike that lands within PARRY_MS of raising the guard', () => {
    expect(blockOutcome(10, 5000 - PARRY_MS, 5000)).toEqual({ taken: 0, blocked: true, parry: true });
    expect(blockOutcome(10, 5000 - PARRY_MS - 1, 5000).parry).toBe(false);
  });
});
