import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore, SAVE_KEYS, writeSave, type SaveStore } from '../../src/core/save';
import { newGameState } from '../../src/core/state';
import { GATE_RUN_KEY } from '../../src/game/session';
import type { CloudDoc } from '../../src/platform/claude';
import { hashText, isBundle, type CloudBundle } from '../../src/platform/cloudBundle';
import { CLOUD_SYNCED_KEY, CloudSaver } from '../../src/platform/cloudSave';

/** Records writes; `fail` makes the next writes reject with that code; `hold` keeps writes pending until released. */
function fakeDoc() {
  const writes: CloudBundle[] = [];
  let failures: string[] = [];
  let holding = false;
  const held: (() => void)[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const doc: CloudDoc = {
    read: async () => null,
    write: (body) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      return new Promise<void>((resolve, reject) => {
        const finish = () => {
          inFlight--;
          const code = failures.shift();
          if (code) reject({ code, message: code });
          else {
            writes.push(body as CloudBundle);
            resolve();
          }
        };
        if (holding) held.push(finish);
        else finish();
      });
    },
  };
  return {
    doc,
    writes,
    fail: (...codes: string[]) => { failures = codes; },
    hold: () => { holding = true; },
    release: () => { holding = false; held.splice(0).forEach((f) => f()); },
    get maxInFlight() { return maxInFlight; },
  };
}

let level = 1;
function save(store: SaveStore): void {
  const s = newGameState(1);
  s.player.level = level++;
  writeSave(store, s);
}

beforeEach(() => {
  vi.useFakeTimers();
  level = 1;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('CloudSaver', () => {
  it('throttles: two changes a second apart make one write after 30 s', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const saver = new CloudSaver(f.doc, store);
    save(store);
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(1000);
    save(store);
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(28_000);
    expect(f.writes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.writes).toHaveLength(1);
    expect(isBundle(f.writes[0])).toBe(true);
    expect(f.writes[0]!.summary.level).toBe(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(f.writes).toHaveLength(1);
  });

  it('flush writes at once and records the synced hash', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const saver = new CloudSaver(f.doc, store);
    save(store);
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(1);
    expect(store.getItem(CLOUD_SYNCED_KEY)).toBe(hashText(f.writes[0]!.save));
  });

  it('does nothing on flush when nothing is dirty', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    save(store);
    await new CloudSaver(f.doc, store).flush();
    expect(f.writes).toHaveLength(0);
  });

  it('does not write again when the save has not changed', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const saver = new CloudSaver(f.doc, store);
    save(store);
    saver.markDirty();
    await saver.flush();
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(1);
  });

  it('never has two writes in flight; a flush during a write runs after it', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const saver = new CloudSaver(f.doc, store);
    save(store);
    saver.markDirty();
    f.hold();
    const first = saver.flush();
    save(store);
    saver.markDirty();
    const second = saver.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.maxInFlight).toBe(1);
    f.release();
    await first;
    f.release();
    await second;
    expect(f.maxInFlight).toBe(1);
    expect(f.writes.map((w) => w.summary.level)).toEqual([1, 2]);
  });

  it('retries once after 5 s when the cloud is unavailable, then waits for the next change', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const onFail = vi.fn();
    const saver = new CloudSaver(f.doc, store, { onFail });
    save(store);
    f.fail('unavailable', 'unavailable');
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(f.writes).toHaveLength(0); // the retry failed too
    await vi.advanceTimersByTimeAsync(120_000);
    expect(f.writes).toHaveLength(0);
    expect(onFail).not.toHaveBeenCalled();
    save(store);
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(1);
  });

  it('a retry that works is enough', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const saver = new CloudSaver(f.doc, store);
    save(store);
    f.fail('unavailable');
    saver.markDirty();
    await saver.flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(f.writes).toHaveLength(1);
  });

  it('turns itself off on invalid_argument and reports it once', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const onFail = vi.fn();
    const saver = new CloudSaver(f.doc, store, { onFail });
    save(store);
    f.fail('invalid_argument');
    saver.markDirty();
    await saver.flush();
    save(store);
    saver.markDirty();
    await saver.flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(f.writes).toHaveLength(0);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('invalid_argument');
    expect(saver.failed).toBe(true);
  });

  it('turns itself off on quota and unknown codes too', async () => {
    for (const code of ['resource_exhausted', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'weird']) {
      const f = fakeDoc();
      const store = memoryStore();
      const onFail = vi.fn();
      const saver = new CloudSaver(f.doc, store, { onFail });
      save(store);
      f.fail(code);
      saver.markDirty();
      await saver.flush();
      expect(onFail).toHaveBeenCalledWith(code);
      expect(saver.failed).toBe(true);
    }
  });

  it('skips a bundle that is too large and says so once', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const onFail = vi.fn();
    const saver = new CloudSaver(f.doc, store, { onFail });
    save(store);
    store.setItem(GATE_RUN_KEY, 'x'.repeat(260_000));
    saver.markDirty();
    await saver.flush();
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(0);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('too_large');
  });

  it('can start paused and be enabled later', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    const saver = new CloudSaver(f.doc, store, { paused: true });
    save(store);
    saver.markDirty();
    await saver.flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(f.writes).toHaveLength(0);
    saver.resume();
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(1);
  });

  it('does not resend the save the cloud already holds', async () => {
    const f = fakeDoc();
    const store = memoryStore();
    save(store);
    const held = store.getItem(store.getItem(SAVE_KEYS.latest)!)!;
    const saver = new CloudSaver(f.doc, store, { syncedHash: hashText(held) });
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(0);
    save(store);
    saver.markDirty();
    await saver.flush();
    expect(f.writes).toHaveLength(1);
  });
});
