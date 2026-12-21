import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anonName, boardName, cleanRow, loadBoard, submitClimb, type BoardHost } from '../../src/platform/leaderboard';

const WEEK = '2026-W52';
const NOW = Date.parse('2026-12-21T12:00:00Z');

/** A fake db: documents by path, and a log of what the page asked for. */
function fakeHost(docs: Record<string, unknown>, opts: { id?: string | null; name?: string; twoOrders?: boolean; fail?: boolean; hang?: boolean } = {}) {
  const log: string[] = [];
  const writes: [string, object][] = [];
  const snap = (path: string) => ({ id: path.split('/').pop()!, exists: path in docs, data: () => Object.freeze({ ...(docs[path] as object) }) });
  const never = new Promise<never>(() => undefined);
  const host: BoardHost = {
    user: {
      id: async () => (opts.id === undefined ? 'user_abc123' : opts.id),
      me: async () => ({ id: opts.id === undefined ? 'user_abc123' : opts.id, name: opts.name ?? 'Ada Lovelace' }),
    },
    db: {
      doc: (path) => ({
        get: async () => {
          log.push(`get ${path}`);
          if (opts.hang) return never;
          if (opts.fail) throw { code: 'unavailable' };
          return snap(path);
        },
        set: async (body) => {
          log.push(`set ${path}`);
          writes.push([path, body]);
          docs[path] = body;
        },
      }),
      collection: (path) => {
        const q: string[] = [];
        let orders = 0;
        const query = {
          where: (f: string, op: string, v: unknown) => (q.push(`where ${f} ${op} ${v}`), query),
          orderBy: (f: string, dir?: string) => {
            if (++orders > 1 && opts.twoOrders === false) throw { code: 'invalid_argument' };
            q.push(`orderBy ${f} ${dir ?? 'asc'}`);
            return query;
          },
          limit: (n: number) => (q.push(`limit ${n}`), query),
          get: async () => {
            log.push(`query ${path} ${q.join(', ')}`);
            if (opts.hang) return never;
            if (opts.fail) throw { code: 'unavailable' };
            const rows = Object.keys(docs).filter((p) => p.startsWith(path + '/')).map(snap);
            return { docs: rows };
          },
        };
        return query;
      },
    },
  };
  return { host, log, writes, docs };
}

describe('rows from the db', () => {
  it('drop malformed rows and clamp the floor', () => {
    expect(cleanRow({ week: WEEK, floor: 12, ms: 300_000, name: 'Ada', at: 1 }, WEEK)).toEqual({ name: 'Ada', floor: 12, ms: 300_000 });
    expect(cleanRow({ week: WEEK, floor: 5000, ms: 1, name: 'Big' }, WEEK)!.floor).toBe(999);
    expect(cleanRow({ week: WEEK, floor: 3.7, ms: 1, name: 'Odd' }, WEEK)!.floor).toBe(3);
    expect(cleanRow({ week: WEEK, floor: 3, ms: 1, name: '  a very long name indeed  ' }, WEEK)!.name).toBe('a very long ');
    expect(cleanRow({ week: WEEK, floor: 3, ms: 1, name: 'bad\u0000\u202ename' }, WEEK)!.name).toBe('badname');
    for (const bad of [
      null, 'row', [], { week: '2026-W51', floor: 3, ms: 1, name: 'Old' }, { week: WEEK, floor: '3', ms: 1, name: 'S' },
      { week: WEEK, floor: Number.NaN, ms: 1, name: 'N' }, { week: WEEK, floor: 3, ms: -1, name: 'T' },
      { week: WEEK, floor: 3, ms: Infinity, name: 'T' }, { week: WEEK, floor: 3, ms: 1, name: 7 }, { week: WEEK, floor: 3, ms: 1, name: '   ' },
      { week: WEEK, floor: 0, ms: 1, name: 'Zero' },
    ]) expect(cleanRow(bad, WEEK)).toBeNull();
  });
});

