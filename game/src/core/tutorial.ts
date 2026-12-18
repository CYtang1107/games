import type { Notice } from './notices';
import type { GameState } from './types';

/**
 * The first-steps quests: a short chain of System quests for a new game (see
 * docs/superpowers/specs/2026-12-18-onboarding-design.md). Pure rules, no Phaser.
 * Saved as `tutorial: { step, done }`: step is the index of the active quest (9 when all are done);
 * done with a step below 9 means the player turned the tutorial off.
 */
export const QUESTS = [
  { id: 'move', reward: 10, need: 6 },
  { id: 'strike', reward: 10, need: 3 },
  { id: 'roll', reward: 10, need: 1 },
  { id: 'guard', reward: 15, need: 1 },
  { id: 'parry', reward: 25, need: 1 },
  { id: 'draw', reward: 0, need: 1 },
  { id: 'equip', reward: 10, need: 1 },
  { id: 'kill', reward: 15, need: 1 },
  { id: 'gate', reward: 30, need: 1 },
] as const;

export type QuestId = (typeof QUESTS)[number]['id'];
export const QUEST_COUNT = QUESTS.length;

/** Things the player did that a quest step may be waiting for. The draw, the equip and the gate are read from the state. */
export type QuestSignal =
  | { type: 'walked'; tiles: number }
  | { type: 'dummyHit' }
  | { type: 'roll' }
  | { type: 'block'; parry: boolean }
  | { type: 'kill' };

/** Progress toward the active step (tiles walked, dummy hits). Kept in memory only, never saved. */
export interface QuestProgress { step: number; count: number }
export const newProgress = (): QuestProgress => ({ step: -1, count: 0 });

/** The active quest, or null when the chain is finished, turned off or absent. */
export function activeQuest(s: Readonly<GameState>): QuestId | null {
  const t = s.tutorial;
  if (!t || t.done || t.step >= QUEST_COUNT) return null;
  return QUESTS[t.step]!.id;
}

/** Every step was finished (not turned off). */
export const tutorialFinished = (s: Readonly<GameState>): boolean => !!s.tutorial?.done && s.tutorial.step >= QUEST_COUNT;

/** The tutorial was turned off before the chain was finished. */
export const tutorialOff = (s: Readonly<GameState>): boolean => !!s.tutorial?.done && s.tutorial.step < QUEST_COUNT;

/** How far the active step has come, for the quest card (e.g. 3 of 6 tiles). */
export function questCount(s: Readonly<GameState>, p: Readonly<QuestProgress>): { count: number; need: number } | null {
  const t = s.tutorial;
  const id = activeQuest(s);
  if (!t || !id) return null;
  const need = QUESTS[t.step]!.need;
  return { count: p.step === t.step ? Math.min(p.count, need) : 0, need };
}

/** Is there a weapon to wear? Without one, any equipped piece finishes the equip step. */
export const hasWeapon = (s: Readonly<GameState>): boolean => s.inventory.gear.some((g) => g.slot === 'weapon');

function stateDone(s: Readonly<GameState>, id: QuestId): boolean {
  switch (id) {
    case 'draw': return !!s.loot.prayed;
    case 'equip': return !!s.equipped.weapon || (!hasWeapon(s) && !!(s.equipped.armor || s.equipped.helm || s.equipped.charm));
    case 'gate': return s.world.activeGate !== null && s.world.activeGate !== undefined;
    default: return false;
  }
}

/** How much `sig` counts toward step `id` (0: not at all). */
function gain(id: QuestId, sig: QuestSignal): number {
  switch (id) {
    case 'move': return sig.type === 'walked' ? Math.max(0, sig.tiles) : 0;
    case 'strike': return sig.type === 'dummyHit' ? 1 : 0;
    case 'roll': return sig.type === 'roll' ? 1 : 0;
    case 'guard': return sig.type === 'block' ? 1 : 0;
    case 'parry': return sig.type === 'block' && sig.parry ? 1 : 0;
    case 'kill': return sig.type === 'kill' ? 1 : 0;
    default: return 0;
  }
}

/**
 * Feed one signal (or null, to re-check the steps read from the state). Steps advance only in order;
 * a signal counts toward one step at most. Each finished step pays its Essence once.
 * `finished` is true when this call finished the last step.
 */
export function advanceTutorial(s: GameState, p: QuestProgress, sig: QuestSignal | null): { notices: Notice[]; finished: boolean } {
  const notices: Notice[] = [];
  let finished = false;
  let used = false;
  for (;;) {
    const id = activeQuest(s);
    if (!id) break;
    const t = s.tutorial!;
    if (p.step !== t.step) {
      p.step = t.step;
      p.count = 0;
    }
    const q = QUESTS[t.step]!;
    let done = stateDone(s, id);
    if (!done && sig && !used) {
      const n = gain(id, sig);
      if (n > 0) {
        used = true;
        p.count += n;
        done = p.count >= q.need;
      }
    }
    if (!done) break;
    t.step += 1;
    s.loot.essence += q.reward;
    notices.push({ type: 'questDone', quest: id, reward: q.reward });
    if (t.step >= QUEST_COUNT) {
      t.done = true;
      finished = true;
    }
  }
  return { notices, finished };
}

/** Turn the tutorial off: the chain ends at once, with no rewards. False when it was not running. */
export function endTutorial(s: GameState): boolean {
  if (!activeQuest(s)) return false;
  s.tutorial!.done = true;
  return true;
}

/** A save's tutorial field is well formed (or absent). */
export function validTutorial(t: unknown): boolean {
  if (t === undefined) return true;
  if (!t || typeof t !== 'object') return false;
  const { step, done } = t as { step: unknown; done: unknown };
  return Number.isInteger(step) && (step as number) >= 0 && (step as number) <= QUEST_COUNT && typeof done === 'boolean';
}
