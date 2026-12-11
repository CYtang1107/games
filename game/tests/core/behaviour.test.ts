import { describe, expect, it } from 'vitest';
import { applyTags } from '../../src/core/behaviour';
import { newGameState } from '../../src/core/state';

const behaviour = () => newGameState(1).behaviour;

describe('applyTags', () => {
  it('adds points without crossing anything below 100', () => {
    const b = behaviour();
    expect(applyTags(b, { stealth: 99 })).toEqual([]);
    expect(b.tags.stealth).toBe(99);
  });

  it('reports a tag once when it crosses 100', () => {
    const b = behaviour();
    applyTags(b, { stealth: 99 });
    expect(applyTags(b, { stealth: 3 })).toEqual(['stealth']);
    expect(applyTags(b, { stealth: 3 })).toEqual([]);
  });

  it('reports one entry per threshold crossed in a single jump', () => {
    const b = behaviour();
    expect(applyTags(b, { water: 350 })).toEqual(['water', 'water']);
    expect(b.thresholdsHit.water).toBe(2);
  });

  it('stops after the last threshold (700)', () => {
    const b = behaviour();
    expect(applyTags(b, { earth: 5000 })).toHaveLength(3);
    expect(applyTags(b, { earth: 5000 })).toEqual([]);
  });

  it('handles several tags in one call', () => {
    const b = behaviour();
    expect(applyTags(b, { stealth: 100, evasion: 100 }).sort()).toEqual(['evasion', 'stealth']);
  });

  it('ignores negative and NaN gains', () => {
    const b = behaviour();
    expect(applyTags(b, { stealth: -50 })).toEqual([]);
    expect(applyTags(b, { stealth: NaN })).toEqual([]);
    expect(b.tags.stealth).toBe(0);
  });
});
