import { describe, expect, it } from 'vitest';
import { DEAD_ZONE, NavRepeat, navDir, PAD_SKILLS, padFrame, PadEdges } from '../../src/game/padMap';

/** Standard-mapping button values with the named buttons held down. */
const buttons = (...held: number[]) => Array.from({ length: 17 }, (_, i) => (held.includes(i) ? 1 : 0));

describe('padFrame', () => {
  it('reads the left stick past the dead zone as a direction, and nothing inside it', () => {
    expect(padFrame(buttons(), [DEAD_ZONE - 0.05, -0.2, 0, 0])).toMatchObject({ moveX: 0, moveY: 0 });
    expect(padFrame(buttons(), [0.9, -0.6, 0, 0])).toMatchObject({ moveX: 1, moveY: -1 });
    expect(padFrame(buttons(), [-0.8, 0.1, 0, 0])).toMatchObject({ moveX: -1, moveY: 0 });
  });

  it('lets the d-pad move too', () => {
    expect(padFrame(buttons(12, 15), [0, 0, 0, 0])).toMatchObject({ moveX: 1, moveY: -1 });
    expect(padFrame(buttons(13, 14), [0, 0, 0, 0])).toMatchObject({ moveX: -1, moveY: 1 });
  });

  it('gives the right stick as a unit aim, or null inside the dead zone', () => {
    expect(padFrame(buttons(), [0, 0, 0.1, 0.2]).aim).toBeNull();
    const aim = padFrame(buttons(), [0, 0, 0.6, 0.8]).aim!;
    expect(aim.x).toBeCloseTo(0.6);
    expect(aim.y).toBeCloseTo(0.8);
  });

  it('names held buttons; triggers count past half way', () => {
    const f = padFrame([1, 0, 0, 0, 0, 0, 0.4, 0.7, 0, 1], []);
    expect([...f.held].sort()).toEqual(['A', 'RT', 'Start']);
  });

  it('puts skill slots 1-4 on Y, RB, RT and R3', () => {
    expect(PAD_SKILLS).toEqual(['Y', 'RB', 'RT', 'R3']);
  });
});

describe('PadEdges', () => {
  it('reports a button once, on the frame it goes down', () => {
    const e = new PadEdges();
    expect([...e.update(new Set(['A']))]).toEqual(['A']);
    expect([...e.update(new Set(['A']))]).toEqual([]);
    expect([...e.update(new Set(['A', 'B']))]).toEqual(['B']);
    e.update(new Set());
    expect([...e.update(new Set(['A']))]).toEqual(['A']);
  });
});

describe('menu navigation', () => {
  it('takes a direction from the d-pad, else the stronger stick axis', () => {
    expect(navDir(padFrame(buttons(12), [0, 0]))).toBe('up');
    expect(navDir(padFrame(buttons(), [0.9, 0.5]))).toBe('right');
    expect(navDir(padFrame(buttons(), [0.4, -0.9]))).toBe('up');
    expect(navDir(padFrame(buttons(), [0.1, 0.1]))).toBeNull();
  });

  it('fires at once, then after 300 ms, then every 120 ms while held', () => {
    const r = new NavRepeat();
    expect(r.step('down', 0)).toBe('down');
    expect(r.step('down', 200)).toBeNull();
    expect(r.step('down', 300)).toBe('down');
    expect(r.step('down', 380)).toBeNull();
    expect(r.step('down', 420)).toBe('down');
    expect(r.step(null, 430)).toBeNull();
    expect(r.step('left', 440)).toBe('left');
  });
});
