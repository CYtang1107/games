import { describe, expect, it } from 'vitest';
import { SLIDE_MS, TOAST_MS, ToastQueue, toastSlide } from '../../src/game/toastQueue';

describe('achievement toast queue', () => {
  it('shows one at a time, each for TOAST_MS, in order', () => {
    const q = new ToastQueue();
    q.push('a', 'b');
    q.step(16, false);
    expect(q.current).toBe('a');
    q.step(TOAST_MS - 100, false);
    expect(q.current).toBe('a');
    q.step(200, false);
    expect(q.current).toBe('b');
    q.step(TOAST_MS + 1, false);
    expect(q.current).toBeNull();
  });

  it('waits, without ageing, while the map or death screen hides it', () => {
    const q = new ToastQueue();
    q.push('a');
    q.step(16, true);
    expect(q.current).toBeNull();
    q.step(16, false);
    q.step(TOAST_MS * 3, true);
    expect(q.current).toBe('a');
    expect(q.age).toBe(0);
  });

  it('slides in, holds, and slides out', () => {
    expect(toastSlide(0)).toBe(1);
    expect(toastSlide(SLIDE_MS)).toBe(0);
    expect(toastSlide(TOAST_MS / 2)).toBe(0);
    expect(toastSlide(TOAST_MS)).toBe(1);
    expect(toastSlide(SLIDE_MS / 2)).toBeGreaterThan(0);
  });
});
