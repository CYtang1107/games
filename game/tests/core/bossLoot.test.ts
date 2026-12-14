import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { newGameState } from '../../src/core/state';
import { rarityIndex, type Gate, type GameState } from '../../src/core/types';
import type { ActionEvent } from '../../src/core/events';
import { DATA } from '../../src/data';

const gate = (rank: 'E' | 'D', id = 'gate1'): Gate => ({ id, rank, seed: 77, spawnPointId: 'p1', trial: false });
const kill = (monsterId: string, fightMs?: number): ActionEvent => ({
  type: 'Kill', monsterId, firstStrike: false, lowHp: false, sinceLastKillMs: 9000, ...(fightMs === undefined ? {} : { fightMs }),
});

function inGate(seed: number, floor?: number, mutate?: (s: GameState) => void): GameCore {
  const s = newGameState(seed);
  s.world.gates.push(gate('E'));
  mutate?.(s);
  const core = new GameCore(s);
  core.handle({ type: 'GateEntered', gateId: 'gate1' });
  if (floor) (core.state.world.activeGate as { floor?: number }).floor = floor;
  return core;
}

describe('boss kills in the core', () => {
  it('a first B1 kill records the fight, gives Rare+ gear and the boss trophy', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const core = inGate(seed);
      core.handle(kill('slime_king', 41234));
      expect(core.state.bossRecord.slime_king).toEqual({ kills: 1, bestMs: 41234 });
      const loot = core.state.world.activeGate!.loot;
      expect(loot.materials.trophy_slime_king).toBe(1);
      // The B1 guardian relic (locked, Legendary) comes as well; the boss drop is the other piece.
      expect(loot.gear.filter((g) => g.locked).map((g) => g.name)).toEqual(['Jade Thunderbow']);
      const drops = loot.gear.filter((g) => !g.locked);
      expect(drops).toHaveLength(1);
      expect(rarityIndex(drops[0]!.rarity)).toBeGreaterThanOrEqual(rarityIndex('rare'));
    }
  });

  it('a depth boss records its own id and trophy, and still gives its soul', () => {
    const core = inGate(5, 3);
    core.handle(kill('slime_king', 9000));
    expect(core.state.bossRecord.infernal_blacksmith).toEqual({ kills: 1, bestMs: 9000 });
    expect(core.state.bossRecord.slime_king).toBeUndefined();
    expect(core.state.world.activeGate!.loot.materials.trophy_infernal_blacksmith).toBe(1);
    expect(core.state.souls).toEqual([3]);
  });

  it('repeat kills give a trophy about 35% of the time, the same whatever the Luck', () => {
    const count = (luk: number) => {
      let trophies = 0;
      const results: boolean[] = [];
      for (let seed = 1; seed <= 400; seed++) {
        const core = inGate(seed, undefined, (s) => {
          s.bossRecord = { slime_king: { kills: 1, bestMs: 50000 } };
          s.player.stats.luk = luk;
          s.player.stats.per = 5 + luk;
        });
        core.handle(kill('slime_king', 60000));
        const got = (core.state.world.activeGate!.loot.materials.trophy_slime_king ?? 0) > 0;
        results.push(got);
        if (got) trophies++;
        expect(core.state.bossRecord.slime_king).toEqual({ kills: 2, bestMs: 50000 });
      }
      return { rate: trophies / 400, results };
    };
    const plain = count(0);
    const lucky = count(40);
    expect(plain.rate).toBeGreaterThan(0.28);
    expect(plain.rate).toBeLessThan(0.42);
    expect(lucky.results).toEqual(plain.results);
  });

  it('a kill with no fight time still counts, and normal monsters keep no record', () => {
    const core = inGate(2);
    core.handle(kill('slime'));
    expect(core.state.bossRecord).toEqual({});
    core.handle(kill('slime_king'));
    expect(core.state.bossRecord.slime_king).toEqual({ kills: 1, bestMs: null });
  });

  it('the boss of another rank does not count', () => {
    const core = inGate(2);
    core.handle(kill('stone_warden', 100));
    expect(core.state.bossRecord).toEqual({});
  });
});

describe('set bonuses in derived stats', () => {
  const wear = (core: GameCore, setId: string, n: number, from = 0) => {
    const s = core.state as GameState;
    DATA.gearBases.filter((b) => b.set === setId).slice(from, n).forEach((b, i) => {
      const id = `w${setId}${from + i}`;
      s.inventory.gear.push({ id, baseId: b.id, name: b.name, slot: b.slot, rarity: 'common', affixes: [] });
      expect(core.equip(id).ok).toBe(true);
    });
  };

  it('2 pieces give +10% boss damage, 4 pieces give the theme as well', () => {
    const core = GameCore.newGame(1);
    const before = core.derivedStats();
    expect(before.bossDamage).toBe(0);
    expect(before.guardReduction).toBe(0);
    wear(core, 'slime_king', 2);
    expect(core.derivedStats().bossDamage).toBeCloseTo(0.1);
    expect(core.derivedStats().lifesteal).toBe(0);
    wear(core, 'slime_king', 4, 2);
    expect(core.derivedStats().lifesteal).toBeCloseTo(0.08);
  });

  it('the Stone Warden set cuts damage while guarding; the helm adds defense', () => {
    const core = GameCore.newGame(1);
    const before = core.derivedStats().defense;
    wear(core, 'stone_warden', 4);
    const d = core.derivedStats();
    expect(d.guardReduction).toBeCloseTo(0.3);
    const helm = DATA.gearBases.find((b) => b.id === 'stone_warden_helm')!;
    const chest = DATA.gearBases.find((b) => b.id === 'stone_warden_armor')!;
    expect(d.defense).toBe(before + helm.defense + chest.defense);
  });
});
