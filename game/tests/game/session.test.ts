import { describe, expect, it, vi } from 'vitest';
import { SAVE_KEYS, memoryStore, writeSave } from '../../src/core/save';
import { GameCore } from '../../src/core/GameCore';
import { Cooldowns } from '../../src/game/skillCast';
import { DAY_CLOCK_KEY, GATE_RUN_KEY, Session } from '../../src/game/session';
import { AUTOSAVE_MS, DAY_MS } from '../../src/game/tuning';
import { ok } from '../../src/core/notices';

describe('Session.boot', () => {
  it('starts and saves a new game when there is no save', () => {
    const store = memoryStore();
    const boot = Session.boot(store, 42);
    expect(boot.kind).toBe('ready');
    expect(store.getItem(SAVE_KEYS.latest)).not.toBeNull();
  });

  it('loads the existing save', () => {
    const store = memoryStore();
    const core = GameCore.newGame(7);
    const state = core.snapshot();
    state.player.level = 4;
    writeSave(store, state);
    const boot = Session.boot(store, 1);
    if (boot.kind !== 'ready') throw new Error('expected ready');
    expect(boot.session.core.state.player.level).toBe(4);
  });

  it('asks the player when only an unreadable or newer save exists', () => {
    const store = memoryStore();
    const state = GameCore.newGame(3).snapshot();
    store.setItem(SAVE_KEYS.a, JSON.stringify({ ...state, version: 999 }));
    store.setItem(SAVE_KEYS.latest, 'a');
    const boot = Session.boot(store, 1);
    expect(boot.kind).toBe('choice');
    if (boot.kind === 'choice') expect(boot.notices.some((n) => n.type === 'warning')).toBe(true);
  });
});

describe('Session', () => {
  const make = () => new Session(GameCore.newGame(11), memoryStore());

  it('sends the time since the last kill, infinite for the first one', () => {
    const s = make();
    const spy = vi.spyOn(s.core, 'handle');
    s.kill('slime', false, false);
    s.update(1500);
    s.kill('slime', false, false);
    expect(spy.mock.calls[0][0]).toMatchObject({ type: 'Kill', sinceLastKillMs: Number.POSITIVE_INFINITY });
    expect(spy.mock.calls[1][0]).toMatchObject({ type: 'Kill', sinceLastKillMs: 1500 });
  });

  it('sends a boss fight time only when there is one', () => {
    const s = make();
    const spy = vi.spyOn(s.core, 'handle');
    s.kill('slime_king', false, false, 41000);
    s.kill('slime', false, false);
    expect(spy.mock.calls[0][0]).toMatchObject({ type: 'Kill', fightMs: 41000 });
    expect(spy.mock.calls[1][0]).not.toHaveProperty('fightMs');
  });

  it('queues notices from events and commands until drained', () => {
    const s = make();
    s.kill('slime', true, false);
    const failed = s.run(s.core.allocateStat('str'));
    expect(failed.ok).toBe(false);
    const drained = s.drain();
    expect(drained.some((n) => n.type === 'xp')).toBe(true);
    expect(drained.some((n) => n.type === 'warning')).toBe(true);
    expect(s.drain()).toEqual([]);
  });

  it('autosaves once the autosave interval has passed', () => {
    const store = memoryStore();
    const setItem = vi.spyOn(store, 'setItem');
    const s = new Session(GameCore.newGame(5), store);
    s.update(AUTOSAVE_MS - 1);
    expect(setItem).not.toHaveBeenCalled();
    s.update(1);
    expect(setItem).toHaveBeenCalled();
  });

  it('ignores bad frame times', () => {
    const s = make();
    s.update(Number.NaN);
    s.update(-5);
    expect(s.time).toBe(0);
  });

  it('reports a save that fails instead of throwing', () => {
    const store = memoryStore();
    store.setItem = () => { throw new Error('QuotaExceededError'); };
    const s = new Session(GameCore.newGame(5), store);
    expect(s.save()).toBe(false);
    expect(s.drain()).toEqual([{ type: 'warning', message: 'Could not save the game. Storage may be full.' }]);
  });

  it('adds plain warnings with note()', () => {
    const s = make();
    s.note('Hello');
    expect(s.drain()).toEqual([{ type: 'warning', message: 'Hello' }]);
  });
});

