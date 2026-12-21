import { describe, expect, it } from 'vitest';
import { achievementById } from '../../src/core/achievements';
import {
  CODEX_MILESTONES, CODEX_SECTIONS, cleanCodex, codexEntries, codexProgress, codexPay, sectionIds,
} from '../../src/core/codex';
import { GameCore } from '../../src/core/GameCore';
import { MIGRATIONS, migrate, validateState } from '../../src/core/save';
import { SAVE_VERSION } from '../../src/core/state';
import type { GameState } from '../../src/core/types';
import { BOSS_SETS, SET_BASES } from '../../src/data/bossSets';
import { MONSTERS } from '../../src/data/monsters';

const mutable = (core: GameCore): GameState => core.state as GameState;
const kill = (monsterId: string) => ({ type: 'Kill' as const, monsterId, firstStrike: false, lowHp: false, sinceLastKillMs: 5000 });

/** Everything a codex can find, marked found, on a fresh game. */
function completeAll(s: GameState): void {
  for (const id of sectionIds('monsters')) s.codex!.kills[id] = 3;
  for (const id of sectionIds('bosses')) s.bossRecord[id] = { kills: 1, bestMs: null };
  s.codex!.bound = [...sectionIds('shades')];
  s.codex!.sets = [...sectionIds('sets')];
  s.world.visited = [...sectionIds('regions')];
  s.world.shrines = [...sectionIds('shrines')];
}

describe('the codex sections', () => {
  it('has six sections with the expected entries', () => {
    expect(CODEX_SECTIONS).toEqual(['monsters', 'bosses', 'shades', 'sets', 'regions', 'shrines']);
    expect(sectionIds('monsters')).toEqual(MONSTERS.filter((m) => !m.boss).map((m) => m.id));
    expect(sectionIds('shades')).toEqual(sectionIds('monsters'));
    expect(sectionIds('sets')).toEqual(BOSS_SETS.map((b) => b.id));
    expect(sectionIds('bosses')).toContain('golden_dragon');
    expect(sectionIds('regions')).toEqual(['home', 'ash', 'coast']);
    expect(sectionIds('shrines')).toHaveLength(9);
  });

  it('a new game has found only home and the house shrine', () => {
    const core = GameCore.newGame(1);
    const p = codexProgress(core.state);
    expect(p.sections.monsters).toEqual({ found: 0, total: 8 });
    expect(p.sections.regions).toEqual({ found: 1, total: 3 });
    expect(p.sections.shrines).toEqual({ found: 1, total: 9 });
    expect(p.found).toBe(2);
    expect(p.total).toBe(Object.values(p.sections).reduce((n, x) => n + x.total, 0));
    const wolf = codexEntries(core.state).monsters.find((e) => e.id === 'wolf')!;
    expect(wolf).toMatchObject({ found: false, kills: 0 });
  });

  it('counts kills per monster, a boss kill in the boss record, a bound shade and a set piece', () => {
    const core = GameCore.newGame(2);
    core.handle(kill('wolf'));
    core.handle(kill('wolf'));
    expect(core.state.codex!.kills.wolf).toBe(2);
    expect(codexEntries(core.state).monsters.find((e) => e.id === 'wolf')).toMatchObject({ found: true, kills: 2 });
    const s = mutable(core);
    s.bossRecord.slime_king = { kills: 1, bestMs: 1000 };
    expect(codexProgress(s).sections.bosses.found).toBe(1);
    // A bound shade.
    s.world.gates.push({ id: 'gate_x', rank: 'E', seed: 5, spawnPointId: 'home', trial: false });
    core.handle({ type: 'GateEntered', gateId: 'gate_x' });
    core.handle({ ...kill('slime'), elite: true });
    expect(core.bindShade('slime', true).ok).toBe(true);
    expect(core.state.codex!.bound).toEqual(['slime']);
    // A set piece in the inventory is found once noticed, and stays found after it is sold.
    const piece = SET_BASES[0]!;
    s.inventory.gear.push({ id: 'g_set', baseId: piece.id, name: piece.name, slot: piece.slot, rarity: 'rare', affixes: [] });
    core.takeCodexMilestones();
    expect(core.state.codex!.sets).toEqual([piece.set]);
    s.inventory.gear = s.inventory.gear.filter((g) => g.id !== 'g_set');
    core.takeCodexMilestones();
    expect(core.state.codex!.sets.length).toBe(1);
  });
});

