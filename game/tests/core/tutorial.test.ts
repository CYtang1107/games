import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { achievementById } from '../../src/core/achievements';
import { importSave, migrate, MIGRATIONS, validateState } from '../../src/core/save';
import { newGameState, SAVE_VERSION } from '../../src/core/state';
import {
  activeQuest, advanceTutorial, endTutorial, newProgress, QUEST_COUNT, QUESTS, tutorialFinished, type QuestSignal,
} from '../../src/core/tutorial';
import type { GameState } from '../../src/core/types';
import { DATA } from '../../src/data';

const signals: QuestSignal[] = [
  { type: 'walked', tiles: 6 },
  { type: 'dummyHit' }, { type: 'dummyHit' }, { type: 'dummyHit' },
  { type: 'roll' },
  { type: 'block', parry: false },
  { type: 'block', parry: true },
];

/** Play the chain from a fresh state up to (not including) the step `upTo`. */
function playTo(s: GameState, upTo: string): ReturnType<typeof newProgress> {
  const p = newProgress();
  for (const sig of signals) {
    if (activeQuest(s) === upTo) break;
    advanceTutorial(s, p, sig);
  }
  return p;
}

describe('first-steps quests', () => {
  it('a fresh save starts at step 0 with the intro unseen', () => {
    const s = newGameState(1);
    expect(s.tutorial).toEqual({ step: 0, done: false });
    expect(s.world.introSeen).toBe(false);
    expect(activeQuest(s)).toBe('move');
    expect(QUEST_COUNT).toBe(9);
    expect(QUESTS.map((q) => q.reward)).toEqual([10, 10, 10, 15, 25, 0, 10, 15, 30]);
  });

  it('steps advance only in order, from the right events', () => {
    const s = newGameState(2);
    const p = newProgress();
    // Out of order: a roll, a parry and a kill do nothing while the Move step is active.
    for (const sig of [{ type: 'roll' }, { type: 'block', parry: true }, { type: 'kill' }, { type: 'dummyHit' }] as QuestSignal[]) {
      expect(advanceTutorial(s, p, sig).notices).toEqual([]);
    }
    expect(activeQuest(s)).toBe('move');
    advanceTutorial(s, p, { type: 'walked', tiles: 4 });
    expect(activeQuest(s)).toBe('move');
    advanceTutorial(s, p, { type: 'walked', tiles: 2 });
    expect(activeQuest(s)).toBe('strike');
    advanceTutorial(s, p, { type: 'dummyHit' });
    advanceTutorial(s, p, { type: 'dummyHit' });
    expect(activeQuest(s)).toBe('strike');
    advanceTutorial(s, p, { type: 'dummyHit' });
    expect(activeQuest(s)).toBe('roll');
    advanceTutorial(s, p, { type: 'roll' });
    expect(activeQuest(s)).toBe('guard');
    // A parry is also a block: it finishes the guard step only, not the parry step too.
    advanceTutorial(s, p, { type: 'block', parry: true });
    expect(activeQuest(s)).toBe('parry');
    advanceTutorial(s, p, { type: 'block', parry: false });
    expect(activeQuest(s)).toBe('parry');
    advanceTutorial(s, p, { type: 'block', parry: true });
    expect(activeQuest(s)).toBe('draw');
    // The draw, the equip and the gate are read from the state.
    advanceTutorial(s, p, null);
    expect(activeQuest(s)).toBe('draw');
    s.loot.prayed = true;
    s.inventory.gear.push({ id: 'g1', baseId: 'copper_sword', slot: 'weapon', rarity: 'common', affixes: [], name: 'Copper Sword' } as never);
    advanceTutorial(s, p, null);
    expect(activeQuest(s)).toBe('equip');
    s.equipped.weapon = 'g1';
    advanceTutorial(s, p, null);
    expect(activeQuest(s)).toBe('kill');
    advanceTutorial(s, p, { type: 'kill' });
    expect(activeQuest(s)).toBe('gate');
    s.world.activeGate = { gateId: 'gate1', loot: { gear: [], tomes: [], materials: {} }, bossKilled: false, pityAtEntry: 0 } as never;
    const last = advanceTutorial(s, p, null);
    expect(last.finished).toBe(true);
    expect(activeQuest(s)).toBeNull();
    expect(s.tutorial).toEqual({ step: 9, done: true });
    expect(tutorialFinished(s)).toBe(true);
  });

  it('without a weapon to wear, any equipped gear finishes the equip step', () => {
    const s = newGameState(3);
    s.tutorial = { step: 6, done: false };
    s.inventory.gear.push({ id: 'g1', baseId: 'copper_armor', slot: 'armor', rarity: 'common', affixes: [], name: 'Copper Armor' } as never);
    advanceTutorial(s, newProgress(), null);
    expect(activeQuest(s)).toBe('equip');
    s.equipped.armor = 'g1';
    advanceTutorial(s, newProgress(), null);
    expect(activeQuest(s)).toBe('kill');
  });

  it('rewards are paid once, with one notice per finished step', () => {
    const s = newGameState(4);
    const p = playTo(s, 'draw');
    expect(s.loot.essence).toBe(10 + 10 + 10 + 15 + 25);
    // More signals after the steps are done pay nothing again.
    for (const sig of signals) advanceTutorial(s, p, sig);
    expect(s.loot.essence).toBe(70);
    const notices = advanceTutorial(s, p, null).notices;
    expect(notices).toEqual([]);
  });

  it('the finished step reports a questDone notice with its reward', () => {
    const s = newGameState(5);
    const r = advanceTutorial(s, newProgress(), { type: 'walked', tiles: 6 });
    expect(r.notices).toEqual([{ type: 'questDone', quest: 'move', reward: 10 }]);
  });

  it('turning the tutorial off ends it at once with no rewards', () => {
    const s = newGameState(6);
    const p = newProgress();
    advanceTutorial(s, p, { type: 'walked', tiles: 6 });
    expect(endTutorial(s)).toBe(true);
    expect(s.tutorial).toEqual({ step: 1, done: true });
    expect(activeQuest(s)).toBeNull();
    expect(tutorialFinished(s)).toBe(false);
    const before = s.loot.essence;
    for (const sig of signals) advanceTutorial(s, p, sig);
    expect(s.loot.essence).toBe(before);
    expect(endTutorial(s)).toBe(false);
  });

  it('dummy hits give no XP, tags or play counts', () => {
    const core = GameCore.newGame(7);
    core.quest({ type: 'walked', tiles: 6 });
    const before = structuredClone(core.state);
    core.quest({ type: 'dummyHit' });
    core.quest({ type: 'dummyHit' });
    expect(core.state.player.xp).toBe(before.player.xp);
    expect(core.state.behaviour).toEqual(before.behaviour);
    expect(core.state.tally ?? {}).toEqual(before.tally ?? {});
  });

  it('a kill event in the game advances the kill step; finishing unlocks First Light', () => {
    const core = GameCore.newGame(8);
    const s = core.state as GameState;
    s.tutorial = { step: 7, done: false };
    core.handle({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: Infinity });
    expect(activeQuest(s)).toBe('gate');
    core.firstGates(['gate_spawn1', 'gate_spawn2', 'gate_spawn3']);
    core.handle({ type: 'GateEntered', gateId: s.world.gates[0]!.id });
    expect(tutorialFinished(s)).toBe(true);
    expect(achievementById('first_light')).toBeDefined();
    expect(core.takeAchievements()).toContain('first_light');
  });

  it('turning it off does not unlock First Light', () => {
    const core = GameCore.newGame(9);
    expect(core.endTutorial()).toBe(true);
    expect(core.takeAchievements()).not.toContain('first_light');
  });
});

