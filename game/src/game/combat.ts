import { CRIT_MULT, MONSTER_AGGRO, MONSTER_REACH, REACT_MS, RECOVER_MS, STRIKE_MS, TELEGRAPH_MS } from './tuning';

export function damage(attack: number, defense: number, crit: boolean): number {
  return Math.max(1, Math.round(attack * (crit ? CRIT_MULT : 1) - defense * 0.5));
}

export type BrainState = 'idle' | 'alert' | 'chase' | 'telegraph' | 'strike' | 'recover';

export interface Brain {
  state: BrainState;
  timer: number;
  /** Has this monster ever noticed the player? Kills of unaware monsters are first strikes. */
  noticed: boolean;
}

export const newBrain = (): Brain => ({ state: 'idle', timer: 0, noticed: false });

/** Advance a monster's state machine. `strikes` is true on the frame its attack lands. */
export function stepBrain(b: Brain, distToPlayer: number, dtMs: number, reach = MONSTER_REACH): { strikes: boolean } {
  b.timer -= dtMs;
  switch (b.state) {
    case 'idle':
      if (distToPlayer <= MONSTER_AGGRO) {
        b.state = 'alert';
        b.timer = REACT_MS;
      }
      return { strikes: false };
    case 'alert':
      if (distToPlayer > MONSTER_AGGRO * 1.5) b.state = 'idle';
      else if (b.timer <= 0) {
        b.state = 'chase';
        b.noticed = true;
      }
      return { strikes: false };
    case 'chase':
      if (distToPlayer > MONSTER_AGGRO * 1.5) b.state = 'idle';
      else if (distToPlayer <= reach) {
        b.state = 'telegraph';
        b.timer = TELEGRAPH_MS;
      }
      return { strikes: false };
    case 'telegraph':
      if (b.timer <= 0) {
        b.state = 'strike';
        b.timer = STRIKE_MS;
        return { strikes: true };
      }
      return { strikes: false };
    case 'strike':
      if (b.timer <= 0) {
        b.state = 'recover';
        b.timer = RECOVER_MS;
      }
      return { strikes: false };
    case 'recover':
      if (b.timer <= 0) b.state = 'chase';
      return { strikes: false };
  }
}

/** The monster was hit. Returns true if it had not noticed the player yet. */
export function alert(b: Brain): boolean {
  const unaware = !b.noticed;
  b.noticed = true;
  if (b.state === 'idle' || b.state === 'alert') b.state = 'chase';
  return unaware;
}

/** A parry: the monster reels for `ms`, neither moving nor striking, then chases again. */
export function stagger(b: Brain, ms: number): void {
  b.state = 'recover';
  b.timer = ms;
}
