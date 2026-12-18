import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { achievementById, unlockAchievements } from '../../src/core/achievements';
import { OFFERS, regionPrice } from '../../src/core/adventure';
import { exportSave, importSave, MIGRATIONS, migrate, validateState } from '../../src/core/save';
import { newGameState, SAVE_VERSION, STARTING_SHRINE } from '../../src/core/state';
import { rankIndex, type GameState } from '../../src/core/types';
import { DATA } from '../../src/data';
import { goal } from '../../src/game/journey';
import { allGateSpawnIds } from '../../src/world/regions';

const HOME = ['gate_spawn1', 'gate_spawn2', 'gate_spawn3'];

describe('save version 11', () => {
  it('starts at home, having visited only home', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(11);
    const s = newGameState(1);
    expect(s.world.region).toBe('home');
    expect(s.world.visited).toEqual(['home']);
  });

  it('migrates a version 10 save to home', () => {
    const v10 = JSON.parse(JSON.stringify(newGameState(3)));
    v10.version = 10;
    delete v10.world.region;
    delete v10.world.visited;
    expect(MIGRATIONS[10]).toBeDefined();
    const s = migrate(v10);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.world.region).toBe('home');
    expect(s.world.visited).toEqual(['home']);
    expect(importSave(JSON.stringify(v10)).ok).toBe(true);
  });

  it('rejects an unknown region, a shrine of no region and a Highland gate on a missing spawn', () => {
    const bad = (f: (s: GameState) => void) => {
      const s = newGameState(4);
      f(s);
      return validateState(s, DATA).errors;
    };
    expect(bad(() => {})).toEqual([]);
    expect(bad((s) => { (s.world as { region: string }).region = 'moon'; }).join()).toMatch(/region/);
    expect(bad((s) => { s.world.shrines.push('moon:well'); }).join()).toMatch(/shrine/);
    expect(bad((s) => { s.world.visited.push('moon'); }).join()).toMatch(/visited/);
    expect(bad((s) => { s.world.gates.push({ id: 'gate9', rank: 'C', seed: 1, spawnPointId: 'ash:gate_spawn9', trial: false }); }).join())
      .toMatch(/spawn/);
    expect(bad((s) => { s.world.gates.push({ id: 'gate9', rank: 'C', seed: 1, spawnPointId: 'ash:gate_spawn2', trial: false }); })).toEqual([]);
  });

  it('export and import carry the region and the visited list', () => {
    const c = GameCore.newGame(5);
    c.state.player.rank = 'C';
    expect(c.travel('ash').ok).toBe(true);
    const back = importSave(exportSave(c.snapshot()));
    if (!back.ok) throw new Error(back.reason);
    expect(back.value.world.region).toBe('ash');
    expect(back.value.world.visited).toEqual(['home', 'ash']);
  });
});

describe('the road east', () => {
  it('is sealed below rank C', () => {
    const c = GameCore.newGame(6);
    c.state.player.rank = 'D';
    const r = c.travel('ash');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('The road east is sealed. Reach rank C.');
    expect(c.state.world.region).toBe('home');
  });

  it('opens at rank C and records the visit; the way home is always open', () => {
    const c = GameCore.newGame(7);
    c.state.player.rank = 'C';
    expect(c.travel('ash').ok).toBe(true);
    expect(c.state.world.region).toBe('ash');
    expect(c.travel('home').ok).toBe(true);
    expect(c.travel('ash').ok).toBe(true);
    expect(c.state.world.visited).toEqual(['home', 'ash']);
    c.state.player.rank = 'E';
    expect(c.travel('home').ok).toBe(true);
  });

  it('cannot be taken from inside a gate', () => {
    const c = GameCore.newGame(8);
    c.state.player.rank = 'C';
    c.state.world.activeGate = { gateId: 'g', loot: { gear: [], tomes: [] }, bossKilled: false } as never;
    expect(c.travel('ash').ok).toBe(false);
  });
});

