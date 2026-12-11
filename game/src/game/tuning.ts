/** Game-layer numbers (feel and timing). Rules numbers live in src/data/balance.ts. */
export const TILE = 16;
export const VIEW_W = 480;
export const VIEW_H = 270;

export const PLAYER_SPEED = 90;        // px per second at moveSpeed 1
export const ATTACK_COOLDOWN_MS = 450; // divided by attackSpeed
export const ATTACK_REACH = 14;        // px from the player's centre to the swing's centre
export const ATTACK_RADIUS = 14;       // px radius of the swing
export const DODGE_MS = 240;
export const DODGE_SPEED = 240;
export const PERFECT_DODGE_MS = 160;   // a strike this soon after the roll starts is a perfect dodge
export const HIT_INVULN_MS = 600;
export const DEATH_FADE_MS = 700;
export const RESPAWN_FADE_MS = 500;
export const RESPAWN_INVULN_MS = 2000;
export const LOW_HP = 0.3;             // fraction of max HP that counts as "low HP"
export const CRIT_MULT = 1.5;

export const MONSTER_AGGRO = 90;       // px
export const MONSTER_REACH = 20;       // px
export const MONSTER_SPEED = 45;       // px per second
export const REACT_MS = 600;           // a monster that spots you pauses this long before it chases
export const TELEGRAPH_MS = 450;
export const STRIKE_MS = 120;
export const RECOVER_MS = 700;
export const MONSTER_RESPAWN_MS = 30_000;

export const BITE_MIN_MS = 1500;
export const BITE_MAX_MS = 11000;
export const BITE_WINDOW_MS = 700;
export const MINE_HOLD_MS = 1200;
export const ORE_RESPAWN_MS = 45_000;

export const AUTOSAVE_MS = 60_000;
export const DAY_MS = 20 * 60_000;    // one in-game day: 20 minutes of play outside gates
