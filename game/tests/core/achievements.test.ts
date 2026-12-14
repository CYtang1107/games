import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { ACHIEVEMENTS, achievementById, achievementView, unlockAchievements } from '../../src/core/achievements';
import { importSave, MIGRATIONS, migrate, validateState } from '../../src/core/save';
import { newGameState, SAVE_VERSION } from '../../src/core/state';
import type { GameState } from '../../src/core/types';
import { BALANCE } from '../../src/data/balance';
import { DATA } from '../../src/data';
import { ICON_ART } from '../../src/scenes/iconArt';

const fresh = (): GameState => newGameState(7);
const unlockedBy = (s: GameState, facts: string[] = []): string[] => unlockAchievements(s, new Set(facts), 1000);

describe('achievement list', () => {
  it('has about thirty entries with unique ids, three languages and a real icon', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.name.length, a.id).toBeGreaterThan(0);
      for (const lang of ['en', 'zh', 'ja'] as const) expect(a.desc[lang].length, `${a.id} ${lang}`).toBeGreaterThan(0);
      expect(ICON_ART[a.icon], `${a.id} icon ${a.icon}`).toBeDefined();
    }
  });

  it('keeps a few secrets, and one mastery per weapon kind', () => {
    const hidden = ACHIEVEMENTS.filter((a) => a.hidden).map((a) => a.id);
    expect(hidden.length).toBeGreaterThanOrEqual(3);
    for (const kind of ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow']) expect(achievementById(`mastery_${kind}`)).toBeDefined();
  });

  it('lists every rank up to S and every rank boss, now that S can be reached', () => {
    expect(BALANCE.maxRank).toBe('S');
    for (const r of ['D', 'C', 'B', 'A', 'S']) expect(achievementById(`rank_${r}`), r).toBeDefined();
    for (const id of ['slime_king', 'stone_warden', 'lantern_wraith', 'bell_colossus', 'hive_sovereign', 'eclipse_monarch', 'golden_dragon']) {
      expect(achievementById(`boss_${id}`), id).toBeDefined();
    }
  });

  it('proves the C to S rank and boss achievements from the state', () => {
    const s = fresh();
    s.player.rank = 'S';
    s.bossRecord = { eclipse_monarch: { kills: 1, bestMs: null }, lantern_wraith: { kills: 1, bestMs: null } };
    const got = unlockedBy(s);
    for (const id of ['rank_C', 'rank_B', 'rank_A', 'rank_S', 'boss_eclipse_monarch', 'boss_lantern_wraith']) expect(got).toContain(id);
  });
});

describe('state checks', () => {
  it('a new game proves nothing', () => {
    expect(unlockedBy(fresh())).toEqual([]);
  });

  it('reads the play counts that already exist', () => {
    const s = fresh();
    s.tally = { kills: 100, parries: 1, crafts: 1, fish: 1, ore: 1 };
    expect(unlockedBy(s).sort()).toEqual(['centurion', 'first_blood', 'first_craft', 'first_fish', 'first_ore', 'steel_answer']);
  });

  it('bosses, depths, rank, luck and essence', () => {
    const s = fresh();
    s.bossRecord = { slime_king: { kills: 1, bestMs: null }, golden_dragon: { kills: 1, bestMs: 9000 } };
    s.player.rank = 'D';
    s.player.stats.luk = 10;
    s.loot.essence = 10000;
    expect(unlockedBy(s).sort()).toEqual(['boss_golden_dragon', 'boss_slime_king', 'depths_b5', 'hoarder', 'lucky_star', 'rank_D']);
  });

  it('skills: first, signature and fusion', () => {
    const s = fresh();
    s.skills.push({ id: 's1', name: 'Glacial Step', source: 'unique', action: 'Dash', element: 'Frost', modifier: 'Quick', uses: 0, level: 1 });
    expect(unlockedBy(s).sort()).toEqual(['first_skill', 'fusion']);
    s.skills.push({ id: 's2', name: 'Lance', source: 'generated', action: 'Lance', element: 'none', modifier: null, uses: 0, level: 1 });
    expect(unlockedBy(s)).toEqual(['signature']);
  });

  it('gear: a legendary held, a full boss set worn', () => {
    const s = fresh();
    const pieces = ['weapon', 'helm', 'armor', 'charm'] as const;
    for (const slot of pieces) {
      const base = DATA.gearBases.find((b) => b.set === 'slime_king' && b.slot === slot)!;
      s.inventory.gear.push({ id: `g${slot}`, baseId: base.id, name: base.name, slot, rarity: slot === 'charm' ? 'legendary' : 'rare', affixes: [] });
      s.equipped[slot] = `g${slot}`;
    }
    expect(unlockedBy(s).sort()).toEqual(['full_set', 'legendary']);
  });

  it('weapon mastery is the third threshold of that weapon', () => {
    const s = fresh();
    s.behaviour.thresholdsHit.axe = 2;
    expect(unlockedBy(s)).toEqual([]);
    s.behaviour.thresholdsHit.axe = 3;
    expect(unlockedBy(s)).toEqual(['mastery_axe']);
  });
});

