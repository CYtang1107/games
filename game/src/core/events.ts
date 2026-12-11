/** Events the game layer (Phaser) sends to GameCore.handle(). */
export type ActionEvent =
  | { type: 'Kill'; monsterId: string; firstStrike: boolean; lowHp: boolean; sinceLastKillMs: number }
  | { type: 'Dodge'; perfect: boolean }
  | { type: 'CriticalHit' }
  | { type: 'DamageTaken'; amount: number }
  | { type: 'FishCaught'; waitMs: number }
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
