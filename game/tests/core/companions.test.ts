import { describe, expect, it } from 'vitest';
import {
  BIND_CAP, ELITE, MAX_SHADE_LEVEL, ROSTER_CAP, SHADE_KINDS, bindChance, eliteSpawns, gainShadeXp, releaseShade,
  setShadeActive, shadeDamage, shadeKillXp, shadeKind, shadeSlots, shadeSpeed, shadeXpNeeded, trimActiveShades,
} from '../../src/core/companions';
import { GameCore } from '../../src/core/GameCore';
import { achievementById, unlockAchievements } from '../../src/core/achievements';
import { exportSave, importSave, migrate } from '../../src/core/save';
import { SAVE_VERSION, newGameState } from '../../src/core/state';
import type { Companion, GameState, Rank } from '../../src/core/types';
import { BALANCE } from '../../src/data/balance';
import { MONSTERS } from '../../src/data/monsters';

const shade = (id: string, monsterId = 'wolf', level = 1, xp = 0): Companion => ({ id, monsterId, level, xp });
const withRoster = (n: number, rank: Rank = 'E'): GameState => {
  const s = newGameState(4);
  s.player.rank = rank;
  s.companions = Array.from({ length: n }, (_, i) => shade(`c${i + 1}`));
  s.activeShades = [];
  s.nextId = n + 1;
  return s;
};

describe('elites', () => {
  it('are bigger, tougher and worth more', () => {
    expect(ELITE.size).toBeCloseTo(1.35);
    expect(ELITE.hp).toBe(3);
    expect(ELITE.damage).toBe(1.5);
    expect(ELITE.xp).toBe(3);
    expect(ELITE.gearDrop).toBe(2);
  });

  it('appear on about half the floors, always (twice) with the tower Elite modifier, and replay from the seed', () => {
    let floors = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const picks = eliteSpawns(seed, 6, false);
      expect(picks.length).toBeLessThanOrEqual(1);
      for (const i of picks) expect(i).toBeGreaterThanOrEqual(0), expect(i).toBeLessThan(6);
      floors += picks.length;
      expect(eliteSpawns(seed, 6, false)).toEqual(picks);
      const mod = eliteSpawns(seed, 6, true);
      expect(mod.length).toBe(2);
      expect(new Set(mod).size).toBe(2);
    }
    expect(floors).toBeGreaterThan(160);
    expect(floors).toBeLessThan(240);
    expect(eliteSpawns(9, 0, true)).toEqual([]);
    expect(eliteSpawns(9, 1, true)).toEqual([0]);
  });
});

describe('binding', () => {
  it('starts at 55%, grows with PER above 5 and half the Luck crit bonus, and stops at 90%', () => {
    expect(bindChance(5, 0)).toBeCloseTo(0.55);
    expect(bindChance(3, 0)).toBeCloseTo(0.55);
    expect(bindChance(15, 0)).toBeCloseTo(0.65);
    expect(bindChance(5, 0.1)).toBeCloseTo(0.6);
    expect(bindChance(200, 0)).toBe(BIND_CAP);
    expect(BIND_CAP).toBe(0.9);
  });
});

describe('active slots', () => {
  it('are 1 at E to C, 2 at B and A, 3 at S', () => {
    expect((['E', 'D', 'C', 'B', 'A', 'S'] as Rank[]).map(shadeSlots)).toEqual([1, 1, 1, 2, 2, 3]);
  });

  it('set active up to the slot count, and rest', () => {
    const s = withRoster(3, 'B');
    expect(setShadeActive(s, 'c1', true)).toBeNull();
    expect(setShadeActive(s, 'c1', true)).toBeNull();
    expect(s.activeShades).toEqual(['c1']);
    expect(setShadeActive(s, 'c2', true)).toBeNull();
    expect(setShadeActive(s, 'c3', true)).toMatch(/slots/);
    expect(setShadeActive(s, 'nope', true)).toMatch(/Unknown/);
    expect(setShadeActive(s, 'c1', false)).toBeNull();
    expect(s.activeShades).toEqual(['c2']);
    expect(setShadeActive(s, 'c3', true)).toBeNull();
    expect(s.activeShades).toEqual(['c2', 'c3']);
  });

  it('trims extra active shades instead of refusing them', () => {
    const s = withRoster(4, 'E');
    s.activeShades = ['c1', 'c2', 'c3'];
    expect(trimActiveShades(s)).toBe(2);
    expect(s.activeShades).toEqual(['c1']);
  });
});

describe('release', () => {
  it('removes the shade and its active slot', () => {
    const s = withRoster(2);
    s.activeShades = ['c2'];
    expect(releaseShade(s, 'c2')).toBe(true);
    expect(releaseShade(s, 'c2')).toBe(false);
    expect(s.companions!.map((c) => c.id)).toEqual(['c1']);
    expect(s.activeShades).toEqual([]);
  });
});

