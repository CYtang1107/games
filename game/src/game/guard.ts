/** Shield block numbers. */
export const GUARD_SPEED = 0.4;   // movement while guarding, as a fraction
export const PARRY_MS = 200;      // a strike this soon after raising the guard is parried
export const STAGGER_MS = 1000;   // how long a parried monster reels

/**
 * What a monster's strike does to the player. `guardSince` is the game time the guard went up,
 * or null while it is down. Blocked: a quarter of the damage (rounded up). Parried: none.
 */
export function blockOutcome(raw: number, guardSince: number | null, now: number): { taken: number; blocked: boolean; parry: boolean } {
  if (guardSince === null) return { taken: raw, blocked: false, parry: false };
  if (now - guardSince <= PARRY_MS) return { taken: 0, blocked: true, parry: true };
  return { taken: Math.ceil(raw / 4), blocked: true, parry: false };
}
