import { describe, expect, it } from 'vitest';
import { clockText, dayFraction, isNight, MAX_NIGHT, nightDarkness } from '../../src/game/daylight';
import { DAY_MS } from '../../src/game/tuning';

describe('nightDarkness', () => {
  it('is full day for the first 60% of the day', () => {
    expect(nightDarkness(0)).toBe(0);
    expect(nightDarkness(0.3)).toBe(0);
    expect(nightDarkness(0.6)).toBe(0);
  });

  it('darkens through dusk, holds at night, and lifts at dawn', () => {
    expect(nightDarkness(0.675)).toBeCloseTo(MAX_NIGHT / 2);
    expect(nightDarkness(0.8)).toBe(MAX_NIGHT);
    expect(nightDarkness(0.94)).toBe(MAX_NIGHT);
    expect(nightDarkness(0.975)).toBeCloseTo(MAX_NIGHT / 2);
    expect(nightDarkness(1)).toBeCloseTo(0);
  });

  it('only gets darker through dusk', () => {
    let last = 0;
    for (let f = 0.6; f <= 0.75; f += 0.01) {
      expect(nightDarkness(f)).toBeGreaterThanOrEqual(last);
      last = nightDarkness(f);
    }
  });

  it('clamps out-of-range input', () => {
    expect(nightDarkness(-1)).toBe(0);
    expect(nightDarkness(2)).toBeCloseTo(0);
  });
});

describe('dayFraction', () => {
  it('turns the time left in the day into how far through it we are', () => {
    expect(dayFraction(DAY_MS)).toBe(0);
    expect(dayFraction(DAY_MS / 4)).toBe(0.75);
    expect(dayFraction(0)).toBe(1);
    expect(dayFraction(DAY_MS * 2)).toBe(0);
  });

  it('shows the clock from 06:00 round to 06:00 in 10-minute steps', () => {
    expect(clockText(0)).toBe('06:00');
    expect(clockText(0.25)).toBe('12:00');
    expect(clockText(0.6)).toBe('20:20');
    expect(clockText(0.75)).toBe('00:00');
    expect(clockText(1)).toBe('06:00');
  });
  it('calls it night once it is darker than half the deepest night', () => {
    expect(isNight(0.3)).toBe(false);
    expect(isNight(0.8)).toBe(true);
    expect(isNight(0.99)).toBe(false);
  });
});
