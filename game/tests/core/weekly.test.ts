import { describe, expect, it } from 'vitest';
import {
  MILESTONES, applyRun, formatMs, isBetter, milestonePay, milestonesDue, recordFor, resetsIn, validWeekly,
  weekFloorSeed, weekId, weekNumber, weekSeed,
} from '../../src/core/weekly';
import { rollMods } from '../../src/core/tower';

const at = (iso: string) => Date.parse(iso);

describe('the week', () => {
  it('is the ISO week in UTC, across year boundaries', () => {
    expect(weekId(at('2026-12-21T00:00:00Z'))).toBe('2026-W52');
    expect(weekId(at('2026-12-27T23:59:59Z'))).toBe('2026-W52');
    expect(weekId(at('2026-12-28T00:00:00Z'))).toBe('2026-W53');
    expect(weekId(at('2026-12-31T12:00:00Z'))).toBe('2026-W53');
    expect(weekId(at('2027-01-03T23:59:59Z'))).toBe('2026-W53');
    expect(weekId(at('2027-01-04T00:00:00Z'))).toBe('2027-W01');
    expect(weekId(at('2025-12-29T00:00:00Z'))).toBe('2026-W01');
    expect(weekId(at('2021-01-03T10:00:00Z'))).toBe('2020-W53');
  });

  it('counts down to Monday 00:00 UTC', () => {
    expect(resetsIn(at('2026-12-21T00:00:00Z'))).toEqual({ d: 7, h: 0 });
    expect(resetsIn(at('2026-12-24T20:00:00Z'))).toEqual({ d: 3, h: 4 });
    expect(resetsIn(at('2026-12-27T23:30:00Z'))).toEqual({ d: 0, h: 0 });
  });

  it('gives the week number', () => {
    expect(weekNumber('2026-W52')).toBe(52);
    expect(weekNumber('2027-W01')).toBe(1);
  });

  it('seeds the same way every time, and differently each week', () => {
    const a = weekSeed('2026-W52');
    expect(weekSeed('2026-W52')).toBe(a);
    expect(a).toBeGreaterThanOrEqual(1);
    expect(a).toBeLessThanOrEqual(2147483646);
    expect(Number.isInteger(a)).toBe(true);
    expect(weekSeed('2026-W53')).not.toBe(a);
    expect(new Set(['2026-W50', '2026-W51', '2026-W52', '2026-W53', '2027-W01'].map(weekSeed)).size).toBe(5);
  });

  it('gives the same floors and modifiers to everyone in a week', () => {
    const week = '2026-W52';
    const floors = (w: string) => [1, 2, 3, 10, 11].map((f) => [weekFloorSeed(w, f), rollMods(weekFloorSeed(w, f), f)]);
    expect(floors(week)).toEqual(floors(week));
    expect(weekFloorSeed(week, 1)).toBe(weekSeed(week));
    expect(floors('2026-W53')).not.toEqual(floors(week));
  });
});

describe('the best climb', () => {
  it('is the higher floor, then the faster time', () => {
    expect(isBetter({ floor: 3, ms: 90_000 }, null)).toBe(true);
    expect(isBetter({ floor: 0, ms: 5_000 }, null)).toBe(false);
    expect(isBetter({ floor: 4, ms: 900_000 }, { floor: 3, ms: 10_000 })).toBe(true);
    expect(isBetter({ floor: 3, ms: 9_000 }, { floor: 3, ms: 10_000 })).toBe(true);
    expect(isBetter({ floor: 3, ms: 10_000 }, { floor: 3, ms: 10_000 })).toBe(false);
    expect(isBetter({ floor: 2, ms: 1_000 }, { floor: 3, ms: 10_000 })).toBe(false);
  });

  it('keeps one record a week and resets on a new week', () => {
    const fresh = recordFor(undefined, '2026-W52');
    expect(fresh).toEqual({ week: '2026-W52', best: 0, bestMs: 0, paid: [] });
    const old = { week: '2026-W51', best: 12, bestMs: 500_000, paid: [10] };
    expect(recordFor(old, '2026-W52')).toEqual(fresh);
    const same = { week: '2026-W52', best: 4, bestMs: 100_000, paid: [] };
    expect(recordFor(same, '2026-W52')).toBe(same);
  });

  it('records a run only when it beats the week best', () => {
    let r = applyRun(undefined, '2026-W52', 3, 60_000);
    expect(r.improved).toBe(true);
    expect(r.record).toEqual({ week: '2026-W52', best: 3, bestMs: 60_000, paid: [] });
    r = applyRun(r.record, '2026-W52', 3, 70_000);
    expect(r.improved).toBe(false);
    expect(r.record.bestMs).toBe(60_000);
    r = applyRun(r.record, '2026-W52', 3, 50_000);
    expect(r.improved).toBe(true);
    expect(r.record.bestMs).toBe(50_000);
    r = applyRun(r.record, '2026-W52', 0, 1_000);
    expect(r.improved).toBe(false);
    // A run from a new week starts that week's record.
    r = applyRun({ ...r.record, paid: [10] }, '2026-W53', 1, 9_000);
    expect(r.improved).toBe(true);
    expect(r.record).toEqual({ week: '2026-W53', best: 1, bestMs: 9_000, paid: [] });
  });
});

describe('milestones', () => {
  it('pay 200, 400 and 800 Essence for floors 10, 20 and 30', () => {
    expect(MILESTONES).toEqual([10, 20, 30]);
    expect(MILESTONES.map(milestonePay)).toEqual([200, 400, 800]);
  });

  it('pay once per week', () => {
    expect(milestonesDue([], 9)).toEqual([]);
    expect(milestonesDue([], 10)).toEqual([10]);
    expect(milestonesDue([10], 10)).toEqual([]);
    expect(milestonesDue([10], 20)).toEqual([20]);
    expect(milestonesDue([], 31)).toEqual([10, 20, 30]);
  });
});

describe('save shape', () => {
  it('accepts a good record and refuses a damaged one', () => {
    expect(validWeekly(undefined)).toBe(true);
    expect(validWeekly({ week: '2026-W52', best: 0, bestMs: 0, paid: [] })).toBe(true);
    expect(validWeekly({ week: '2026-W52', best: 31, bestMs: 1234, paid: [10, 20, 30] })).toBe(true);
    for (const bad of [
      null, 5, { week: '2026-52', best: 0, bestMs: 0, paid: [] }, { week: '2026-W52', best: -1, bestMs: 0, paid: [] },
      { week: '2026-W52', best: 1000, bestMs: 0, paid: [] }, { week: '2026-W52', best: 1.5, bestMs: 0, paid: [] },
      { week: '2026-W52', best: 1, bestMs: -3, paid: [] }, { week: '2026-W52', best: 1, bestMs: 0, paid: [15] },
      { week: '2026-W52', best: 1, bestMs: 0, paid: [10, 10] }, { week: '2026-W52', best: 1, bestMs: 0 },
    ]) expect(validWeekly(bad)).toBe(false);
  });
});

it('shows a time as m:ss', () => {
  expect(formatMs(0)).toBe('0:00');
  expect(formatMs(65_400)).toBe('1:05');
  expect(formatMs(3_725_000)).toBe('62:05');
});
