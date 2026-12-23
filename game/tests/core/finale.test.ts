import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, unlockAchievements } from '../../src/core/achievements';
import { BOSS_IDS } from '../../src/core/bosses';
import { FINALE_BOSS, FINALE_REWARD, FINALE_TILE, OATH_AFFIXES, OATH_BASE, finaleMarks, finaleOpen, finaleWon } from '../../src/core/finale';
import { GameCore } from '../../src/core/GameCore';
import { rollGear } from '../../src/core/items/gear';
import { riftSpot } from '../../src/core/rifts';
import { Rng } from '../../src/core/rng';
import { exportSave, importSave } from '../../src/core/save';
import { SAVE_VERSION } from '../../src/core/state';
import { DATA } from '../../src/data';
import { isStock } from '../../src/data/gear';
import { MONSTERS } from '../../src/data/monsters';
import { goal } from '../../src/game/journey';
import { isSolid } from '../../src/world/map';
import { regionMap, townCentre } from '../../src/world/regions';

/** A hunter who has met all three conditions. */
function ready(seed = 5): GameCore {
  const core = GameCore.newGame(seed);
  const st = core.state as any;
  st.player.level = 60;
  st.player.rank = 'S';
  st.bossRecord = { eclipse_monarch: { kills: 1, bestMs: 60000 } };
  st.souls = [1, 2, 3, 4, 5];
  st.tutorial = { step: 9, done: true };
  return core;
}

describe('the ring', () => {
  it('lights one mark per condition and opens only with all three', () => {
    const core = GameCore.newGame(1);
    const st = core.state as any;
    expect(finaleMarks(st)).toEqual([false, false, false]);
    st.player.rank = 'S';
    expect(finaleMarks(st)).toEqual([true, false, false]);
    st.bossRecord.eclipse_monarch = { kills: 1, bestMs: null };
    expect(finaleMarks(st)).toEqual([true, true, false]);
    st.souls = [1, 2, 3, 5];
    expect(finaleOpen(st)).toBe(false);
    st.souls = [5, 4, 3, 2, 1];
    expect(finaleMarks(st)).toEqual([true, true, true]);
    expect(finaleOpen(st)).toBe(true);
  });

  it('stands on open grass, clear of the monsters, the gates, the shrines and the rift', () => {
    const map = regionMap('home');
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - FINALE_TILE.x, p.y - FINALE_TILE.y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) expect(isSolid(map, FINALE_TILE.x + dx, FINALE_TILE.y + dy)).toBe(false);
    for (const p of [...map.monsterSpawns, ...map.gateSpawns, map.playerSpawn]) expect(far(p)).toBeGreaterThanOrEqual(5);
    for (let day = 1; day <= 200; day++) expect(far(riftSpot(map, day, 'home', townCentre('home'), [...map.gateSpawns, FINALE_TILE])!)).toBeGreaterThanOrEqual(4);
  });

  it('is the goal while open and not yet beaten; elsewhere the goal is to go home', () => {
    const core = ready();
    const st = core.state as any;
    st.loot.prayed = true;
    st.tally = { kills: 5 };
    st.world.visited = ['home', 'ash', 'coast'];
    expect(goal(st)).toBe('finale');
    st.world.region = 'ash';
    expect(goal(st)).toBe('finaleHome');
    st.world.region = 'home';
    core.winFinale(1000, 'watch');
    expect(goal(st)).not.toBe('finale');
    st.finale = undefined;
    st.souls = [1];
    expect(goal(st)).not.toBe('finale');
  });
});

describe('winning', () => {
  it('is refused while sealed, inside a gate, or with an unknown ending, and changes nothing', () => {
    const sealed = GameCore.newGame(1);
    expect(sealed.winFinale(1000, 'watch').ok).toBe(false);
    expect(sealed.state.finale).toBeUndefined();
    const core = ready();
    const before = JSON.stringify(core.state);
    expect(core.winFinale(1000, 'flee' as never).ok).toBe(false);
    expect(JSON.stringify(core.state)).toBe(before);
    (core.state as any).world.activeGate = { gateId: 'g', loot: { gear: [], tomes: [], materials: {} }, bossKilled: false, pityAtEntry: 0 };
    expect(core.winFinale(1000, 'watch').ok).toBe(false);
    expect(core.state.finale).toBeUndefined();
  });

  it("the first time pays the Climber's Oath, 500 Essence, 5 mythril and a tier III tome", () => {
    const core = ready();
    const essence = core.state.loot.essence;
    const r = core.winFinale(123456.7, 'watch');
    expect(r).toMatchObject({ ok: true, value: { first: true, essence: 500 } });
    expect(core.state.loot.essence - essence).toBe(FINALE_REWARD.first.essence);
    expect(core.state.inventory.materials.mythril).toBe(5);
    expect(core.state.inventory.tomes.map((t) => t.tier)).toEqual([3]);
    expect(core.state.inventory.gear).toHaveLength(1);
    expect(core.state.inventory.gear[0]).toMatchObject({ baseId: OATH_BASE, name: "Climber's Oath", slot: 'charm', rarity: 'legendary', locked: true });
    expect(core.state.finale).toEqual({ wins: 1, bestMs: 123457, endings: ['watch'], paidDay: core.state.world.day });
    expect(finaleWon(core.state)).toBe(true);
    for (const a of OATH_AFFIXES) expect(DATA.affixes.find((d) => d.id === a.affixId)?.slots).toContain('charm');
  });

  it('later pays 60 Essence and 1 mythril once a game day, and keeps the best time and both endings', () => {
    const core = ready();
    const st = core.state as any;
    core.winFinale(90000, 'watch');
    const essence = st.loot.essence;
    expect(core.winFinale(80000, 'break')).toMatchObject({ ok: true, value: { first: false, essence: 0 }, notices: [] });
    expect(st.loot.essence).toBe(essence);
    st.world.day += 1;
    expect(core.winFinale(99000, 'break')).toMatchObject({ ok: true, value: { first: false, essence: 60 } });
    expect(core.winFinale(99000, 'break')).toMatchObject({ value: { essence: 0 } });
    expect(st.loot.essence).toBe(essence + 60);
    expect(st.inventory.materials.mythril).toBe(6);
    expect(st.inventory.gear).toHaveLength(1);
    expect(st.finale).toMatchObject({ wins: 4, bestMs: 80000, endings: ['watch', 'break'] });
  });
});

