import { describe, expect, it } from 'vitest';
import { exportSave, loadSave, memoryStore, SAVE_KEYS, writeSave } from '../../src/core/save';
import { newGameState } from '../../src/core/state';
import { DAY_CLOCK_KEY, GATE_RUN_KEY } from '../../src/game/session';
import {
  bundleFromStore, decide, hashText, isBundle, writeBundleToStore, type CloudBundle,
} from '../../src/platform/cloudBundle';

function bundle(save: string, savedAt = 1000): CloudBundle {
  return { v: 1, save, dayClock: null, gateRun: null, savedAt, summary: { level: 1, rank: 'E', day: 1 } };
}

describe('hashText', () => {
  it('is FNV-1a 32-bit as 8 hex characters', () => {
    expect(hashText('')).toBe('811c9dc5');
    expect(hashText('a')).toBe('e40c292c');
    expect(hashText('foobar')).toBe('bf9cf968');
  });
});

describe('bundleFromStore', () => {
  it('is null when there is no save', () => {
    expect(bundleFromStore(memoryStore(), 5)).toBeNull();
  });

  it('takes the latest slot, the clock, the gate run and a summary', () => {
    const store = memoryStore();
    const s = newGameState(1);
    writeSave(store, s);
    s.player.level = 7;
    s.world.day = 4;
    writeSave(store, s); // goes to slot b, which becomes latest
    store.setItem(DAY_CLOCK_KEY, '1234');
    const b = bundleFromStore(store, 99)!;
    expect(b.v).toBe(1);
    expect(b.save).toBe(exportSave(s));
    expect(b.dayClock).toBe('1234');
    expect(b.gateRun).toBeNull();
    expect(b.savedAt).toBe(99);
    expect(b.summary).toEqual({ level: 7, rank: s.player.rank, day: 4 });
  });

  it('falls back to slot a, then b, without a pointer', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.b, 'bee');
    expect(bundleFromStore(store, 1)!.save).toBe('bee');
    store.setItem(SAVE_KEYS.a, 'ay');
    expect(bundleFromStore(store, 1)!.save).toBe('ay');
  });

  it('guards the summary when the save does not parse', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, '{not json');
    expect(bundleFromStore(store, 1)!.summary).toEqual({ level: 0, rank: '?', day: 0 });
  });
});

describe('writeBundleToStore', () => {
  it('round-trips through loadSave', () => {
    const from = memoryStore();
    const s = newGameState(3);
    s.player.level = 5;
    writeSave(from, s);
    from.setItem(DAY_CLOCK_KEY, '42');
    from.setItem(GATE_RUN_KEY, '{"gateId":"g1"}');
    const b = bundleFromStore(from, 7)!;

    const to = memoryStore();
    writeSave(to, newGameState(9)); // an older save in slot a
    writeSave(to, newGameState(9)); // and in slot b, which is latest
    writeBundleToStore(to, b);
    const loaded = loadSave(to);
    expect(loaded.state?.player.level).toBe(5);
    expect(to.getItem(DAY_CLOCK_KEY)).toBe('42');
    expect(to.getItem(GATE_RUN_KEY)).toBe('{"gateId":"g1"}');
  });

  it('leaves the clock and gate run alone when the bundle has none', () => {
    const to = memoryStore();
    to.setItem(DAY_CLOCK_KEY, '5');
    writeBundleToStore(to, bundle(exportSave(newGameState(1))));
    expect(to.getItem(DAY_CLOCK_KEY)).toBe('5');
    expect(to.getItem(GATE_RUN_KEY)).toBeNull();
  });
});

describe('isBundle', () => {
  it('accepts a bundle', () => {
    expect(isBundle(bundle('x'))).toBe(true);
    expect(isBundle({ ...bundle('x'), dayClock: '1', gateRun: '{}' })).toBe(true);
  });

  it('rejects junk', () => {
    for (const junk of [
      null, undefined, 3, 'save', [], {},
      { ...bundle('x'), v: 2 },
      { ...bundle('x'), save: 5 },
      { ...bundle('x'), save: '' },
      { ...bundle('x'), dayClock: 5 },
      { ...bundle('x'), gateRun: {} },
      { ...bundle('x'), savedAt: 'now' },
      { ...bundle('x'), savedAt: Number.NaN },
      { ...bundle('x'), summary: null },
      { ...bundle('x'), summary: { level: '1', rank: 'E', day: 1 } },
      { ...bundle('x'), summary: { level: 1, rank: 2, day: 1 } },
      { ...bundle('x'), summary: { level: 1, rank: 'E' } },
    ]) expect(isBundle(junk)).toBe(false);
  });
});

describe('decide', () => {
  const L = bundle('local');
  const C = bundle('cloud');

  it('new when neither exists', () => {
    expect(decide(null, null, null)).toEqual({ kind: 'new' });
  });
  it('uses and uploads the local save when the cloud has none', () => {
    expect(decide(L, null, null)).toEqual({ kind: 'useLocal', upload: true });
  });
  it('uses the cloud save when the browser has none', () => {
    expect(decide(null, C, null)).toEqual({ kind: 'useCloud' });
  });
  it('keeps local without upload when both are the same', () => {
    expect(decide(L, bundle('local', 5), hashText('other'))).toEqual({ kind: 'useLocal', upload: false });
    expect(decide(L, bundle('local', 5), null)).toEqual({ kind: 'useLocal', upload: false });
  });
  it('uploads local when only local changed', () => {
    expect(decide(L, C, hashText('cloud'))).toEqual({ kind: 'useLocal', upload: true });
  });
  it('uses the cloud when only the cloud changed', () => {
    expect(decide(L, C, hashText('local'))).toEqual({ kind: 'useCloud' });
  });
  it('asks when both changed or there is no record of the last sync', () => {
    expect(decide(L, C, hashText('older'))).toEqual({ kind: 'ask', local: L, cloud: C });
    expect(decide(L, C, null)).toEqual({ kind: 'ask', local: L, cloud: C });
  });
});