describe('save version 12', () => {
  it('migrates a version 11 save as done and seen', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(12);
    const v11 = JSON.parse(JSON.stringify(newGameState(10)));
    v11.version = 11;
    delete v11.tutorial;
    delete v11.world.introSeen;
    expect(MIGRATIONS[11]).toBeDefined();
    const s = migrate(v11);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.tutorial).toEqual({ step: 9, done: true });
    expect(s.world.introSeen).toBe(true);
    expect(activeQuest(s)).toBeNull();
    expect(importSave(JSON.stringify(v11)).ok).toBe(true);
  });

  it('a migrated save does not get First Light for free', () => {
    const v11 = JSON.parse(JSON.stringify(newGameState(11)));
    v11.version = 11;
    const r = importSave(JSON.stringify(v11));
    expect(r.ok).toBe(true);
    if (r.ok) expect(new GameCore(r.value).takeAchievements()).not.toContain('first_light');
  });

  it('validates the tutorial step and flags', () => {
    const bad = (f: (s: GameState) => void) => {
      const s = newGameState(12);
      f(s);
      return validateState(s, DATA).errors;
    };
    expect(bad(() => {})).toEqual([]);
    expect(bad((s) => { delete s.tutorial; delete s.world.introSeen; })).toEqual([]);
    expect(bad((s) => { s.tutorial = { step: 10, done: true }; }).join()).toMatch(/tutorial/i);
    expect(bad((s) => { s.tutorial = { step: -1, done: false }; }).join()).toMatch(/tutorial/i);
    expect(bad((s) => { s.tutorial = { step: 1.5, done: false }; }).join()).toMatch(/tutorial/i);
    expect(bad((s) => { s.tutorial = { step: 2, done: 'no' as never }; }).join()).toMatch(/tutorial/i);
    expect(bad((s) => { s.world.introSeen = 1 as never; }).join()).toMatch(/intro/i);
  });
});