describe('the name on the board', () => {
  it('is the first word of the profile name, at most 12 characters', () => {
    expect(boardName('Ada Lovelace', true, 'u1')).toBe('Ada');
    expect(boardName('Bartholomew-Maximilian Smith', true, 'u1')).toBe('Bartholomew-');
    expect(boardName('  Lin  ', true, 'u1')).toBe('Lin');
  });

  it('is an anonymous Climber tag when hidden or empty', () => {
    expect(anonName('user_abc123')).toMatch(/^Climber[0-9A-F]{4}$/);
    expect(anonName('user_abc123')).toBe(anonName('user_abc123'));
    expect(anonName('user_abc124')).not.toBe(anonName('user_abc123'));
    expect(boardName('Ada Lovelace', false, 'user_abc123')).toBe(anonName('user_abc123'));
    expect(boardName('', true, 'user_abc123')).toBe(anonName('user_abc123'));
  });
});

describe('submitting a climb', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); });
  afterEach(() => { vi.useRealTimers(); });

  it('leaves the board alone for a run from a week that is over', async () => {
    const { host, log } = fakeHost({});
    expect(await submitClimb(host, { week: '2026-W51', floor: 9, ms: 1_000 }, true)).toBe('kept');
    expect(await submitClimb(host, { week: WEEK, floor: 9, ms: 1_000 }, true, Date.parse('2026-12-28T00:00:01Z'))).toBe('kept');
    expect(log).toEqual([]);
  });

  it('writes the first score of the week to climb/<id>', async () => {
    const { host, writes } = fakeHost({});
    expect(await submitClimb(host, { week: WEEK, floor: 4, ms: 80_000 }, true, NOW + 1234)).toBe('posted');
    expect(writes).toEqual([['climb/user_abc123', { week: WEEK, floor: 4, ms: 80_000, name: 'Ada', at: NOW + 1234 }]]);
  });

  it('writes only when better than what is stored', async () => {
    const { host, writes } = fakeHost({ 'climb/user_abc123': { week: WEEK, floor: 4, ms: 80_000, name: 'Ada', at: 1 } });
    expect(await submitClimb(host, { week: WEEK, floor: 3, ms: 10_000 }, true)).toBe('kept');
    expect(await submitClimb(host, { week: WEEK, floor: 4, ms: 80_000 }, true)).toBe('kept');
    expect(writes).toEqual([]);
    expect(await submitClimb(host, { week: WEEK, floor: 4, ms: 70_000 }, true)).toBe('posted');
    expect(writes.length).toBe(1);
  });

  it('overwrites last week, and hides the name when asked', async () => {
    const { host, writes } = fakeHost({ 'climb/user_abc123': { week: '2026-W51', floor: 30, ms: 1, name: 'Ada', at: 1 } });
    expect(await submitClimb(host, { week: WEEK, floor: 1, ms: 5_000 }, false, NOW + 9)).toBe('posted');
    expect(writes[0]![1]).toEqual({ week: WEEK, floor: 1, ms: 5_000, name: anonName('user_abc123'), at: NOW + 9 });
  });

  it('never writes a run that cleared nothing', async () => {
    const { host, log } = fakeHost({});
    expect(await submitClimb(host, { week: WEEK, floor: 0, ms: 5_000 }, true)).toBe('kept');
    expect(log).toEqual([]);
  });

  it('is offline with no host, no user, or a failing db', async () => {
    expect(await submitClimb(null, { week: WEEK, floor: 2, ms: 1 }, true)).toBe('offline');
    expect(await submitClimb(fakeHost({}, { id: null }).host, { week: WEEK, floor: 2, ms: 1 }, true)).toBe('offline');
    expect(await submitClimb(fakeHost({}, { fail: true }).host, { week: WEEK, floor: 2, ms: 1 }, true)).toBe('offline');
  });
});

