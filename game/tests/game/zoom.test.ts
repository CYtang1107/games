import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../src/core/save';
import { readZoom, stepZoom, writeZoom, ZOOM_KEY } from '../../src/game/zoom';

describe('zoom', () => {
  it('defaults to 1.5 and ignores values that are not a zoom level', () => {
    const st = memoryStore();
    expect(readZoom(st)).toBe(1.5);
    st.setItem(ZOOM_KEY, '3');
    expect(readZoom(st)).toBe(1.5);
    st.setItem(ZOOM_KEY, 'abc');
    expect(readZoom(st)).toBe(1.5);
    writeZoom(st, 2);
    expect(readZoom(st)).toBe(2);
    writeZoom(st, 1);
    expect(readZoom(st)).toBe(1);
  });

  it('steps between 1, 1.5 and 2 and stops at the ends', () => {
    expect(stepZoom(1.5, 1)).toBe(2);
    expect(stepZoom(2, 1)).toBe(2);
    expect(stepZoom(1.5, -1)).toBe(1);
    expect(stepZoom(1, -1)).toBe(1);
    expect(stepZoom(7, 1)).toBe(2); // an unknown value counts as the default
  });
});
