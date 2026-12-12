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

/** The in-game clock, "HH:MM" in 10-minute steps. Each day runs from 06:00 to 06:00. */
export function clockText(fraction: number): string {
  const minutes = (6 * 60 + Math.floor((clamp01(fraction) * 24 * 60) / 10) * 10) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Night for the clock's colour: darker than half the deepest night. */
export function isNight(fraction: number): boolean {
  return nightDarkness(fraction) > MAX_NIGHT / 2;
}
