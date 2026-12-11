import { describe, expect, it } from 'vitest';
import { HIGH_RARITIES, pickAffixForRarity, rollTomeRarity } from '../../../src/core/loot/tomes';
import { Rng } from '../../../src/core/rng';
import { AFFIXES } from '../../../src/data/affixes';

/** An Rng that always rolls 0.999: the unluckiest possible player. */
class UnluckyRng extends Rng {
  override next(): number {
    return 0.999;
  }
}

describe('rollTomeRarity', () => {
  it('counts misses and resets after a Rare-or-better tome', () => {
    const loot = { pity: 0 };
    const rng = new Rng(21);
    for (let i = 0; i < 500; i++) {
      const before = loot.pity;
      const r = rollTomeRarity(loot, 0, rng);
      if (HIGH_RARITIES.includes(r)) expect(loot.pity).toBe(0);
      else expect(loot.pity).toBe(before + 1);
    }
  });

  it('guarantees Rare-or-better on the 40th roll for the unluckiest player', () => {
    const loot = { pity: 0 };
    const rng = new UnluckyRng(1);
    const rolls = Array.from({ length: 40 }, () => rollTomeRarity(loot, 0, rng));
    expect(rolls.slice(0, 39).every((r) => !HIGH_RARITIES.includes(r))).toBe(true);
    expect(HIGH_RARITIES).toContain(rolls[39]);
  });

  it('never goes more than 40 rolls without a Rare-or-better tome', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const loot = { pity: 0 };
      const rng = new Rng(seed);
      let gap = 0;
      for (let i = 0; i < 5000; i++) {
        gap++;
        if (HIGH_RARITIES.includes(rollTomeRarity(loot, 0, rng))) {
          expect(gap).toBeLessThanOrEqual(40);
          gap = 0;
        }
      }
    }
  });
});

describe('pickAffixForRarity', () => {
  it('picks an affix of the rolled rarity', () => {
    expect(pickAffixForRarity(AFFIXES, 'epic', new Rng(1)).id).toBe('tempest');
  });

  it('falls back to a lower rarity when none exists', () => {
    const noEpic = AFFIXES.filter((a) => a.rarity !== 'epic');
    expect(pickAffixForRarity(noEpic, 'epic', new Rng(1)).rarity).toBe('rare');
  });
});
