/** Events the game layer (Phaser) sends to GameCore.handle(). */
export type ActionEvent =
  | {
      type: 'Kill'; monsterId: string; firstStrike: boolean; lowHp: boolean;
      /** Real (unpaused) milliseconds since the previous kill; send Number.POSITIVE_INFINITY for the first kill of a session. */
      sinceLastKillMs: number;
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
  | { type: 'SkillUsed'; skillId: string }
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