describe('codex milestones', () => {
  it('pays 300, 600, 1000 and 1500 Essence at 25, 50, 75 and 100%, each once', () => {
    expect(CODEX_MILESTONES).toEqual([25, 50, 75, 100]);
    expect(CODEX_MILESTONES.map(codexPay)).toEqual([300, 600, 1000, 1500]);
    const core = GameCore.newGame(3);
    const s = mutable(core);
    const before = s.loot.essence;
    expect(core.takeCodexMilestones()).toEqual([]);
    completeAll(s);
    const notices = core.takeCodexMilestones();
    expect(notices).toEqual([
      { type: 'codexMilestone', pct: 25, essence: 300 },
      { type: 'codexMilestone', pct: 50, essence: 600 },
      { type: 'codexMilestone', pct: 75, essence: 1000 },
      { type: 'codexMilestone', pct: 100, essence: 1500 },
    ]);
    expect(s.loot.essence).toBe(before + 3400);
    expect(s.codex!.paid).toEqual([25, 50, 75, 100]);
    expect(core.takeCodexMilestones()).toEqual([]);
    expect(s.loot.essence).toBe(before + 3400);
  });

  it('unlocks Archivist at 100%', () => {
    const core = GameCore.newGame(4);
    expect(achievementById('archivist')).toBeDefined();
    expect(core.takeAchievements()).not.toContain('archivist');
    completeAll(mutable(core));
    expect(core.takeAchievements()).toContain('archivist');
  });
});

describe('the codex in the save', () => {
  it('arrived in version 14: a version 13 save is back-filled', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(14);
    const old = GameCore.newGame(5).snapshot() as any;
    delete old.codex;
    old.version = 13;
    old.companions = [{ id: 'c1', monsterId: 'boar', level: 1, xp: 0 }];
    const setBase = BOSS_SETS[0]!.id;
    old.inventory.gear.push({ id: 'g99', baseId: `${setBase}_helm`, name: 'x', slot: 'helm', rarity: 'rare', affixes: [] });
    old.bossRecord = { slime_king: { kills: 2, bestMs: null } };
    const s = migrate(old, MIGRATIONS);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.codex.bound).toEqual(['boar']);
    expect(s.codex.sets).toEqual([setBase]);
    expect(s.codex.paid).toEqual([]);
    expect(s.codex.kills.boar).toBe(1);
    expect(s.codex.kills.wolf).toBe(0);
    expect(Object.keys(s.codex.kills).sort()).toEqual([...sectionIds('monsters')].sort());
    expect(codexProgress(s).sections.bosses.found).toBe(1);
  });

  it('drops unknown ids, and refuses bad counts or milestones', () => {
    expect(cleanCodex({ kills: { wolf: 2, dragonfly: 4 }, bound: ['slime', 'ghost', 'slime'], sets: ['nope', 'slime_king'], paid: [25] }))
      .toEqual({ codex: { kills: { wolf: 2 }, bound: ['slime'], sets: ['slime_king'], paid: [25] }, dropped: 3 });
    expect(cleanCodex({ kills: { wolf: -1 }, bound: [], sets: [], paid: [] })).toBeNull();
    expect(cleanCodex({ kills: { wolf: 1.5 }, bound: [], sets: [], paid: [] })).toBeNull();
    expect(cleanCodex({ kills: {}, bound: [], sets: [], paid: [30] })).toBeNull();
    expect(cleanCodex({ kills: {}, bound: [], sets: [], paid: [25, 25] })).toBeNull();
    expect(cleanCodex({ kills: {}, bound: 'slime', sets: [], paid: [] })).toBeNull();
    expect(cleanCodex([])).toBeNull();
    const core = GameCore.newGame(6);
    const s = mutable(core);
    s.codex = { kills: { wolf: 1, ghost: 2 }, bound: [], sets: [], paid: [] };
    const v = validateState(s);
    expect(v.errors).toEqual([]);
    expect(v.warnings.join(' ')).toMatch(/codex/i);
    expect(s.codex).toEqual({ kills: { wolf: 1 }, bound: [], sets: [], paid: [] });
    s.codex = { kills: { wolf: -3 }, bound: [], sets: [], paid: [] };
    expect(validateState(s).errors).toContain('Invalid codex.');
  });
});
