import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { migrate, validateState } from '../../src/core/save';
import { SAVE_VERSION } from '../../src/core/state';
import { rollMods } from '../../src/core/tower';
import { weekSeed } from '../../src/core/weekly';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const NEXT_WEEK = Date.parse('2026-12-29T12:00:00Z');

// The game's clock is the (fake) system time, so a run can end in a later week than it began.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });
/** Move the clock to `ms` and return it. */
const at = (ms: number): number => { vi.setSystemTime(ms); return ms; };

describe('a Weekly Climb across the Monday reset', () => {
  it('a run that ends in the next week is not scored, and leaves the new week record alone', () => {
    const core = GameCore.newGame(21);
    core.enterWeekly(NOW);
    climbTo(core, 4);
    core.tickClimb(30_000);
    (core.state as { weekly?: unknown }).weekly = { week: '2026-W53', best: 1, bestMs: 99_000, paid: [] };
    at(NEXT_WEEK);
    core.handle({ type: 'GateLeft' });
    expect(core.takeClimbResult()).toEqual({ week: '2026-W52', floor: 3, ms: 30_000, improved: false, stale: true });
    expect(core.state.weekly).toEqual({ week: '2026-W53', best: 1, bestMs: 99_000, paid: [] });
  });

  it('a fall after the reset is not scored either', () => {
    const core = GameCore.newGame(22);
    core.enterWeekly(NOW);
    climbTo(core, 3);
    const before = core.state.weekly;
    at(NEXT_WEEK);
    core.handle({ type: 'GateFailed' });
    expect(core.takeClimbResult()).toMatchObject({ week: '2026-W52', improved: false, stale: true });
    expect(core.state.weekly).toEqual(before);
  });

  it('a floor cleared after the reset pays no milestone and keeps the new week record', () => {
    const core = GameCore.newGame(23);
    core.enterWeekly(NOW);
    core.towerRun()!.floor = 10;
    (core.state as { weekly?: unknown }).weekly = { week: '2026-W53', best: 0, bestMs: 0, paid: [] };
    at(NEXT_WEEK);
    const essence = core.state.loot.essence;
    expect(core.clearTowerFloor().ok).toBe(true);
    expect(core.takeMilestone()).toBe(0);
    expect(core.state.loot.essence).toBe(essence);
    expect(core.state.weekly).toEqual({ week: '2026-W53', best: 0, bestMs: 0, paid: [] });
  });

  it('a run that ends in its own week is scored as before', () => {
    const core = GameCore.newGame(24);
    core.enterWeekly();
    climbTo(core, 2);
    at(NOW + 3_600_000);
    core.handle({ type: 'GateLeft' });
    expect(core.takeClimbResult()).toEqual({ week: '2026-W52', floor: 1, ms: 0, improved: true });
  });
});

/** Clear floors until `floor` is the current one (not yet cleared). */
function climbTo(core: GameCore, floor: number): void {
  while ((core.towerRun()!.floor ?? 1) < floor) {
    expect(core.clearTowerFloor().ok).toBe(true);
    expect(core.descend().ok).toBe(true);
  }
}

