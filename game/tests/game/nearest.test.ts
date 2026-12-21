import { describe, expect, it } from 'vitest';
import { inReach, nearestSpot, tagSide } from '../../src/game/nearest';

describe('nearestSpot', () => {
  it('returns nothing when no spot is in range', () => {
    expect(nearestSpot(0, 0, [{ x: 30, y: 0, range: 20, item: 'a' }])).toBeUndefined();
  });
  it('counts a spot exactly at its range', () => {
    expect(nearestSpot(0, 0, [{ x: 20, y: 0, range: 20, item: 'a' }])).toBe('a');
  });
  it('picks the nearest of several in range, whatever the list order', () => {
    // The Merchant sign one tile above the tower door: standing on the door picks the door.
    const sign = { x: 184, y: 456, range: 24, item: 'sign' };
    const door = { x: 184, y: 472, range: 20, item: 'door' };
    expect(nearestSpot(184, 472, [sign, door])).toBe('door');
    expect(nearestSpot(184, 470, [door, sign])).toBe('door');
    expect(nearestSpot(184, 462, [sign, door])).toBe('sign');
  });
  it('skips spots that are not usable from here', () => {
    expect(nearestSpot(0, 0, [{ x: 1, y: 0, range: 20, item: 'a', usable: false }, { x: 10, y: 0, range: 20, item: 'b' }])).toBe('b');
  });
  it('keeps the earlier spot on a tie', () => {
    expect(nearestSpot(0, 0, [{ x: 5, y: 0, range: 20, item: 'a' }, { x: -5, y: 0, range: 20, item: 'b' }])).toBe('a');
  });
});

describe('inReach', () => {
  it('is true out to the range and false past it', () => {
    expect(inReach(0, 0, 0, 0, 48)).toBe(true);
    expect(inReach(0, 0, 48, 0, 48)).toBe(true);
    expect(inReach(0, 0, 30, 40, 48)).toBe(false);
    expect(inReach(10, 10, 10, 58.5, 48)).toBe(false);
  });
});

describe('tagSide', () => {
  it('puts the name above when nothing stands over the thing', () => {
    expect(tagSide(184, 472, [], 32)).toBe('above');
    expect(tagSide(184, 472, [{ x: 88, y: 456 }], 32)).toBe('above');
  });
  it('puts it to the right when a sign stands just above, as the Merchant does over the tower door', () => {
    expect(tagSide(184, 472, [{ x: 88, y: 456 }, { x: 184, y: 456 }], 32)).toBe('right');
    expect(tagSide(184, 472, [{ x: 200, y: 444 }], 32)).toBe('right');
  });
  it('ignores a sign below or well clear of it', () => {
    expect(tagSide(184, 472, [{ x: 184, y: 488 }], 32)).toBe('above');
    expect(tagSide(184, 472, [{ x: 184, y: 424 }], 32)).toBe('above');
    expect(tagSide(184, 472, [{ x: 220, y: 456 }], 32)).toBe('above');
  });
});