describe('loading the board', () => {
  const rows = {
    'climb/a': { week: WEEK, floor: 12, ms: 300_000, name: 'Ann', at: 1 },
    'climb/b': { week: WEEK, floor: 12, ms: 200_000, name: 'Bo', at: 1 },
    'climb/c': { week: WEEK, floor: 30, ms: 900_000, name: 'Cy', at: 1 },
    'climb/user_abc123': { week: WEEK, floor: 5, ms: 60_000, name: 'Ada', at: 1 },
    'climb/junk': { week: WEEK, floor: 'lots', ms: 1, name: 'X' },
    'climb/old': { week: '2026-W51', floor: 99, ms: 1, name: 'Old' },
  };

  it('asks for this week, floor down then time up, ten rows, and reads the player own document', async () => {
    const { host, log } = fakeHost({ ...rows });
    const view = await loadBoard(host, WEEK);
    expect(log).toEqual([
      `query climb where week == ${WEEK}, orderBy floor desc, orderBy ms asc, limit 10`,
      'get climb/user_abc123',
    ]);
    expect(view.status).toBe('ok');
    if (view.status !== 'ok') return;
    expect(view.rows.map((r) => [r.name, r.floor, r.ms, r.self])).toEqual([
      ['Cy', 30, 900_000, false], ['Bo', 12, 200_000, false], ['Ann', 12, 300_000, false], ['Ada', 5, 60_000, true],
    ]);
    expect(view.rank).toBe(4);
    expect(view.mine).toEqual({ name: 'Ada', floor: 5, ms: 60_000, self: true });
  });

  it('sorts ties in code when the db cannot order on two fields', async () => {
    const { host, log } = fakeHost({ ...rows }, { twoOrders: false });
    const view = await loadBoard(host, WEEK);
    expect(log[0]).toBe(`query climb where week == ${WEEK}, orderBy floor desc, limit 20`);
    if (view.status !== 'ok') throw new Error('offline');
    expect(view.rows.map((r) => r.name)).toEqual(['Cy', 'Bo', 'Ann', 'Ada']);
  });

  it('shows the player own line outside the top ten with no rank', async () => {
    const many: Record<string, unknown> = {};
    for (let i = 0; i < 10; i++) many[`climb/p${i}`] = { week: WEEK, floor: 20 + i, ms: 1000, name: `P${i}`, at: 1 };
    // The fake returns everything; the board keeps only ten.
    const { host } = fakeHost({ ...many, 'climb/user_abc123': { week: WEEK, floor: 2, ms: 9000, name: 'Ada', at: 1 } });
    const view = await loadBoard(host, WEEK);
    if (view.status !== 'ok') throw new Error('offline');
    expect(view.rows.length).toBe(10);
    expect(view.rows.some((r) => r.self)).toBe(false);
    expect(view.rank).toBeNull();
    expect(view.mine).toMatchObject({ floor: 2, self: true });
  });

  it('has no own line when the player has not climbed this week', async () => {
    const { host } = fakeHost({ 'climb/user_abc123': { week: '2026-W51', floor: 9, ms: 1, name: 'Ada', at: 1 } });
    const view = await loadBoard(host, WEEK);
    expect(view).toEqual({ status: 'ok', rows: [], mine: null, rank: null });
  });

  it('is offline with no host, when signed out, on errors, and after the time limit', async () => {
    expect(await loadBoard(null, WEEK)).toEqual({ status: 'offline' });
    expect(await loadBoard(fakeHost({}, { id: null }).host, WEEK)).toEqual({ status: 'offline' });
    expect(await loadBoard(fakeHost({}, { fail: true }).host, WEEK)).toEqual({ status: 'offline' });
    expect(await loadBoard(fakeHost({}, { hang: true }).host, WEEK, 30)).toEqual({ status: 'offline' });
  });

  it('never writes while loading', async () => {
    const { host, writes } = fakeHost({ ...rows });
    await loadBoard(host, WEEK);
    expect(writes).toEqual([]);
  });
});
