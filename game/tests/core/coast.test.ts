import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { achievementById, unlockAchievements } from '../../src/core/achievements';
import { CODEX_SECTIONS, codexEntries, sectionIds } from '../../src/core/codex';
import { exportSave, importSave, MIGRATIONS, migrate, validateState } from '../../src/core/save';
import { newGameState, SAVE_VERSION } from '../../src/core/state';
import { rankIndex, type GameState } from '../../src/core/types';
import { DATA } from '../../src/data';
import { goal } from '../../src/game/journey';
import { pickTrack } from '../../src/audio/choose';
import { SONGS } from '../../src/audio/music';
import { allGateSpawnIds } from '../../src/world/regions';

const atA = (seed: number) => {
  const c = GameCore.newGame(seed);
  c.state.player.rank = 'A';
  return c;
};

describe('the road to the coast', () => {
  it('is sealed below rank A, with its own line', () => {
    const c = GameCore.newGame(1);
    c.state.player.rank = 'B';
    expect(c.travel('ash').ok).toBe(true);
    const r = c.travel('coast');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('The road to the coast is sealed. Reach rank A.');
    expect(c.state.world.region).toBe('ash');
  });

  it('opens at rank A, records the visit, and the way back is always open', () => {
    const c = atA(2);
    expect(c.travel('ash').ok).toBe(true);
    expect(c.travel('coast').ok).toBe(true);
    expect(c.state.world.region).toBe('coast');
    expect(c.state.world.visited).toEqual(['home', 'ash', 'coast']);
    expect(c.travel('ash').ok).toBe(true);
    expect(c.state.world.region).toBe('ash');
  });

  it('cannot be taken from inside a gate', () => {
    const c = atA(3);
    c.state.world.activeGate = { gateId: 'g', loot: { gear: [], tomes: [] }, bossKilled: false } as never;
    expect(c.travel('coast').ok).toBe(false);
  });
});

describe('coast gates', () => {
  it('opens none below rank A', () => {
    for (let seed = 1; seed < 30; seed++) {
      const c = GameCore.newGame(seed);
      c.state.player.rank = 'B';
      c.advanceDay(allGateSpawnIds());
      expect(c.state.world.gates.some((g) => g.spawnPointId.startsWith('coast:'))).toBe(false);
    }
  });

  it('rolls coast gates at rank A or above, up to the player rank', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      const c = GameCore.newGame(seed);
      c.state.player.rank = 'S';
      c.advanceDay(allGateSpawnIds());
      const coast = c.state.world.gates.filter((g) => g.spawnPointId.startsWith('coast:'));
      expect(coast.length).toBeGreaterThan(0);
      for (const g of coast) {
        expect(rankIndex(g.rank)).toBeGreaterThanOrEqual(rankIndex('A'));
        expect(g.trial).toBe(false);
        seen.add(g.rank);
      }
    }
    expect([...seen].sort()).toEqual(['A', 'S']);
  });
});

describe('save version 15', () => {
  it('is version 15, and the v14 migration changes nothing but the version', () => {
    expect(SAVE_VERSION).toBe(15);
    expect(MIGRATIONS[14]).toBeDefined();
    const v14 = JSON.parse(JSON.stringify(newGameState(4)));
    v14.version = 14;
    const s = migrate(v14);
    expect(s.version).toBe(15);
    expect({ ...s, version: 14 }).toEqual(v14);
  });

  it('accepts the coast region, its shrines and gates; rejects a coast gate on a missing spawn', () => {
    const errs = (f: (s: GameState) => void) => {
      const s = newGameState(5);
      f(s);
      return validateState(s, DATA).errors;
    };
    expect(errs((s) => {
      s.world.region = 'coast';
      s.world.visited.push('ash', 'coast');
      s.world.shrines.push('coast:saltmere', 'coast:reef', 'coast:lighthouse');
      s.world.gates.push({ id: 'gate9', rank: 'A', seed: 1, spawnPointId: 'coast:gate_spawn1', trial: false });
    })).toEqual([]);
    expect(errs((s) => { s.world.gates.push({ id: 'gate9', rank: 'A', seed: 1, spawnPointId: 'coast:gate_spawn7', trial: false }); }).join())
      .toMatch(/spawn/);
  });

  it('export and import carry the coast', () => {
    const c = atA(6);
    c.travel('ash');
    c.travel('coast');
    const back = importSave(exportSave(c.snapshot()));
    if (!back.ok) throw new Error(back.reason);
    expect(back.value.world.region).toBe('coast');
  });
});