describe('shade experience', () => {
  it('takes a quarter of the kill XP and 60 x level squared to level', () => {
    expect(shadeKillXp(15)).toBe(3);
    expect(shadeKillXp(210)).toBe(52);
    expect(shadeXpNeeded(1)).toBe(60);
    expect(shadeXpNeeded(3)).toBe(540);
    const c = shade('c1');
    expect(gainShadeXp(c, 59)).toBe(0);
    expect(gainShadeXp(c, 1)).toBe(1);
    expect(c).toMatchObject({ level: 2, xp: 0 });
    expect(gainShadeXp(c, 240 + 540 + 10)).toBe(2);
    expect(c).toMatchObject({ level: 4, xp: 10 });
  });

  it('stops at level 10', () => {
    const c = shade('c1');
    expect(gainShadeXp(c, 1e9)).toBe(MAX_SHADE_LEVEL - 1);
    expect(c).toMatchObject({ level: MAX_SHADE_LEVEL, xp: 0 });
    expect(gainShadeXp(c, 500)).toBe(0);
    expect(c.xp).toBe(0);
  });
});

describe('kinds and perks', () => {
  it('covers every normal monster, and falls back to the Slime row', () => {
    for (const m of MONSTERS.filter((x) => !x.boss)) expect(SHADE_KINDS[m.id], m.id).toBeDefined();
    expect(shadeKind('nobody')).toEqual(SHADE_KINDS.slime);
    expect(shadeKind('wolf')).toEqual({ intervalMs: 800, perk: 'quick' });
    expect(shadeKind('void_acolyte').perk).toBe('pierce');
    expect(shadeKind('hive_drone').perk).toBe('leech');
  });

  it('scales damage with level, heavier for the Stone Imp, and moves the quick ones faster', () => {
    expect(shadeDamage(10, 1, 'wolf')).toBe(6);
    expect(shadeDamage(100, 10, 'wolf')).toBe(120);
    expect(shadeDamage(100, 10, 'stone_imp')).toBe(180);
    expect(shadeSpeed('wolf')).toBeCloseTo(1.25);
    expect(shadeSpeed('cave_bat')).toBeCloseTo(1.25);
    expect(shadeSpeed('slime')).toBe(1);
  });
});

describe('in the game', () => {
  const inGate = (seed = 3) => {
    const s = newGameState(seed);
    s.world.gates.push({ id: 'gate1', rank: 'E', seed: 11, spawnPointId: 'p', trial: false });
    s.nextId = 2;
    const core = new GameCore(s);
    core.handle({ type: 'GateEntered', gateId: 'gate1' });
    return core;
  };
  const kill = (core: GameCore, monsterId: string, extra: { elite?: boolean; shadeId?: string } = {}) =>
    core.handle({ type: 'Kill', monsterId, firstStrike: false, lowHp: false, sinceLastKillMs: 9999, ...extra });

  it('gives three times the XP for an elite', () => {
    const a = inGate(), b = inGate();
    kill(a, 'slime');
    kill(b, 'slime', { elite: true });
    expect(a.state.player.xp).toBe(10);
    expect(b.state.player.xp).toBe(30);
  });

  it('binds only a fallen elite, once, with the forced roll', () => {
    const core = inGate();
    expect(core.bindShade('wolf', true).ok).toBe(false);
    kill(core, 'wolf');
    expect(core.bindShade('wolf', true).ok).toBe(false);
    kill(core, 'wolf', { elite: true });
    const r = core.bindShade('wolf', true);
    expect(r.ok && r.value?.monsterId).toBe('wolf');
    expect(r.ok && r.notices.map((n) => n.type)).toEqual(['shadeBound']);
    expect(core.bindShade('wolf', true).ok).toBe(false);
    kill(core, 'slime', { elite: true });
    const lost = core.bindShade('slime', false);
    expect(lost.ok && lost.value).toBeNull();
    expect(lost.ok && lost.notices.map((n) => n.type)).toEqual(['shadeLost']);
    expect(core.state.companions!.map((c) => c.monsterId)).toEqual(['wolf']);
    // A new shade rests until the player sets it active.
    expect(core.state.activeShades).toEqual([]);
  });

  it('rolls with the game Rng and the bind chance', () => {
    let bound = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const core = inGate(seed);
      kill(core, 'slime', { elite: true });
      const r = core.bindShade('slime');
      if (r.ok && r.value) bound++;
    }
    expect(bound).toBeGreaterThan(85);
    expect(bound).toBeLessThan(135);
    expect(inGate().bindChance()).toBeCloseTo(0.55);
  });

  it('refuses when the roster is full', () => {
    const core = inGate();
    const s = core.state as GameState;
    s.companions = Array.from({ length: ROSTER_CAP }, (_, i) => shade(`c${100 + i}`));
    expect(core.rosterFull()).toBe(true);
    kill(core, 'wolf', { elite: true });
    const r = core.bindShade('wolf', true);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toMatch(/full/);
  });

  it('feeds kill XP to the shade that landed it, with a level-up notice', () => {
    const core = inGate();
    const s = core.state as GameState;
    s.companions = [shade('c7', 'boar', 1, 55)];
    s.activeShades = ['c7'];
    const notices = kill(core, 'boar', { shadeId: 'c7' });
    expect(s.companions[0]).toMatchObject({ level: 2, xp: 2 });
    expect(notices.some((n) => n.type === 'shadeLevelUp')).toBe(true);
  });

  it('sets active, rests and releases through the core', () => {
    const s = withRoster(2, 'E');
    const core = new GameCore(s);
    expect(core.shadeSlots()).toBe(1);
    expect(core.setShadeActive('c1', true).ok).toBe(true);
    expect(core.setShadeActive('c2', true).ok).toBe(false);
    expect(core.activeShades().map((c) => c.id)).toEqual(['c1']);
    expect(core.setShadeActive('c1', false).ok).toBe(true);
    expect(core.releaseShade('c2').ok).toBe(true);
    expect(core.releaseShade('c2').ok).toBe(false);
    expect(core.state.companions!.map((c) => c.id)).toEqual(['c1']);
  });
});

