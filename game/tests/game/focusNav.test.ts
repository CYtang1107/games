import { describe, expect, it } from 'vitest';
import { nearestTo, nextFocus, type Rect } from '../../src/game/focusNav';

// A panel: two tabs on top, a list of rows with a [+] button on each, a Close button top right.
const r = (x: number, y: number, w = 30, h = 10): Rect => ({ x, y, w, h });
const items: Rect[] = [
  r(60, 26), r(100, 26), // 0, 1: tabs
  r(28, 50, 60), r(140, 50), // 2: row label button, 3: [+]
  r(28, 62, 60), r(140, 62), // 4, 5
  r(28, 74, 60), r(140, 74), // 6, 7
  r(420, 26), // 8: Close
];

describe('nextFocus', () => {
  it('moves down a column, keeping to the same side', () => {
    expect(nextFocus(items, 3, 'down')).toBe(5);
    expect(nextFocus(items, 5, 'down')).toBe(7);
    expect(nextFocus(items, 2, 'down')).toBe(4);
  });

  it('moves up from the list to the tab above it', () => {
    expect(nextFocus(items, 2, 'up')).toBe(0);
    expect(nextFocus(items, 3, 'up')).toBe(1);
  });

  it('moves along a row, and stays put at the edge', () => {
    expect(nextFocus(items, 0, 'right')).toBe(1);
    expect(nextFocus(items, 1, 'right')).toBe(8);
    expect(nextFocus(items, 4, 'right')).toBe(5);
    expect(nextFocus(items, 4, 'left')).toBe(4);
    expect(nextFocus(items, 7, 'down')).toBe(7);
  });

  it('starts at the first item when nothing is focused, and copes with an empty panel', () => {
    expect(nextFocus(items, -1, 'down')).toBe(0);
    expect(nextFocus([], -1, 'down')).toBe(-1);
  });
});

describe('nearestTo', () => {
  it('finds the item whose centre is closest, for keeping the focus after a redraw', () => {
    expect(nearestTo(items, { x: 152, y: 66 })).toBe(5);
    expect(nearestTo(items, { x: 70, y: 20 })).toBe(0);
    expect(nearestTo([], { x: 0, y: 0 })).toBe(-1);
  });
});
