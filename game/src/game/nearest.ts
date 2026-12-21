/** A thing the player can use with E: where it is, how close they must stand, and whether it works from here. */
export interface Spot<T> {
  x: number;
  y: number;
  range: number;
  item: T;
  usable?: boolean;
}

/** The nearest usable spot within its range (the earlier one on a tie), or undefined. */
export function nearestSpot<T>(px: number, py: number, spots: readonly Spot<T>[]): T | undefined {
  let best: T | undefined;
  let bestD = Infinity;
  for (const s of spots) {
    if (s.usable === false) continue;
    const d = Math.hypot(s.x - px, s.y - py);
    if (d <= s.range && d < bestD) {
      best = s.item;
      bestD = d;
    }
  }
  return best;
}

/** True when (x, y) is within `range` of the player at (px, py). Labels such as the training dummy's show only then. */
export const inReach = (px: number, py: number, x: number, y: number, range: number): boolean => Math.hypot(x - px, y - py) <= range;

/** Where a name tag sits by a thing at (x, y): above it, unless a sign stands within `clear` over it (then to its right). */
export function tagSide(x: number, y: number, signs: readonly { x: number; y: number }[], clear: number): 'above' | 'right' {
  return signs.some((s) => Math.abs(s.x - x) < clear && s.y < y && y - s.y <= clear) ? 'right' : 'above';
}