describe('unlocking', () => {
  it('records the time once and never again', () => {
    const s = fresh();
    s.tally = { kills: 1 };
    expect(unlockAchievements(s, new Set(), 5000)).toEqual(['first_blood']);
    expect(unlockAchievements(s, new Set(), 9000)).toEqual([]);
    expect(s.achievements).toEqual({ first_blood: 5000 });
  });

  it('facts unlock moments the state cannot prove later', () => {
    const s = fresh();
    expect(unlockedBy(s, ['untouchable', 'draw_legendary', 'not_an_achievement'])).toEqual(['untouchable', 'draw_legendary']);
  });
});

describe('save', () => {
  it('version 7 adds an empty achievement record', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(7);
    expect(fresh().achievements).toEqual({});
    const old = { ...fresh(), version: 6 } as Record<string, unknown>;
    delete old.achievements;
    expect(migrate(old as { version: number }, MIGRATIONS).achievements).toEqual({});
    const r = importSave(JSON.stringify(old));
    expect(r.ok && r.value.achievements).toEqual({});
  });

  it('rejects a broken achievement record', () => {
    const s = fresh();
    (s as { achievements: unknown }).achievements = { first_blood: -1 };
    expect(validateState(s).errors).toContain('Invalid achievements.');
    (s as { achievements: unknown }).achievements = [];
    expect(validateState(s).errors).toContain('Invalid achievements.');
  });
});

describe('GameCore and achievements', () => {
  const bossKill = (core: GameCore, over: Record<string, unknown> = {}) => {
    core.advanceDay(['p1', 'p2', 'p3']);
    const gate = core.state.world.gates[0]!;
    core.handle({ type: 'GateEntered', gateId: gate.id });
    const boss = core.data.monsters.find((m) => m.boss && m.rank === gate.rank)!.id;
    core.handle({ type: 'Kill', monsterId: boss, firstStrike: false, lowHp: false, sinceLastKillMs: 9000, ...over });
  };

  it('queues unlocks from events and hands them over once', () => {
    const core = GameCore.newGame(3);
    core.handle({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 1 });
    expect(core.takeAchievements()).toEqual(['first_blood']);
    expect(core.takeAchievements()).toEqual([]);
    expect(core.state.achievements!.first_blood).toBeGreaterThan(0);
  });

  it('a hitless, low-HP, bare-handed boss kill is noticed as it happens', () => {
    const core = GameCore.newGame(4);
    bossKill(core, { hitless: true, lowHp: true });
    const got = core.takeAchievements();
    expect(got).toEqual(expect.arrayContaining(['untouchable', 'close_shave', 'bare_knuckles']));
  });

  it('a boss kill with a hit taken and a weapon equipped is not untouchable', () => {
    const core = GameCore.newGame(4);
    const st = core.state as GameState;
    st.inventory.gear.push({ id: 'gw', baseId: 'copper_sword', name: 'Copper Sword', slot: 'weapon', rarity: 'common', affixes: [] });
    core.equip('gw');
    bossKill(core, { hitless: false });
    const got = core.takeAchievements();
    expect(got).not.toContain('untouchable');
    expect(got).not.toContain('bare_knuckles');
  });

  it('a soul cast and a long wait for a bite', () => {
    const core = GameCore.newGame(5);
    core.handle({ type: 'SoulCast' });
    core.handle({ type: 'FishCaught', waitMs: 46000 });
    expect(core.takeAchievements()).toEqual(expect.arrayContaining(['soul_cast', 'patient_angler', 'first_fish']));
  });

  it('a legendary from the Lucky Draw', () => {
    const st = newGameState(6);
    st.loot.legendMisses = 49;
    const core = new GameCore(st);
    expect(core.pray().ok).toBe(true);
    expect(core.takeAchievements()).toEqual(expect.arrayContaining(['draw_legendary', 'legendary']));
  });

  it('a loaded save earns what it already proves, quietly, and says how many', () => {
    const st = newGameState(8);
    st.tally = { kills: 120 };
    st.player.rank = 'D';
    const core = new GameCore(st);
    expect(core.recognised).toBe(3);
    expect(core.takeAchievements()).toEqual([]);
    expect(Object.keys(core.state.achievements!).sort()).toEqual(['centurion', 'first_blood', 'rank_D']);
    expect(GameCore.newGame(9).recognised).toBe(0);
  });
});

describe('the list as the tab shows it', () => {
  it('counts unlocks and keeps secrets until they are earned', () => {
    const s = fresh();
    s.achievements = { first_blood: 1765584000000, hoarder: 1765584000000 };
    const view = achievementView(s, 'zh');
    expect(view.length).toBe(ACHIEVEMENTS.length);
    expect(view.filter((v) => v.at !== null).map((v) => v.id)).toEqual(['first_blood', 'hoarder']);
    const shave = view.find((v) => v.id === 'close_shave')!;
    expect(shave).toMatchObject({ name: '???', desc: '隐藏成就', icon: 'unknown', at: null });
    expect(view.find((v) => v.id === 'hoarder')).toMatchObject({ name: "Dragon's Hoard", icon: 'silver' });
    expect(view.find((v) => v.id === 'centurion')!.desc).toBe('击败 100 只怪物。');
  });
});
