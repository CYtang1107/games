import { describe, expect, it } from 'vitest';
import { Mining, OreField } from '../../src/game/mining';
import { MINE_HOLD_MS, ORE_RESPAWN_MS } from '../../src/game/tuning';

describe('Mining', () => {
  it('mines after holding long enough on one node', () => {
    const m = new Mining();
    expect(m.hold('ore1', MINE_HOLD_MS / 2)).toBe(false);
    expect(m.progress).toBeCloseTo(0.5);
    expect(m.hold('ore1', MINE_HOLD_MS / 2)).toBe(true);
    expect(m.progress).toBe(0);
  });

  it('starts over when the node changes or the key is released', () => {
    const m = new Mining();
    m.hold('ore1', MINE_HOLD_MS - 10);
    expect(m.hold('ore2', 20)).toBe(false);
    m.release();
    expect(m.progress).toBe(0);
  });
});

describe('OreField', () => {
  it('makes a mined node unavailable until it respawns', () => {
    const f = new OreField();
    expect(f.available('ore1', 0)).toBe(true);
    f.deplete('ore1', 1000);
    expect(f.available('ore1', 1000 + ORE_RESPAWN_MS - 1)).toBe(false);
    expect(f.available('ore1', 1000 + ORE_RESPAWN_MS)).toBe(true);
    expect(f.available('ore2', 1000)).toBe(true);
  });
});
