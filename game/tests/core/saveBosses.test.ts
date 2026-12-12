import { describe, expect, it } from 'vitest';
import { importSave, MIGRATIONS } from '../../src/core/save';
import { newGameState, SAVE_VERSION } from '../../src/core/state';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const version5 = (): any => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = newGameState(1) as any;
  delete s.bossRecord;
  delete s.equipped.helm;
  delete s.equipped.charm;
  s.version = 5;
  return s;
};

describe('save version 6: boss record and set slots', () => {
  it('is the current version and new games start with an empty record and empty helm and charm', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(6);
    const s = newGameState(1);
    expect(s.bossRecord).toEqual({});
    expect(s.equipped).toEqual({ weapon: null, armor: null, tool: null, helm: null, charm: null });
  });

  it('the migration from 5 adds bossRecord: {} and the two empty slots, keeping what is worn', () => {
    const old = version5();
    old.equipped.weapon = 'g9';
    const out = MIGRATIONS[5]!(old);
    expect(out.bossRecord).toEqual({});
    expect(out.equipped).toEqual({ weapon: 'g9', armor: null, tool: null, helm: null, charm: null });
  });

  it('a version 5 save loads', () => {
    const r = importSave(JSON.stringify(version5()));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.version).toBe(SAVE_VERSION);
    expect(r.value.bossRecord).toEqual({});
  });

  it('keeps a valid record and rejects a damaged one', () => {
    const s = newGameState(1);
    s.bossRecord = { slime_king: { kills: 2, bestMs: 41000 }, frost_queen: { kills: 1, bestMs: null } };
    const r = importSave(JSON.stringify(s));
    expect(r.ok && r.value.bossRecord).toEqual(s.bossRecord);
    for (const bad of [[], 'x', { slime_king: { kills: -1, bestMs: null } }, { slime_king: { kills: 1, bestMs: 'fast' } }, { slime_king: null }, { slime_king: { kills: 1.5, bestMs: 2 } }]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const b = newGameState(1) as any;
      b.bossRecord = bad;
      expect(importSave(JSON.stringify(b)).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});