describe('coast achievements, journal, codex, music and fishing', () => {
  it('Tidewalker: reach the Sunken Coast', () => {
    const s = newGameState(7);
    expect(achievementById('tidewalker')).toBeDefined();
    expect(unlockAchievements(s, new Set(), 1)).not.toContain('tidewalker');
    s.world.visited.push('ash', 'coast');
    expect(unlockAchievements(s, new Set(), 1)).toContain('tidewalker');
  });

  it('Lighthouse Keeper: attune all three coast shrines', () => {
    const s = newGameState(8);
    expect(achievementById('lighthouse_keeper')).toBeDefined();
    s.world.shrines.push('coast:saltmere', 'coast:reef');
    expect(unlockAchievements(s, new Set(), 1)).not.toContain('lighthouse_keeper');
    s.world.shrines.push('coast:lighthouse');
    expect(unlockAchievements(s, new Set(), 1)).toContain('lighthouse_keeper');
  });

  it('points the journal to the coast at rank A, after the Highlands, until visited', () => {
    const s = newGameState(9);
    s.loot.prayed = true;
    s.tally = { kills: 1 };
    s.world.gates = [{ id: 'g1', rank: 'A', seed: 1, spawnPointId: 'gate_spawn1', trial: false }];
    s.player.rank = 'B';
    s.world.visited.push('ash');
    expect(goal(s)).toBe('gate');
    s.player.rank = 'A';
    expect(goal(s)).toBe('coast');
    s.world.visited.push('coast');
    expect(goal(s)).toBe('gate');
    // The Highlands come first for a hunter who skipped them.
    const t = newGameState(10);
    t.loot.prayed = true;
    t.tally = { kills: 1 };
    t.player.rank = 'A';
    expect(goal(t)).toBe('east');
  });

  it('lists the coast and its shrines in the codex', () => {
    expect(CODEX_SECTIONS).toContain('regions');
    expect(sectionIds('regions')).toEqual(['home', 'ash', 'coast']);
    expect(sectionIds('shrines')).toEqual(expect.arrayContaining(['coast:saltmere', 'coast:reef', 'coast:lighthouse']));
    expect(sectionIds('shrines')).toHaveLength(9);
    const s = newGameState(11);
    expect(codexEntries(s).regions.find((e) => e.id === 'coast')!.found).toBe(false);
    s.world.visited.push('ash', 'coast');
    s.world.shrines.push('coast:reef');
    expect(codexEntries(s).regions.find((e) => e.id === 'coast')!.found).toBe(true);
    expect(codexEntries(s).shrines.find((e) => e.id === 'coast:reef')!.found).toBe(true);
  });

  it('plays its own track on the coast', () => {
    expect(SONGS.coast).toBeDefined();
    expect(pickTrack({ inGate: false, bossNear: false, night: false, dead: false, region: 'coast' })).toBe('coast');
    expect(pickTrack({ inGate: true, bossNear: false, night: false, dead: false, region: 'coast' })).toBe('gate');
  });

  it('fishes with more luck on the coast (rarer fish bite more often)', () => {
    const c = atA(12);
    const home = c.luck('fishing');
    c.travel('ash');
    expect(c.luck('fishing')).toBe(home);
    c.travel('coast');
    expect(c.luck('fishing')).toBeGreaterThan(home);
  });
});
