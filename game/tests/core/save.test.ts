import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import {
  exportSave, importSave, loadSave, memoryStore, migrate, SAVE_KEYS, writeSave,
} from '../../src/core/save';
import { newGameState } from '../../src/core/state';

describe('writeSave / loadSave', () => {
  it('returns nothing for a fresh store', () => {
    expect(loadSave(memoryStore())).toEqual({ state: null, notices: [] });
  });

  it('alternates slots and loads the latest', () => {
    const store = memoryStore();
    const s = newGameState(1);
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.latest)).toBe(SAVE_KEYS.a);
    s.player.level = 7;
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.latest)).toBe(SAVE_KEYS.b);
    expect(loadSave(store).state?.player.level).toBe(7);
  });

  it('falls back to the previous save and keeps the damaged copy', () => {
    const store = memoryStore();
    const s = newGameState(1);
    s.player.level = 3;
    writeSave(store, s);
    s.player.level = 4;
    writeSave(store, s);
    store.setItem(SAVE_KEYS.b, '{not json');
    const loaded = loadSave(store);
    expect(loaded.state?.player.level).toBe(3);
    expect(loaded.notices[0]?.type).toBe('warning');
    expect(store.getItem(SAVE_KEYS.corrupt)).toBe('{not json');
  });

  it('never silently returns a new game when both slots are damaged', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, 'x');
    store.setItem(SAVE_KEYS.b, 'y');
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.a);
    const loaded = loadSave(store);
    expect(loaded.state).toBeNull();
    expect(loaded.notices).toHaveLength(1);
  });
});

describe('migrate', () => {
  it('runs migrations in order up to the target version', () => {
    const migrations = {
      0: (s: any) => ({ ...s, loot: { pity: 0, essence: 0 } }),
    };
    const out = migrate({ version: 0, player: {} } as { version: number }, migrations, 1);
    expect(out).toEqual({ version: 1, player: {}, loot: { pity: 0, essence: 0 } });
  });

  it('refuses a missing migration or a newer save', () => {
    expect(() => migrate({ version: 0 }, {}, 1)).toThrow('No migration from save version 0.');
    expect(() => migrate({ version: 5 }, {}, 1)).toThrow('Save version 5 is newer than this game (1).');
  });
});

describe('export / import', () => {
  it('round-trips a played game', () => {
    const core = GameCore.newGame(9);
    for (let i = 0; i < 20; i++) core.handle({ type: 'FishCaught', waitMs: 9000 });
    const snap = core.snapshot();
    const r = importSave(exportSave(snap));
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    expect(r.value).toEqual(snap);
    expect(new GameCore(r.value).state.player.level).toBe(snap.player.level);
  });

  it('rejects files that are not saves', () => {
    expect(importSave('hello')).toEqual({ ok: false, reason: 'Save file is not valid JSON.' });
    expect(importSave('{}')).toEqual({ ok: false, reason: 'Save file has no version.' });
    expect(importSave('{"version":1}')).toEqual({ ok: false, reason: 'Save file is missing required fields.' });
  });
});

describe('save safety', () => {
  it('keeps a save from a newer game version instead of treating it as damaged', () => {
    const store = memoryStore();
    const s = newGameState(1);
    writeSave(store, s);
    store.setItem(SAVE_KEYS.b, JSON.stringify({ ...s, version: 2 }));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.b);
    const loaded = loadSave(store);
    expect(loaded.state).toBeNull();
    expect(loaded.notices).toHaveLength(1);
    expect(loaded.notices[0]).toMatchObject({ type: 'warning' });
    expect((loaded.notices[0] as { message: string }).message).toMatch(/newer version/);
    writeSave(store, s);
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.newer)).toContain('"version":2');
  });

  it('loads a slot when the latest pointer is missing, with one warning', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, exportSave(newGameState(1)));
    const loaded = loadSave(store);
    expect(loaded.state).not.toBeNull();
    expect(loaded.notices).toHaveLength(1);
    expect(loaded.notices[0]?.type).toBe('warning');
  });

  it('points latest at the slot that loaded, so the next write keeps it', () => {
    const store = memoryStore();
    const s = newGameState(1);
    s.player.level = 3;
    writeSave(store, s);
    s.player.level = 4;
    writeSave(store, s);
    store.setItem(SAVE_KEYS.b, '{not json');
    const loaded = loadSave(store);
    expect(loaded.state?.player.level).toBe(3);
    const next = structuredClone(loaded.state!);
    next.player.level = 5;
    writeSave(store, next);
    const a = importSave(store.getItem(SAVE_KEYS.a)!);
    expect(a.ok && a.value.player.level).toBe(3);
  });

  it('says the slot was missing, not damaged, when it is missing', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, exportSave(newGameState(1)));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.b);
    const loaded = loadSave(store);
    expect(loaded.state).not.toBeNull();
    expect((loaded.notices[0] as { message: string }).message).toMatch(/missing/);
  });
});