describe('Session days and gates', () => {
  const spawns = ['gate_spawn1', 'gate_spawn2', 'gate_spawn3'];

  it('does not open new gates on load when today\'s gates are used up', () => {
    const store = memoryStore();
    const s = new Session(GameCore.newGame(3), store);
    s.setGateSpawns(spawns);
    s.core.state.world.gates = [];
    const day = s.core.state.world.day;
    const again = new Session(new GameCore(s.core.snapshot()), store);
    again.setGateSpawns(spawns);
    expect(again.core.state.world.day).toBe(day);
    expect(again.core.state.world.gates).toEqual([]);
  });

  it('keeps the day clock across a reload', () => {
    const store = memoryStore();
    const s = new Session(GameCore.newGame(3), store);
    s.setGateSpawns(spawns);
    s.update(DAY_MS / 2);
    s.save();
    const again = new Session(new GameCore(s.core.snapshot()), store);
    again.setGateSpawns(spawns);
    expect(again.nextDayInMs).toBe(DAY_MS / 2);
  });

  it('opens the first gates once the map is known, and saves', () => {
    const store = memoryStore();
    const s = new Session(GameCore.newGame(3), store);
    s.setGateSpawns(spawns);
    expect(s.core.state.world.day).toBe(1);
    expect(s.core.state.world.gates.length).toBeGreaterThan(0);
    expect(s.drain().some((n) => n.type === 'gateOpened')).toBe(true);
    expect(store.getItem(SAVE_KEYS.latest)).not.toBeNull();
  });

  it('does not reroll gates that are already open', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const ids = s.core.state.world.gates.map((g) => g.id);
    s.setGateSpawns(spawns);
    expect(s.core.state.world.gates.map((g) => g.id)).toEqual(ids);
  });

  it('starts a new day after DAY_MS of play outside gates', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const day = s.core.state.world.day;
    s.update(DAY_MS - 1);
    expect(s.core.state.world.day).toBe(day);
    s.update(1);
    expect(s.core.state.world.day).toBe(day + 1);
    expect(s.nextDayInMs).toBe(DAY_MS);
  });

  it('does not count time spent inside a gate', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const day = s.core.state.world.day;
    s.send({ type: 'GateEntered', gateId: s.core.state.world.gates[0]!.id });
    s.update(DAY_MS * 2);
    expect(s.core.state.world.day).toBe(day);
  });

  it('starts a new day when a trial becomes available', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const day = s.core.state.world.day;
    s.run(ok(undefined, [{ type: 'trialAvailable', rank: 'D' }]));
    s.update(16);
    expect(s.core.state.world.day).toBe(day + 1);
  });

  it('exposes its save store', () => {
    const store = memoryStore();
    expect(new Session(GameCore.newGame(3), store).saveStore).toBe(store);
  });
});