describe('achievements', () => {
  it('Arise, Legion and Kinship', () => {
    for (const id of ['arise', 'legion', 'kinship']) {
      const a = achievementById(id)!;
      expect(a, id).toBeDefined();
      for (const lang of ['en', 'zh', 'ja'] as const) expect(a.desc[lang].length).toBeGreaterThan(0);
    }
    const s = withRoster(0);
    expect(unlockAchievements(s, new Set(), 1)).toEqual([]);
    s.companions = [shade('c1')];
    expect(unlockAchievements(s, new Set(), 1)).toEqual(['arise']);
    s.companions = Array.from({ length: 7 }, (_, i) => shade(`c${i + 1}`));
    expect(unlockAchievements(s, new Set(), 1)).toEqual([]);
    s.companions.push(shade('c8'));
    expect(unlockAchievements(s, new Set(), 1)).toEqual(['legion']);
    s.companions[3]!.level = 10;
    expect(unlockAchievements(s, new Set(), 1)).toEqual(['kinship']);
  });
});

describe('save version 10', () => {
  it('migrates a v9 save to an empty roster', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(10);
    const old = { ...newGameState(5), version: 9 } as Record<string, unknown>;
    delete old.companions;
    delete old.activeShades;
    const m = migrate(old as { version: number });
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.companions).toEqual([]);
    expect(m.activeShades).toEqual([]);
    const loaded = importSave(JSON.stringify(old));
    expect(loaded.ok && loaded.value.companions).toEqual([]);
  });

  it('keeps a roster through export and import, and never reuses its ids', () => {
    const s = withRoster(3, 'B');
    s.activeShades = ['c1', 'c3'];
    s.nextId = 1;
    const r = importSave(exportSave(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.companions).toEqual(s.companions);
    expect(r.value.activeShades).toEqual(['c1', 'c3']);
    expect(r.value.nextId).toBeGreaterThan(3);
  });

  it('rejects bad ids, monsters, levels and rosters', () => {
    const bad = (edit: (s: GameState) => void) => {
      const s = withRoster(2, 'B');
      edit(s);
      return importSave(JSON.stringify(s)).ok;
    };
    expect(bad(() => {})).toBe(true);
    expect(bad((s) => { s.companions![0]!.monsterId = 'dragon'; })).toBe(false);
    expect(bad((s) => { s.companions![0]!.monsterId = 'slime_king'; })).toBe(false);
    expect(bad((s) => { s.companions![0]!.level = 11; })).toBe(false);
    expect(bad((s) => { s.companions![0]!.level = 0; })).toBe(false);
    expect(bad((s) => { s.companions![0]!.xp = -1; })).toBe(false);
    expect(bad((s) => { s.companions![1]!.id = 'c1'; })).toBe(false);
    expect(bad((s) => { (s.companions![0] as unknown as { id: number }).id = 4; })).toBe(false);
    expect(bad((s) => { s.companions = Array.from({ length: ROSTER_CAP + 1 }, (_, i) => shade(`c${i + 1}`)); })).toBe(false);
    expect(bad((s) => { s.activeShades = ['c9']; })).toBe(false);
    expect(bad((s) => { s.activeShades = ['c1', 'c1']; })).toBe(false);
    expect(bad((s) => { (s as unknown as { companions: string }).companions = 'x'; })).toBe(false);
  });

  it('trims too many active shades on import', () => {
    const s = withRoster(3, 'E');
    s.activeShades = ['c2', 'c1', 'c3'];
    const r = importSave(JSON.stringify(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.activeShades).toEqual(['c2']);
    expect(r.notices.some((n) => n.type === 'warning')).toBe(true);
  });

  it('the luck crit bonus feeds the bind chance', () => {
    const s = newGameState(2);
    s.player.stats.luk = 20;
    s.player.stats.per = 10;
    expect(new GameCore(s).bindChance()).toBeCloseTo(0.55 + 0.05 + (20 * BALANCE.critPerLuk) / 2);
  });
});
