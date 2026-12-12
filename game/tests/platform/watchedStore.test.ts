import { describe, expect, it } from 'vitest';
import { memoryStore, SAVE_KEYS, writeSave } from '../../src/core/save';
import { newGameState } from '../../src/core/state';
import { DAY_CLOCK_KEY, GATE_RUN_KEY } from '../../src/game/session';
import { CLOUD_SYNCED_KEY } from '../../src/platform/cloudSave';
import { watchStore } from '../../src/platform/watchedStore';

describe('watchStore', () => {
  it('writes through and reports save writes', () => {
    const raw = memoryStore();
    const seen: string[] = [];
    const store = watchStore(raw, (k) => seen.push(k));
    writeSave(store, newGameState(1));
    store.setItem(DAY_CLOCK_KEY, '5');
    store.setItem(GATE_RUN_KEY, '');
    expect(raw.getItem(SAVE_KEYS.a)).not.toBeNull();
    expect(store.getItem(DAY_CLOCK_KEY)).toBe('5');
    expect(seen).toEqual([SAVE_KEYS.a, DAY_CLOCK_KEY, GATE_RUN_KEY]);
  });

  it('ignores settings and its own sync record', () => {
    const raw = memoryStore();
    const seen: string[] = [];
    const store = watchStore(raw, (k) => seen.push(k));
    for (const k of ['ascent.lang', 'ascent.audio', 'ascent.zoom', CLOUD_SYNCED_KEY, SAVE_KEYS.latest]) store.setItem(k, 'x');
    expect(seen).toEqual([]);
    expect(raw.getItem('ascent.lang')).toBe('x');
  });

  it('does not report a write that threw', () => {
    const seen: string[] = [];
    const store = watchStore({ getItem: () => null, setItem: () => { throw new Error('full'); } }, (k) => seen.push(k));
    expect(() => store.setItem(SAVE_KEYS.b, 'x')).toThrow('full');
    expect(seen).toEqual([]);
  });
});
