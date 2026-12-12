import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../src/core/save';
import { DEFAULT_DISPLAY, DISPLAY_KEY, display, loadDisplay, motionReduced, readDisplay, setDisplay, writeDisplay } from '../../src/game/prefs';

describe('display prefs', () => {
  it('defaults to windowed, shake on and reduced motion following the system', () => {
    expect(readDisplay(memoryStore())).toEqual({ fullscreen: false, shake: true, reduceMotion: null });
    expect(DEFAULT_DISPLAY.reduceMotion).toBeNull();
  });

  it('round-trips and falls back to the defaults when damaged', () => {
    const st = memoryStore();
    writeDisplay(st, { fullscreen: true, shake: false, reduceMotion: true });
    expect(readDisplay(st)).toEqual({ fullscreen: true, shake: false, reduceMotion: true });
    st.setItem(DISPLAY_KEY, '{"fullscreen":"yes"}');
    expect(readDisplay(st)).toEqual(DEFAULT_DISPLAY);
    st.setItem(DISPLAY_KEY, 'not json');
    expect(readDisplay(st)).toEqual(DEFAULT_DISPLAY);
  });

  it('reduced motion is the player choice, else the system setting', () => {
    expect(motionReduced({ ...DEFAULT_DISPLAY }, true)).toBe(true);
    expect(motionReduced({ ...DEFAULT_DISPLAY }, false)).toBe(false);
    expect(motionReduced({ ...DEFAULT_DISPLAY, reduceMotion: false }, true)).toBe(false);
    expect(motionReduced({ ...DEFAULT_DISPLAY, reduceMotion: true }, false)).toBe(true);
  });

  it('keeps the live copy and stores changes', () => {
    const st = memoryStore();
    loadDisplay(st);
    expect(display()).toEqual(DEFAULT_DISPLAY);
    setDisplay({ ...display(), shake: false }, st);
    expect(display().shake).toBe(false);
    expect(readDisplay(st).shake).toBe(false);
  });
});
