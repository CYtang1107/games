import { describe, expect, it } from 'vitest';
import { DATA } from '../../src/data';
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

describe('deep validation on import', () => {
  const played = () => {
    const core = GameCore.newGame(9);
    for (let i = 0; i < 20; i++) core.handle({ type: 'FishCaught', waitMs: 9000 });
    return core.snapshot();
  };
  const imp = (s: unknown) => importSave(JSON.stringify(s));

  it('rejects a save with masteries deleted', () => {
    const s: any = played();
    delete s.player.masteries;
    expect(imp(s).ok).toBe(false);
  });

  it('rejects a save with activeGate deleted', () => {
    const s: any = played();
    delete s.world.activeGate;
    expect(imp(s).ok).toBe(false);
  });

  it('rejects bad rank, hotkey count, unknown base and unknown affix', () => {
    let s: any = played();
    s.player.rank = 'Z';
    expect(imp(s).ok).toBe(false);
    s = played();
    s.hotkeys = [];
    expect(imp(s).ok).toBe(false);
    s = played();
    s.inventory.gear.push({ id: 'g900', baseId: 'nope', name: 'x', slot: 'weapon', rarity: 'common', affixes: [] });
    expect(imp(s).ok).toBe(false);
    s = played();
    s.inventory.tomes.push({ id: 't900', affixId: 'nope', tier: 1 });
    expect(imp(s).ok).toBe(false);
    s = played();
    s.equipped.weapon = 'missing';
    expect(imp(s).ok).toBe(false);
  });

  it('rejects duplicate tome ids', () => {
    const s: any = played();
    const tome = { id: 't7', affixId: DATA.affixes[0]!.id, tier: 1 };
    s.inventory.tomes.push({ ...tome }, { ...tome });
    expect(imp(s).ok).toBe(false);
  });

  it('repairs nextId so it never reuses an existing id', () => {
    const s: any = played();
    const tome = { id: 't5', affixId: DATA.affixes[0]!.id, tier: 1 };
    s.inventory.tomes = [tome];
    s.nextId = 1;
    const r = imp(s);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.nextId).toBeGreaterThanOrEqual(6);
  });
});
