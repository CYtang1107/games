import { describe, expect, it } from 'vitest';
import { GameCore } from '../src/core/GameCore';
import { HIGH_RARITIES, rollTomeRarity } from '../src/core/loot/tomes';
import { rollRarity } from '../src/core/loot/rarity';
import { Rng } from '../src/core/rng';
import { exportSave, importSave } from '../src/core/save';

describe('simulation: drop rates', () => {
  it('rarity rolls match the table within 1.5 points', () => {
    const rng = new Rng(2026);
    const n = 20000;
    const counts: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const r = rollRarity(rng, 0);
      counts[r] = (counts[r] ?? 0) + 1;
    }
    const expected: Record<string, number> = { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 };
    for (const [r, pct] of Object.entries(expected)) {
      expect(Math.abs(((counts[r] ?? 0) / n) * 100 - pct)).toBeLessThan(1.5);
    }
  });
});

describe('simulation: hard work catches up with luck', () => {
  it('the unluckiest player gets a Rare-or-better tome by roll 40, every time', () => {
    class Unlucky extends Rng {
      override next(): number {
        return 0.999;
      }
    }
    const loot = { pity: 0 };
    const rng = new Unlucky(1);
    for (let cycle = 0; cycle < 5; cycle++) {
      let rolls = 0;
      let rarity;
      do {
        rarity = rollTomeRarity(loot, 0, rng);
        rolls++;
      } while (!HIGH_RARITIES.includes(rarity));
      expect(rolls).toBe(40);
    }
  });
});

describe('simulation: 10,000 actions of play', () => {
  it('runs without errors, grows skills, unlocks Patient Angler and saves cleanly', () => {
    const core = GameCore.newGame(777);
    for (let i = 0; i < 5000; i++) {
      core.handle({ type: 'FishCaught', waitMs: 9000 });
      core.handle({ type: 'OreMined' });
    }
    const s = core.state;
    expect(s.player.level).toBeGreaterThan(10);
    expect(s.player.masteries.fishing.level).toBeGreaterThan(10);
    expect(s.skills.some((k) => k.name === 'Patient Angler')).toBe(true);
    expect(s.skills.filter((k) => k.source === 'generated').length).toBeGreaterThanOrEqual(3);
    expect(s.inventory.tomes.length).toBeGreaterThan(0);

    const snap = core.snapshot();
    const back = importSave(exportSave(snap));
    expect(back.ok && back.value).toEqual(snap);
  });
});
