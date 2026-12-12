import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { rarityWeights } from '../../src/core/loot/rarity';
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
    expect(odds).toEqual(rarityWeights(core.luck(), core.legendaryBonus()));
    expect(odds.legendary).toBeCloseTo(4.75);
    expect(withLuk(0).drawOdds().legendary).toBeLessThan(odds.legendary);
    core.state.loot.essence = 3 * 6000;
    let legendary = 0;
    for (let i = 0; i < 6000; i++) {
      const r = core.pray();
      if (r.ok && r.value.rarity === 'legendary') legendary++;
    }
    expect(legendary / 6000).toBeGreaterThan(0.035);
    expect(legendary / 6000).toBeLessThan(0.06);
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