describe('a Weekly Climb run', () => {
  it('uses the week seed, so two players get the same floors and modifiers', () => {
    const a = GameCore.newGame(1), b = GameCore.newGame(999);
    for (const core of [a, b]) expect(core.enterWeekly(NOW).ok).toBe(true);
    const gate = (core: GameCore) => core.state.world.gates.find((g) => g.id === core.state.world.activeGate!.gateId)!;
    expect(gate(a).seed).toBe(weekSeed('2026-W52'));
    expect(gate(a).weekly).toBe('2026-W52');
    expect(gate(a).tower).toBe(true);
    const floors = (core: GameCore) => {
      const out: unknown[] = [];
      for (let f = 1; f <= 3; f++) {
        climbTo(core, f);
        const d = core.dungeonFor(core.state.world.activeGate!.gateId);
        if (!d.ok) throw new Error(d.reason);
        out.push([d.value.seed, rollMods(d.value.seed, f), d.value.rooms.length]);
      }
      return out;
    };
    expect(floors(a)).toEqual(floors(b));
    expect(a.weeklyRun()?.week).toBe('2026-W52');
  });

  it('an Endless run is not a weekly one', () => {
    const core = GameCore.newGame(2);
    core.enterTower();
    expect(core.weeklyRun()).toBeNull();
    core.tickClimb(5000);
    expect(core.state.world.activeGate!.climbMs).toBeUndefined();
    core.handle({ type: 'GateLeft' });
    expect(core.takeClimbResult()).toBeNull();
  });

  it('ends on leaving with the highest floor cleared and the run time', () => {
    const core = GameCore.newGame(3);
    core.enterWeekly(NOW);
    climbTo(core, 3);
    core.tickClimb(40_000);
    core.tickClimb(-5);
    core.tickClimb(Number.NaN);
    expect(core.state.world.activeGate!.climbMs).toBe(40_000);
    core.handle({ type: 'GateLeft' });
    expect(core.takeClimbResult()).toEqual({ week: '2026-W52', floor: 2, ms: 40_000, improved: true });
    expect(core.takeClimbResult()).toBeNull();
    expect(core.state.weekly).toEqual({ week: '2026-W52', best: 2, bestMs: 40_000, paid: [] });
  });

  it('a fall still counts the floors cleared', () => {
    const core = GameCore.newGame(4);
    core.enterWeekly(NOW);
    climbTo(core, 4);
    core.clearTowerFloor();
    core.tickClimb(90_000);
    core.handle({ type: 'GateFailed' });
    expect(core.takeClimbResult()).toMatchObject({ floor: 4, ms: 90_000, improved: true });
    expect(core.state.weekly!.best).toBe(4);
  });

  it('keeps only the week best: a worse run changes nothing, the same floor faster does', () => {
    const core = GameCore.newGame(5);
    const run = (floor: number, ms: number) => {
      core.enterWeekly(NOW);
      climbTo(core, floor + 1);
      core.tickClimb(ms);
      core.handle({ type: 'GateLeft' });
      return core.takeClimbResult()!;
    };
    expect(run(3, 60_000).improved).toBe(true);
    expect(run(2, 10_000).improved).toBe(false);
    expect(run(3, 70_000).improved).toBe(false);
    expect(core.state.weekly!.bestMs).toBe(60_000);
    expect(run(3, 50_000).improved).toBe(true);
    expect(core.state.weekly).toMatchObject({ best: 3, bestMs: 50_000 });
  });

  it('resets the record when a run starts in a new week', () => {
    const core = GameCore.newGame(6);
    core.enterWeekly(NOW);
    climbTo(core, 2);
    core.handle({ type: 'GateLeft' });
    expect(core.state.weekly!.best).toBe(1);
    core.enterWeekly(at(NEXT_WEEK));
    expect(core.state.weekly).toEqual({ week: '2026-W53', best: 0, bestMs: 0, paid: [] });
    expect(core.state.world.gates.find((g) => g.weekly)!.seed).toBe(weekSeed('2026-W53'));
  });

  it('pays the floor 10, 20 and 30 milestones once a week, straight into Essence', () => {
    const core = GameCore.newGame(7);
    core.enterWeekly(NOW);
    core.towerRun()!.floor = 10;
    const before = core.state.loot.essence;
    core.clearTowerFloor();
    expect(core.state.loot.essence).toBe(before + 200);
    expect(core.takeMilestone()).toBe(200);
    expect(core.takeMilestone()).toBe(0);
    expect(core.state.weekly!.paid).toEqual([10]);
    // Falling loses the run's pool, not the milestone.
    core.handle({ type: 'GateFailed' });
    expect(core.state.loot.essence).toBe(before + 200);
    core.takeClimbResult();
    // Again the same week: no second payment.
    core.enterWeekly(NOW);
    core.towerRun()!.floor = 10;
    core.clearTowerFloor();
    expect(core.takeMilestone()).toBe(0);
    expect(core.state.loot.essence).toBe(before + 200);
    core.handle({ type: 'GateLeft' });
    // Next week pays again.
    core.enterWeekly(at(NEXT_WEEK));
    core.towerRun()!.floor = 20;
    const now = core.state.loot.essence;
    core.clearTowerFloor();
    expect(core.state.loot.essence).toBe(now + 600);
    expect(core.state.weekly!.paid).toEqual([10, 20]);
  });

  it('an Endless run pays no milestone', () => {
    const core = GameCore.newGame(8);
    core.enterTower();
    core.towerRun()!.floor = 10;
    const before = core.state.loot.essence;
    core.clearTowerFloor();
    expect(core.state.loot.essence).toBe(before);
    expect(core.takeMilestone()).toBe(0);
  });

  it('unlocks Weekly Climber at floor 10 of a Weekly Climb', () => {
    const core = GameCore.newGame(9);
    core.enterWeekly(NOW);
    core.towerRun()!.floor = 9;
    core.clearTowerFloor();
    expect(core.takeAchievements()).not.toContain('weekly_climber');
    core.descend();
    core.clearTowerFloor();
    expect(core.takeAchievements()).toContain('weekly_climber');
  });
});

describe('the save', () => {
  it('is version 13 or later, and version 12 needs nothing added', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(13);
    const old = { version: 12, towerBest: 3 };
    expect(migrate(old as any, undefined, 13)).toMatchObject({ version: 13, towerBest: 3 });
  });

  it('keeps a weekly run through save validation, tower floors past 5 included', () => {
    const core = GameCore.newGame(10);
    core.enterWeekly(NOW);
    climbTo(core, 7);
    core.tickClimb(1234);
    expect(validateState(core.state).errors).toEqual([]);
    const s = core.state as any;
    s.weekly = { week: '2026-W52', best: 3, bestMs: 10, paid: [10] };
    expect(validateState(core.state).errors).toEqual([]);
    s.weekly = { week: 'soon', best: 3, bestMs: 10, paid: [] };
    expect(validateState(core.state).errors).not.toEqual([]);
    s.weekly = undefined;
    s.world.activeGate.climbMs = -1;
    expect(validateState(core.state).errors).not.toEqual([]);
    s.world.activeGate.climbMs = 0;
    s.world.gates.find((g: any) => g.weekly).weekly = 'W52';
    expect(validateState(core.state).errors).not.toEqual([]);
  });

  it('still refuses an ordinary gate below B5', () => {
    const core = GameCore.newGame(11);
    const gate = { id: 'gate_x', rank: 'E' as const, seed: 5, spawnPointId: 'home', trial: false };
    core.state.world.gates.push(gate);
    core.handle({ type: 'GateEntered', gateId: gate.id });
    core.state.world.activeGate!.floor = 6;
    expect(validateState(core.state).errors).toContain('Invalid dungeon floor.');
  });
});
