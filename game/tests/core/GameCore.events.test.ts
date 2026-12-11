import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { newGameState } from '../../src/core/state';
import type { ActionEvent } from '../../src/core/events';
import type { Notice } from '../../src/core/notices';

const kill = (over: Partial<Extract<ActionEvent, { type: 'Kill' }>> = {}): ActionEvent => ({
  type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 10000, ...over,
});
const types = (ns: Notice[]) => ns.map((n) => n.type);

describe('GameCore events', () => {
  it('gives combat XP for a kill', () => {
    const core = GameCore.newGame(1);
    const notices = core.handle(kill());
    expect(notices[0]).toEqual({ type: 'xp', activity: 'combat', amount: 10 });
    expect(core.state.player.masteries.combat.xp).toBe(10);
  });

  it('refuses unknown monsters and skills with a warning and no side effects', () => {
    const core = GameCore.newGame(1);
    expect(core.handle(kill({ monsterId: 'dragon' }))).toEqual([{ type: 'warning', message: 'Unknown monster dragon.' }]);
    expect(core.handle({ type: 'SkillUsed', skillId: 's99' })).toEqual([{ type: 'warning', message: 'Unknown skill s99.' }]);
    expect(core.state.player.xp).toBe(0);
  });

  it('catches a fish the player can catch and stores it as a material', () => {
    const core = GameCore.newGame(3);
    core.handle({ type: 'FishCaught', waitMs: 100 });
    const mats = Object.keys(core.state.inventory.materials);
    expect(mats).toHaveLength(1);
    expect(['minnow', 'carp']).toContain(mats[0]);
  });

  it('unlocks a stealth skill after enough first-strike kills and puts it on a hotkey', () => {
    const core = GameCore.newGame(4);
    const all: Notice[] = [];
    for (let i = 0; i < 34; i++) all.push(...core.handle(kill({ firstStrike: true })));
    const unlocked = all.find((n) => n.type === 'skillUnlocked');
    expect(unlocked).toBeDefined();
    if (unlocked?.type !== 'skillUnlocked') throw new Error('unreachable');
    expect(unlocked.skill.source).toBe('generated');
    expect(['Strike', 'Trap']).toContain(unlocked.skill.action);
    expect(core.state.hotkeys[0]).toBe(unlocked.skill.id);
  });

  it('levels a skill with use', () => {
    const core = GameCore.newGame(4);
    for (let i = 0; i < 34; i++) core.handle(kill({ firstStrike: true }));
    const id = core.state.skills[0]!.id;
    const notices: Notice[] = [];
    for (let i = 0; i < 25; i++) notices.push(...core.handle({ type: 'SkillUsed', skillId: id }));
    expect(types(notices)).toContain('skillLevelUp');
    expect(core.state.skills[0]!.level).toBe(2);
  });

  it('opens 1–2 gates a day', () => {
    const core = GameCore.newGame(5);
    const opened = core.advanceDay(['p1', 'p2', 'p3']);
    expect(opened.length).toBeGreaterThanOrEqual(1);
    expect(core.state.world.gates).toHaveLength(opened.length);
    expect(core.state.world.day).toBe(2);
  });

  it('loses gate loot on death and keeps it on a clear', () => {
    const core = GameCore.newGame(6);
    core.advanceDay(['p1', 'p2', 'p3']);
    const gateId = core.state.world.gates[0]!.id;
    core.handle({ type: 'GateEntered', gateId });
    const mined = core.handle({ type: 'OreMined' });
    expect(mined).toContainEqual({ type: 'materialGained', materialId: 'copper', qty: 1, pending: true });
    expect(core.handle({ type: 'GateFailed' })).toContainEqual({ type: 'gateLootLost' });
    expect(core.state.inventory.materials.copper).toBeUndefined();

    core.advanceDay(['p1', 'p2', 'p3']);
    core.handle({ type: 'GateEntered', gateId: core.state.world.gates[0]!.id });
    core.handle({ type: 'OreMined' });
    core.handle({ type: 'GateCleared' });
    expect(core.state.inventory.materials.copper).toBe(1);
    expect(core.state.world.activeGate).toBeNull();
  });

  it('refuses gate events that do not fit the current state', () => {
    const core = GameCore.newGame(7);
    expect(core.handle({ type: 'GateCleared' })).toEqual([{ type: 'warning', message: 'Not inside a gate.' }]);
    expect(core.handle({ type: 'GateEntered', gateId: 'nope' })).toEqual([{ type: 'warning', message: 'Unknown gate nope.' }]);
  });

  it('keeps the active gate when a new day starts', () => {
    const core = GameCore.newGame(8);
    core.advanceDay(['p1', 'p2', 'p3']);
    const gateId = core.state.world.gates[0]!.id;
    core.handle({ type: 'GateEntered', gateId });
    core.advanceDay(['p1', 'p2', 'p3']);
    expect(core.state.world.gates.some((g) => g.id === gateId)).toBe(true);
  });

  it('opens a trial gate at level 10 and promotes to D when it is cleared', () => {
    const st = newGameState(9);
    st.player.level = 10;
    const core = new GameCore(st);
    core.advanceDay(['p1', 'p2', 'p3', 'p4']);
    const trial = core.state.world.gates.find((g) => g.trial);
    expect(trial?.rank).toBe('E');
    core.handle({ type: 'GateEntered', gateId: trial!.id });
    expect(core.handle({ type: 'GateCleared' })).toContainEqual({ type: 'rankUp', rank: 'D' });
    expect(core.state.player.rank).toBe('D');
  });

  it('builds the dungeon for a gate', () => {
    const core = GameCore.newGame(10);
    core.advanceDay(['p1']);
    const r = core.dungeonFor(core.state.world.gates[0]!.id);
    expect(r.ok).toBe(true);
    expect(core.dungeonFor('nope')).toEqual({ ok: false, reason: 'Unknown gate nope.' });
  });

  it('is deterministic: same seed and events give the same state', () => {
    const play = () => {
      const core = GameCore.newGame(42);
      core.advanceDay(['p1', 'p2']);
      for (let i = 0; i < 50; i++) {
        core.handle(kill({ firstStrike: i % 2 === 0 }));
        core.handle({ type: 'FishCaught', waitMs: 9000 });
        core.handle({ type: 'OreMined' });
      }
      return JSON.stringify(core.snapshot());
    };
    expect(play()).toBe(play());
  });
});
