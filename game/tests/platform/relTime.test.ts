import { describe, expect, it } from 'vitest';
import { relTime } from '../../src/platform/relTime';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('relTime', () => {
  it('says just now under a minute, and for clocks that disagree', () => {
    expect(relTime(0, 'en')).toBe('just now');
    expect(relTime(59_000, 'en')).toBe('just now');
    expect(relTime(-5 * MIN, 'en')).toBe('just now');
    expect(relTime(Number.NaN, 'en')).toBe('just now');
  });
  it('counts minutes, hours and days', () => {
    expect(relTime(5 * MIN, 'en')).toBe('5 min ago');
    expect(relTime(59 * MIN, 'en')).toBe('59 min ago');
    expect(relTime(3 * HOUR + 20 * MIN, 'en')).toBe('3 h ago');
    expect(relTime(DAY, 'en')).toBe('1 day ago');
    expect(relTime(2 * DAY + 5 * HOUR, 'en')).toBe('2 days ago');
  });
  it('speaks every language', () => {
    expect(relTime(5 * MIN, 'zh')).toBe('5 分钟前');
    expect(relTime(2 * DAY, 'ja')).toBe('2 日前');
  });
});
