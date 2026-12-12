import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { drawWeights, rarityWeights } from '../../src/core/loot/rarity';
import { newGameState } from '../../src/core/state';
import { STATS } from '../../src/core/types';

const withLuk = (luk: number, seed = 1) => {
  const st = newGameState(seed);
  st.player.stats.luk = luk;
  return new GameCore(st);
};

describe('the Luck stat', () => {
  it('is a stat that starts at 0 and takes stat points', () => {
    expect(STATS).toContain('luk');
    const st = newGameState(1);
    expect(st.player.stats.luk).toBe(0);
    st.player.statPoints = 2;
    const core = new GameCore(st);
    expect(core.allocateStat('luk').ok).toBe(true);
    expect(core.state.player.stats.luk).toBe(1);
    expect(core.state.player.statPoints).toBe(1);
  });

  it('adds 0.5% crit per point on top of Perception', () => {
    const base = withLuk(0).derivedStats().critChance;
    expect(withLuk(10).derivedStats().critChance).toBeCloseTo(base + 0.05);
  });

  it('counts 3 item Luck per point for every activity', () => {
    for (const a of ['combat', 'mining', 'fishing', 'smithing'] as const) {
      expect(withLuk(4).luck(a) - withLuk(0).luck(a)).toBe(12);
    }
  });

  it('gives a capped Legendary bonus', () => {
    expect(withLuk(0).legendaryBonus()).toBe(0);
    expect(withLuk(20).legendaryBonus()).toBeCloseTo(1);
    expect(withLuk(500).legendaryBonus()).toBe(3);
  });

  it('boosts the Lucky Draw odds and the draw follows them', () => {
    const core = withLuk(60, 3);
    const odds = core.drawOdds();
    const luckOnly = rarityWeights(core.luck(), core.legendaryBonus());
    for (const r of ['uncommon', 'rare', 'epic', 'legendary'] as const) expect(odds[r]).toBeGreaterThanOrEqual(luckOnly[r]);
    expect(odds.legendary).toBeCloseTo(4.75);
    expect(withLuk(0).drawOdds().legendary).toBeLessThan(odds.legendary);
    core.state.loot.essence = 3 * 6000;
    let legendary = 0;
    for (let i = 0; i < 6000; i++) {
      // Clear the pity counters so only the shown odds decide the roll.
      core.state.loot.epicMisses = 0;
      core.state.loot.legendMisses = 0;
      const r = core.pray();
      if (r.ok && r.value.rarity === 'legendary') legendary++;
    }
    expect(legendary / 6000).toBeGreaterThan(0.035);
    expect(legendary / 6000).toBeLessThan(0.06);
  });
});

describe('the Lucky Draw floor', () => {
  it('never gives worse odds than the old 50/30/15/4/1 table', () => {
    // Base PER 5 gives a little Luck, so epic sits near 4.1 and common near 49.9.
    const table = { common: 50, uncommon: 30, rare: 15, epic: 4, legendary: 1 };
    const zero = withLuk(0).drawOdds();
    for (const r of Object.keys(table) as (keyof typeof table)[]) expect(Math.abs(zero[r] - table[r])).toBeLessThanOrEqual(0.15);
    expect(drawWeights(0, 0)).toEqual(table);
    for (const luk of [0, 5, 20, 60, 200]) {
      const odds = withLuk(luk).drawOdds();
      expect(Object.values(odds).reduce((n, w) => n + w, 0)).toBeCloseTo(100);
      expect(odds.uncommon).toBeGreaterThanOrEqual(30);
      expect(odds.rare).toBeGreaterThanOrEqual(15);
      expect(odds.epic).toBeGreaterThanOrEqual(4);
      expect(odds.legendary).toBeGreaterThanOrEqual(1);
    }
  });

  it('draws with the odds it shows', () => {
    const core = withLuk(0, 5);
    core.state.loot.essence = 3 * 6000;
    let common = 0;
    for (let i = 0; i < 6000; i++) {
      // Clear the pity counters so only the shown odds decide the roll.
      core.state.loot.epicMisses = 0;
      core.state.loot.legendMisses = 0;
      const r = core.pray();
      if (r.ok && r.value.rarity === 'common') common++;
    }
    expect(common / 6000).toBeGreaterThan(0.46);
    expect(common / 6000).toBeLessThan(0.54);
  });
});

describe('Ascendant (all stats) and Luck', () => {
  it('raises LUK like every other stat', async () => {
    const { makeGear } = await import('../../src/core/items/gear');
    const { GEAR_BASES } = await import('../../src/data/gear');
    const plain = withLuk(0);
    const st = newGameState(1);
    st.inventory.gear.push(makeGear('w1', GEAR_BASES.find((b) => b.id === 'iron_sword')!, 'legendary', [{ affixId: 'ascendant', tier: 1 }]));
    const core = new GameCore(st);
    expect(core.equip('w1').ok).toBe(true);
    // +2 all stats: PER +2 counts 2 Luck, LUK +2 counts 6.
    expect(core.luck('combat') - plain.luck('combat')).toBe(8);
    expect(core.legendaryBonus()).toBeCloseTo(0.1);
  });
});
