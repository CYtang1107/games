import { DAY_MS } from './tuning';

/** Darkness of the deepest night at home (0 = none, 1 = black). */
export const MAX_NIGHT = 0.55;
/** Darkness inside every gate. */
export const DUNGEON_DARKNESS = 0.82;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** How far through the day we are (0 = morning, 1 = the next day starts), from the time left. */
export function dayFraction(nextDayInMs: number): number {
  return 1 - clamp01(nextDayInMs / DAY_MS);
}

/** Home darkness: day until 60%, dusk to 75%, night to 95%, then dawn as the new day nears. */
export function nightDarkness(fraction: number): number {
  const f = clamp01(fraction);
  if (f <= 0.6) return 0;
  if (f < 0.75) return (MAX_NIGHT * (f - 0.6)) / 0.15;
  if (f < 0.95) return MAX_NIGHT;
  return (MAX_NIGHT * (1 - f)) / 0.05;
}