describe('Session gate run', () => {
  const make = (store = memoryStore()) => new Session(GameCore.newGame(3), store);

  it('survives a new session on the same store', () => {
    const store = memoryStore();
    const s = make(store);
    const run = s.gateRun('g1');
    run.killed.push('r1m0');
    run.mined.push('3,4');
    run.hp = 12;
    s.save();
    const again = make(store).gateRun('g1');
    expect(again).toEqual({ gateId: 'g1', killed: ['r1m0'], mined: ['3,4'], hp: 12, visited: [] });
  });

  it('starts fresh for a different gate', () => {
    const store = memoryStore();
    const s = make(store);
    s.gateRun('g1').killed.push('r1m0');
    s.save();
    expect(make(store).gateRun('g2')).toEqual({ gateId: 'g2', killed: [], mined: [], hp: null, visited: [] });
  });

  it('returns the same in-memory run for the same gate', () => {
    const s = make();
    expect(s.gateRun('g1')).toBe(s.gateRun('g1'));
  });

  it('is cleared by endGateRun', () => {
    const store = memoryStore();
    const s = make(store);
    s.gateRun('g1').killed.push('r1m0');
    s.save();
    s.endGateRun();
    s.save();
    expect(make(store).gateRun('g1').killed).toEqual([]);
  });

  it('starts fresh when the stored run is bad JSON', () => {
    const store = memoryStore();
    store.setItem(GATE_RUN_KEY, '{nope');
    expect(make(store).gateRun('g1')).toEqual({ gateId: 'g1', killed: [], mined: [], hp: null, visited: [] });
    store.setItem(GATE_RUN_KEY, JSON.stringify({ gateId: 'g1', killed: 'x' }));
    expect(make(store).gateRun('g1')).toEqual({ gateId: 'g1', killed: [], mined: [], hp: null, visited: [] });
  });

  it('keeps the rooms already explored', () => {
    const store = memoryStore();
    const s = make(store);
    s.gateRun('g1').visited.push(0, 2);
    s.save();
    expect(make(store).gateRun('g1').visited).toEqual([0, 2]);
  });

  it('loads a run saved before rooms were tracked, with nothing explored', () => {
    const store = memoryStore();
    store.setItem(GATE_RUN_KEY, JSON.stringify({ gateId: 'g1', killed: ['r1m0'], mined: [], hp: 5 }));
    expect(make(store).gateRun('g1')).toEqual({ gateId: 'g1', killed: ['r1m0'], mined: [], hp: 5, visited: [] });
  });

  it('ignores explored rooms that are not whole numbers', () => {
    const store = memoryStore();
    store.setItem(GATE_RUN_KEY, JSON.stringify({ gateId: 'g1', killed: [], mined: [], hp: null, visited: ['x', 1.5] }));
    expect(make(store).gateRun('g1').visited).toEqual([]);
  });
});

describe('Session cooldowns and clock', () => {
  it('keeps one cooldowns object for the whole session', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    expect(s.cooldowns).toBeInstanceOf(Cooldowns);
    s.cooldowns.start('s1', 0, 5000);
    expect(s.cooldowns.ready('s1', 100)).toBe(false);
  });

  it('does not write the day clock before the gate spawns are known', () => {
    const store = memoryStore();
    const s = new Session(GameCore.newGame(3), store);
    s.update(1000);
    s.save();
    expect(store.getItem(DAY_CLOCK_KEY)).toBeNull();
    s.setGateSpawns(['a', 'b', 'c']);
    s.save();
    expect(store.getItem(DAY_CLOCK_KEY)).not.toBeNull();
  });
});

describe('Session achievements', () => {
  it('collects new unlocks as frames pass and hands them to the UI once', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.kill('slime', false, false);
    expect(s.takeUnlocks()).toEqual([]);
    s.update(300);
    expect(s.takeUnlocks()).toEqual(['first_blood']);
    s.update(300);
    expect(s.takeUnlocks()).toEqual([]);
  });

  it('a boss kill passes on whether the player was hit', () => {
    const core = GameCore.newGame(4);
    const handle = vi.spyOn(core, 'handle');
    new Session(core, memoryStore()).kill('slime_king', false, false, 5000, true);
    expect(handle).toHaveBeenCalledWith(expect.objectContaining({ fightMs: 5000, hitless: true }));
  });
});

describe('Session retroactive achievements', () => {
  it('an older save earns what it proves quietly, with one summary line', () => {
    const store = memoryStore();
    const state = GameCore.newGame(7).snapshot();
    state.achievements = {};
    state.tally = { kills: 150, fish: 2 };
    writeSave(store, state);
    const boot = Session.boot(store, 1);
    if (boot.kind !== 'ready') throw new Error('expected ready');
    const lines = boot.session.drain().filter((n) => n.type === 'warning').map((n) => (n as { message: string }).message);
    expect(lines).toEqual(['3 achievements recognised']);
    boot.session.update(300);
    expect(boot.session.takeUnlocks()).toEqual([]);
  });

  it('a new game says nothing', () => {
    const s = Session.fresh(memoryStore(), 5);
    expect(s.drain()).toEqual([]);
  });
});
