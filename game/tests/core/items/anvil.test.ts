import { describe, expect, it } from 'vitest';
import { applyTomeToGear, canBuyTome, combineTomePair, salvageValue } from '../../../src/core/items/anvil';
import { makeGear } from '../../../src/core/items/gear';
import { AFFIXES } from '../../../src/data/affixes';
import { GEAR_BASES } from '../../../src/data/gear';
import type { Tome } from '../../../src/core/types';

const sword = () => makeGear('g1', GEAR_BASES.find((b) => b.id === 'iron_sword')!, 'common', []);
const tome = (affixId: string, tier: 1 | 2 | 3 = 1, id = 't1'): Tome => ({ id, affixId, tier });

describe('applyTomeToGear', () => {
  it('adds the affix into a free slot', () => {
    const g = sword();
    expect(applyTomeToGear(g, tome('keen'), AFFIXES).ok).toBe(true);
    expect(g.affixes).toEqual([{ affixId: 'keen', tier: 1 }]);
  });

  it('refuses when no slot is free', () => {
    const g = sword();
    applyTomeToGear(g, tome('keen'), AFFIXES);
    expect(applyTomeToGear(g, tome('swift'), AFFIXES)).toEqual({ ok: false, reason: 'Iron Sword has no free affix slot.' });
  });

  it('upgrades an existing affix to a higher tier even when slots are full', () => {
    const g = sword();
    applyTomeToGear(g, tome('keen'), AFFIXES);
    expect(applyTomeToGear(g, tome('keen', 2), AFFIXES).ok).toBe(true);
    expect(g.affixes).toEqual([{ affixId: 'keen', tier: 2 }]);
  });

  it('refuses a same-or-lower tier of an affix the gear already has', () => {
    const g = sword();
    applyTomeToGear(g, tome('keen', 2), AFFIXES);
    expect(applyTomeToGear(g, tome('keen', 1), AFFIXES).ok).toBe(false);
  });

  it('refuses an affix that does not fit the gear slot', () => {
    expect(applyTomeToGear(sword(), tome('angler'), AFFIXES)).toEqual({ ok: false, reason: 'Angler cannot be applied to weapon gear.' });
  });
});

describe('combineTomePair', () => {
  it('turns two identical tomes into the next tier', () => {
    expect(combineTomePair(tome('swift', 1, 'a'), tome('swift', 1, 'b'))).toEqual({
      ok: true, value: { affixId: 'swift', tier: 2 }, notices: [],
    });
  });

  it('refuses mismatched tomes, the same tome twice, and tier III', () => {
    expect(combineTomePair(tome('swift', 1, 'a'), tome('keen', 1, 'b')).ok).toBe(false);
    expect(combineTomePair(tome('swift', 1, 'a'), tome('swift', 2, 'b')).ok).toBe(false);
    expect(combineTomePair(tome('swift', 1, 'a'), tome('swift', 1, 'a')).ok).toBe(false);
    expect(combineTomePair(tome('swift', 3, 'a'), tome('swift', 3, 'b'))).toEqual({ ok: false, reason: 'Tier III is the highest tier.' });
  });
});

describe('Essence', () => {
  it('salvages for 1 / 3 / 9', () => {
    expect([1, 2, 3].map((t) => salvageValue(tome('keen', t as 1 | 2 | 3)))).toEqual([1, 3, 9]);
  });

  it('buying needs 20 Essence and a known affix', () => {
    expect(canBuyTome(19, 'keen', AFFIXES)).toEqual({ ok: false, reason: 'Need 20 Essence; you have 19.' });
    expect(canBuyTome(20, 'nope', AFFIXES)).toEqual({ ok: false, reason: 'Unknown affix nope.' });
    expect(canBuyTome(20, 'keen', AFFIXES).ok).toBe(true);
  });
});