describe('daily gates per region', () => {
  it('opens no Highland gates below rank C', () => {
    for (let seed = 1; seed < 30; seed++) {
      const c = GameCore.newGame(seed);
      c.advanceDay(allGateSpawnIds());
      expect(c.state.world.gates.every((g) => !g.spawnPointId.startsWith('ash:'))).toBe(true);
    }
  });

  it('rolls Highland gates from rank C up to the player rank, at Highland spawns; home gates as before', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      const c = GameCore.newGame(seed);
      c.state.player.rank = 'A';
      c.advanceDay(allGateSpawnIds());
      const ash = c.state.world.gates.filter((g) => g.spawnPointId.startsWith('ash:'));
      const home = c.state.world.gates.filter((g) => !g.spawnPointId.startsWith('ash:'));
      expect(ash.length).toBeGreaterThan(0);
      expect(home.length).toBeGreaterThan(0);
      for (const g of ash) {
        expect(rankIndex(g.rank)).toBeGreaterThanOrEqual(rankIndex('C'));
        expect(rankIndex(g.rank)).toBeLessThanOrEqual(rankIndex('A'));
        expect(g.trial).toBe(false);
        seen.add(g.rank);
      }
      for (const g of home) expect(HOME).toContain(g.spawnPointId);
    }
    expect([...seen].sort()).toEqual(['A', 'B', 'C']);
  });

  it('leaves home gate rolls unchanged by the Highland spawns', () => {
    const a = GameCore.newGame(42);
    const b = GameCore.newGame(42);
    a.advanceDay(HOME);
    b.advanceDay(allGateSpawnIds());
    expect(b.state.world.gates.filter((g) => !g.spawnPointId.startsWith('ash:'))).toEqual(a.state.world.gates);
  });
});

describe('Emberfall', () => {
  it('sells 10% cheaper, rounded down, never free', () => {
    expect(regionPrice(-10, 0.9)).toBe(-9);
    expect(regionPrice(-5, 0.9)).toBe(-4);
    expect(regionPrice(-2, 0.9)).toBe(-1);
    expect(regionPrice(-1, 0.9)).toBe(-1);
    expect(regionPrice(-5, 1)).toBe(-5);
    expect(regionPrice(3, 0.9)).toBe(3); // selling to the merchant pays the same
  });

  it('charges the Emberfall price when the player stands in the Highlands', () => {
    const iron = OFFERS.findIndex((o) => o.id === 'iron' && o.price < 0);
    const c = GameCore.newGame(9);
    c.state.player.rank = 'C';
    c.state.loot.essence = 20;
    expect(c.offerPrice(iron)).toBe(-5);
    c.travel('ash');
    expect(c.offerPrice(iron)).toBe(-4);
    expect(c.trade(iron)).toBe(true);
    expect(c.state.loot.essence).toBe(16);
  });
});

describe('Highland achievements and journal', () => {
  it('Wayfarer: reach the Ashen Highlands', () => {
    const s = newGameState(10);
    expect(achievementById('wayfarer')).toBeDefined();
    expect(unlockAchievements(s, new Set(), 1)).not.toContain('wayfarer');
    s.world.visited.push('ash');
    expect(unlockAchievements(s, new Set(), 1)).toContain('wayfarer');
  });

  it('Emberbound: attune all three Highland shrines', () => {
    const s = newGameState(11);
    s.world.shrines.push('ash:emberfall', 'ash:ridge');
    expect(unlockAchievements(s, new Set(), 1)).not.toContain('emberbound');
    s.world.shrines.push('ash:caldera');
    expect(unlockAchievements(s, new Set(), 1)).toContain('emberbound');
  });

  it('points the journal east at rank C until the Highlands are visited', () => {
    const s = newGameState(12);
    s.loot.prayed = true;
    s.tally = { kills: 1 };
    s.world.gates = [{ id: 'g1', rank: 'C', seed: 1, spawnPointId: 'gate_spawn1', trial: false }];
    expect(goal(s)).toBe('gate');
    s.player.rank = 'C';
    expect(goal(s)).toBe('east');
    s.world.visited.push('ash');
    expect(goal(s)).toBe('gate');
    expect(s.world.shrines).toContain(STARTING_SHRINE);
  });

  it('never points the Highland journal at home-only places', () => {
    const s = newGameState(13);
    s.player.rank = 'C';
    s.world.region = 'ash';
    s.world.visited.push('ash');
    // The Lucky Draw stands only at home: the Highlands skip to the next goal there.
    expect(goal(s)).toBe('combat');
    s.tally = { kills: 1 };
    s.world.gates = [{ id: 'g1', rank: 'C', seed: 1, spawnPointId: 'ash:gate_spawn1', trial: false }];
    expect(goal(s)).toBe('gate');
    // Trials open only at home: the Highlands send the player back west for one.
    s.world.gates.push({ id: 't1', rank: 'C', seed: 2, spawnPointId: 'gate_spawn2', trial: true });
    expect(goal(s)).toBe('west');
    s.world.region = 'home';
    expect(goal(s)).toBe('draw');
    s.loot.prayed = true;
    expect(goal(s)).toBe('trial');
  });
});
