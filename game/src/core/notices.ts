import type { ActivityId, Companion, Gate, Gear, Rank, Skill, Tome } from './types';

/** Messages GameCore returns for the UI (System window, log, pop-ups). */
export type Notice =
  | { type: 'xp'; activity: ActivityId; amount: number }
  | { type: 'levelUp'; level: number }
  | { type: 'masteryUp'; activity: ActivityId; level: number }
  | { type: 'trialAvailable'; rank: Rank }
  | { type: 'rankUp'; rank: Rank }
  | { type: 'skillUnlocked'; skill: Skill }
  | { type: 'skillEmpowered'; skill: Skill }
  | { type: 'skillLevelUp'; skill: Skill }
  | { type: 'skillNamed'; skill: Skill }
  | { type: 'hint'; uniqueId: string; text: string }
  | { type: 'gearGained'; gear: Gear; pending: boolean }
  | { type: 'tomeGained'; tome: Tome; pending: boolean }
  | { type: 'materialGained'; materialId: string; qty: number; pending: boolean }
  | { type: 'gateOpened'; gate: Gate }
  | { type: 'gateLootLost' }
  /** `name` is the monster's name. */
  | { type: 'shadeBound'; companion: Companion; name: string }
  | { type: 'shadeLost'; name: string }
  | { type: 'shadeLevelUp'; companion: Companion; name: string }
  /** A first-steps quest step was finished (see core/tutorial.ts); `reward` Essence was paid. */
  | { type: 'questDone'; quest: string; reward: number }
  | { type: 'codexMilestone'; pct: number; essence: number }
  | { type: 'warning'; message: string };

export type Result<T = undefined> =
  | { ok: true; value: T; notices: Notice[] }
  | { ok: false; reason: string };

export function ok<T>(value: T, notices: Notice[] = []): Result<T> {
  return { ok: true, value, notices };
}

export function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}
