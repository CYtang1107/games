/**
 * Moving a focus between the controls of a panel with a d-pad or arrows, by where they are on the
 * screen: the panels place their buttons freely, so there is no fixed order to step through.
 */
export interface Rect { x: number; y: number; w: number; h: number }
export type Dir = 'up' | 'down' | 'left' | 'right';

const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * The control to focus after pressing `dir` on `current`: the nearest one that way in the same row
 * (or column), else the nearest that way where straying sideways counts double. Stays put when there is nothing that way; -1 (nothing focused) gives the first.
 */
export function nextFocus(rects: readonly Rect[], current: number, dir: Dir): number {
  if (rects.length === 0) return -1;
  const from = rects[current];
  if (!from) return 0;
  const c = centre(from);
  let best = current;
  let bestScore = Infinity;
  rects.forEach((r, i) => {
    if (i === current) return;
    const p = centre(r);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    // How far it lies that way, and how far off to the side.
    const [along, side] = dir === 'down' ? [dy, dx] : dir === 'up' ? [-dy, dx] : dir === 'right' ? [dx, dy] : [-dx, dy];
    // Up/down must leave the row (rows are about 11 px apart); left/right must at least move over.
    const vertical = dir === 'up' || dir === 'down';
    if (along < (vertical ? 4 : 2)) return;
    // Controls in the same row (or column) as this one come first.
    const inLine = vertical ? r.x < from.x + from.w && from.x < r.x + r.w : r.y < from.y + from.h && from.y < r.y + r.h;
    const score = (inLine ? 0 : 10_000) + along + 2 * Math.abs(side);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** The control whose centre is closest to `p`, or -1 when there is none. */
export function nearestTo(rects: readonly Rect[], p: { x: number; y: number }): number {
  let best = -1;
  let bestD = Infinity;
  rects.forEach((r, i) => {
    const c = centre(r);
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}
