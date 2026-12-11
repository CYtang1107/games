import { describe, expect, it } from 'vitest';
import { safeStore } from '../../src/game/storage';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => { m.delete(k); },
    setItem: (k: string, v: string) => { m.set(k, v); },
  };
}

describe('safeStore', () => {
  it('uses localStorage when it works', () => {
    const ls = fakeStorage();
    const { store, persistent } = safeStore(() => ls);
    expect(persistent).toBe(true);
    store.setItem('k', 'v');
    expect(ls.getItem('k')).toBe('v');
    expect(ls.getItem('__ascent_probe__')).toBeNull();
  });

  it('falls back to memory when localStorage is missing or throws', () => {
    expect(safeStore(() => undefined).persistent).toBe(false);
    const throwing = () => { throw new Error('SecurityError'); };
    const broken = { ...fakeStorage(), setItem: throwing } as unknown as Storage;
    const { store, persistent } = safeStore(() => broken);
    expect(persistent).toBe(false);
    store.setItem('k', 'v');
    expect(store.getItem('k')).toBe('v');
    expect(safeStore(throwing).persistent).toBe(false);
  });
});