describe('saves', () => {
  it('keep a record, load without one, and refuse a malformed one', () => {
    const core = ready();
    const plain = importSave(exportSave(core.snapshot()));
    expect(plain.ok && plain.value.finale).toBeUndefined();
    core.winFinale(1000, 'break');
    const back = importSave(exportSave(core.snapshot()));
    expect(back.ok && back.value.finale).toEqual(core.state.finale);
    expect(SAVE_VERSION).toBe(15);
    const good = { wins: 1, bestMs: null, endings: ['watch'] };
    for (const bad of [null, 5, [], {}, { ...good, wins: -1 }, { ...good, wins: 1.5 }, { ...good, bestMs: 'x' }, { ...good, bestMs: -1 },
      { ...good, endings: 'watch' }, { ...good, endings: ['flee'] }, { ...good, endings: ['watch', 'watch'] }, { ...good, paidDay: 'today' }]) {
      const snap = core.snapshot() as any;
      snap.finale = bad;
      expect(importSave(exportSave(snap)).ok, JSON.stringify(bad)).toBe(false);
    }
    const snap = core.snapshot() as any;
    snap.finale = good;
    expect(importSave(exportSave(snap)).ok).toBe(true);
  });
});

describe('the Climber and the Oath stay out of everything else', () => {
  it('the boss is not a gate monster, a record, a trophy or a set', () => {
    expect(MONSTERS.some((m) => m.id === FINALE_BOSS.id)).toBe(false);
    expect(BOSS_IDS).not.toContain(FINALE_BOSS.id);
    expect(DATA.trophies.some((t) => t.id.includes(FINALE_BOSS.id))).toBe(false);
    expect(DATA.gearBases.some((b) => b.set === FINALE_BOSS.id)).toBe(false);
  });

  it('the Oath never comes from drops, the shop, chests, the Lucky Draw or the anvil', () => {
    const base = DATA.gearBases.find((b) => b.id === OATH_BASE)!;
    expect(isStock(base)).toBe(false); // what the shop, chests and the draw choose from
    expect(DATA.recipes.some((r) => JSON.stringify(r).includes(OATH_BASE))).toBe(false);
    const rng = new Rng(9);
    for (let i = 0; i < 3000; i++) expect(rollGear(`g${i}`, DATA.gearBases, 3, 80, DATA.affixes, rng).baseId).not.toBe(OATH_BASE);
    const core = ready(3);
    const st = core.state as any;
    st.loot.essence = 1e7;
    expect(core.buyEquipment(OATH_BASE).ok).toBe(false);
    for (let i = 0; i < 400; i++) core.pray();
    expect(st.inventory.gear.length).toBeGreaterThan(100);
    expect(st.inventory.gear.some((g: { baseId: string }) => g.baseId === OATH_BASE)).toBe(false);
  });
});

describe('achievements', () => {
  it('Ten Winters for the story, and a hidden Both Roads for both endings', () => {
    const core = ready();
    const got = () => { const s = core.snapshot(); s.achievements = {}; return unlockAchievements(s, new Set(), 1); };
    expect(got()).not.toContain('ten_winters');
    core.winFinale(1000, 'watch');
    expect(got()).toContain('ten_winters');
    expect(got()).not.toContain('both_roads');
    core.winFinale(1000, 'break');
    expect(got()).toEqual(expect.arrayContaining(['ten_winters', 'both_roads']));
    expect(ACHIEVEMENTS).toHaveLength(62);
    expect(ACHIEVEMENTS.find((a) => a.id === 'both_roads')?.hidden).toBe(true);
  });
});
