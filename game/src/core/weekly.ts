/**
 * The Weekly Climb: an Ascension Tower run whose floors and modifiers come from the week,
 * so everyone climbs the same tower that week. Pure rules; GameCore and the scenes apply them.
 */

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** The ISO week in UTC, e.g. `2026-W52`. Weeks start on Monday; week 1 holds the year's first Thursday. */
export function weekId(nowMs: number): string {
  const d = new Date(nowMs);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const thursday = day + (3 - ((d.getUTCDay() + 6) % 7)) * DAY;
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / WEEK) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export const WEEK_ID = /^\d{4}-W\d{2}$/;

/** 52 for `2026-W52`. */
export const weekNumber = (week: string): number => Number(week.slice(week.indexOf('W') + 1));

/** Whole days and hours until the next Monday 00:00 UTC. */
export function resetsIn(nowMs: number): { d: number; h: number } {
  const monday = Math.floor((nowMs - 4 * DAY) / WEEK) * WEEK + 4 * DAY;
  const left = monday + WEEK - nowMs;
  const hours = Math.floor(left / 3_600_000);
  return { d: Math.floor(hours / 24), h: hours % 24 };
}

/** A stable string hash (FNV-1a) of the week id, to 1..2147483646, the range of gate seeds. */
export function weekSeed(week: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < week.length; i++) h = Math.imul(h ^ week.charCodeAt(i), 0x01000193) >>> 0;
  return (h % 2147483646) + 1;
}

/** A floor's dungeon seed in a tower gate seeded with `gateSeed` (the same rule as GameCore.dungeonFor). */
export const floorSeed = (gateSeed: number, floor: number): number =>
  floor === 1 ? gateSeed : (gateSeed + Math.imul(floor - 1, 0x9e3779b9)) >>> 0;

/** The week's floor seed: the same for every player that week. */
export const weekFloorSeed = (week: string, floor: number): number => floorSeed(weekSeed(week), floor);

export interface ClimbScore { floor: number; ms: number }

/** Higher floor wins; on the same floor, the faster run. A run that cleared nothing never counts. */
export function isBetter(run: ClimbScore, best: ClimbScore | null): boolean {
  if (run.floor <= 0) return false;
  if (!best || run.floor !== best.floor) return !best || run.floor > best.floor;
  return run.ms < best.ms;
}

/** The local record: this week's best, and the milestones already paid this week. */
export interface WeeklyRecord { week: string; best: number; bestMs: number; paid: number[] }

/** The record for `week`: the stored one, or a fresh one when the week has moved on. */
export function recordFor(rec: WeeklyRecord | undefined, week: string): WeeklyRecord {
  return rec && rec.week === week ? rec : { week, best: 0, bestMs: 0, paid: [] };
}

/** A finished run in `week`: the record it leaves, and whether it beat the week's best. */
export function applyRun(rec: WeeklyRecord | undefined, week: string, floor: number, ms: number): { record: WeeklyRecord; improved: boolean } {
  const record = recordFor(rec, week);
  const improved = isBetter({ floor, ms }, record.best > 0 ? { floor: record.best, ms: record.bestMs } : null);
  return improved ? { record: { ...record, best: floor, bestMs: ms }, improved } : { record, improved };
}

export const MILESTONES = [10, 20, 30] as const;
const PAY: Record<number, number> = { 10: 200, 20: 400, 30: 800 };
/** Bonus Essence for clearing a milestone floor, once a week. */
export const milestonePay = (floor: number): number => PAY[floor] ?? 0;

/** The milestones `cleared` floors reach that this week has not paid yet. */
export const milestonesDue = (paid: readonly number[], cleared: number): number[] =>
  MILESTONES.filter((m) => cleared >= m && !paid.includes(m));

export const MAX_FLOOR = 999;

/** The save's `weekly` field: absent, or a well-formed record. */
export function validWeekly(v: unknown): boolean {
  if (v === undefined) return true;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const r = v as Partial<WeeklyRecord>;
  return typeof r.week === 'string' && WEEK_ID.test(r.week)
    && Number.isInteger(r.best) && r.best! >= 0 && r.best! <= MAX_FLOOR
    && typeof r.bestMs === 'number' && Number.isFinite(r.bestMs) && r.bestMs >= 0
    && Array.isArray(r.paid) && r.paid.every((m) => (MILESTONES as readonly unknown[]).includes(m))
    && new Set(r.paid).size === r.paid.length;
}

/** A run time as m:ss. */
export function formatMs(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
