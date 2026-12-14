import type { WeaponKind } from '../data/gear';

/** Events the game layer (Phaser) sends to GameCore.handle(). */
export type ActionEvent =
  | {
      type: 'Kill'; monsterId: string; firstStrike: boolean; lowHp: boolean;
      /** Real (unpaused) milliseconds since the previous kill; send Number.POSITIVE_INFINITY for the first kill of a session. */
      sinceLastKillMs: number;
      /** Boss kills: ms from the first damage dealt to the boss to the kill (the boss record). */
      fightMs?: number;
      /** Boss kills: the player took no damage since the first blow on the boss. */
      hitless?: boolean;
      /** The monster was an elite (never a boss): more XP and gear, and it can be bound. */
      elite?: boolean;
      /** The id of the shade that landed the kill; it gets a share of the XP. */
      shadeId?: string;
    }
  | { type: 'Dodge'; perfect: boolean }
  | { type: 'Block'; parry: boolean }
  | { type: 'CriticalHit' }
  | { type: 'DamageTaken'; amount: number }
  | {
      type: 'FishCaught';
      /** Unpaused milliseconds spent waiting for the bite. */
      waitMs: number;
    }
  | { type: 'BiteMissed' }
  | { type: 'OreMined' }
  /** One weapon attack that hit at least one monster (not one per monster). */
  | { type: 'WeaponHit'; weapon: WeaponKind }
  | { type: 'SkillUsed'; skillId: string }
  /** A boss soul was cast. */
  | { type: 'SoulCast' }
  | { type: 'GateEntered'; gateId: string }
  | { type: 'GateLeft' }
  | { type: 'GateCleared' }
  | { type: 'GateFailed' };

/** Raised by GameCore itself from anvil and smithing commands. The game layer never sends these. */
export type InternalEvent =
  | { type: 'TomeApplied' }
  | { type: 'TomesCombined' }
  | { type: 'Crafted'; recipeId: string };

export type TrackedEvent = ActionEvent | InternalEvent;
