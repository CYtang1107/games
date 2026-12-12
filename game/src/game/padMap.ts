/**
 * Game pad layout (the browser's "standard" mapping, Xbox names; PlayStation buttons sit in the same
 * places: Cross = A, Circle = B, Square = X, Triangle = Y, L1 = LB, R1 = RB, L2 = LT, R2 = RT).
 */
export type PadButton = 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'Back' | 'Start' | 'L3' | 'R3' | 'Up' | 'Down' | 'Left' | 'Right';
export type NavDir = 'up' | 'down' | 'left' | 'right';

/** Button index in the standard mapping. */
const ORDER: readonly PadButton[] = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'];
/** A stick closer to the middle than this counts as let go. */
export const DEAD_ZONE = 0.35;
/** Skill slots 1-4. */
export const PAD_SKILLS: readonly PadButton[] = ['Y', 'RB', 'RT', 'R3'];
export const PAD_GUARD: readonly PadButton[] = ['LB', 'LT'];

export interface PadFrame {
  /** -1, 0 or 1 from the left stick or the d-pad. */
  moveX: number;
  moveY: number;
  /** Right stick direction (unit length), or null while it is let go. */
  aim: { x: number; y: number } | null;
  /** The left stick as read (-1 to 1). */
  stickX: number;
  stickY: number;
  held: Set<PadButton>;
}

const axis = (v: number | undefined) => (v === undefined || Math.abs(v) < DEAD_ZONE ? 0 : Math.sign(v));

/** One pad's state from its button values (0-1) and axes (-1 to 1). */
export function padFrame(buttons: readonly number[], axes: readonly number[]): PadFrame {
  const held = new Set<PadButton>();
  ORDER.forEach((b, i) => { if ((buttons[i] ?? 0) > 0.5) held.add(b); });
  const dx = (held.has('Right') ? 1 : 0) - (held.has('Left') ? 1 : 0);
  const dy = (held.has('Down') ? 1 : 0) - (held.has('Up') ? 1 : 0);
  const rx = axes[2] ?? 0;
  const ry = axes[3] ?? 0;
  const len = Math.hypot(rx, ry);
  return {
    moveX: dx || axis(axes[0]),
    moveY: dy || axis(axes[1]),
    aim: len < DEAD_ZONE ? null : { x: rx / len, y: ry / len },
    stickX: axes[0] ?? 0,
    stickY: axes[1] ?? 0,
    held,
  };
}

/** Buttons that went down since the last update. */
export class PadEdges {
  private last = new Set<PadButton>();

  update(held: Set<PadButton>): Set<PadButton> {
    const just = new Set([...held].filter((b) => !this.last.has(b)));
    this.last = new Set(held);
    return just;
  }
}

/** A menu direction: the d-pad, else the left stick's stronger axis. */
export function navDir(f: PadFrame): NavDir | null {
  if (f.held.has('Up')) return 'up';
  if (f.held.has('Down')) return 'down';
  if (f.held.has('Left')) return 'left';
  if (f.held.has('Right')) return 'right';
  if (Math.hypot(f.stickX, f.stickY) < DEAD_ZONE) return null;
  const x = f.stickX;
  const y = f.stickY;
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}

/** Holding a direction in a menu: once at once, again after 300 ms, then every 120 ms. */
export class NavRepeat {
  private dir: NavDir | null = null;
  private next = 0;

  step(dir: NavDir | null, now: number): NavDir | null {
    if (dir !== this.dir) {
      this.dir = dir;
      this.next = now + 300;
      return dir;
    }
    if (dir === null || now < this.next) return null;
    this.next = now + 120;
    return dir;
  }
}
