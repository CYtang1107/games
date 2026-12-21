/**
 * The only file that touches `window.claude`, the host API a claude.ai artifact page gets.
 * Everywhere else, and on any other host, the game sees no account and plays offline.
 */
import type { BoardHost } from './leaderboard';

/** The player's private save document. */
export interface CloudDoc {
  /** Resolves the stored body, null when there is none; rejects { code } on failure, code 'stale' when only cache answered. */
  read(): Promise<unknown | null>;
  write(body: object): Promise<void>;
}

export interface Account {
  /** Shown only to the player, never stored. '' when unknown. */
  name: string;
  doc: CloudDoc;
}

interface Snapshot {
  exists: boolean;
  data(): unknown;
  metadata?: { fromCache?: boolean };
}
interface DocRef {
  get(): Promise<Snapshot>;
  set(body: object): Promise<unknown>;
}
interface UserNs {
  me(): Promise<{ id: string | null; name?: string }>;
}
interface DbNs {
  doc(path: string): DocRef;
}
interface ClaudeHost {
  use(name: string): Promise<unknown>;
}

const host = (): ClaudeHost | undefined => {
  const c = (globalThis as { claude?: ClaudeHost }).claude;
  return c && typeof c.use === 'function' ? c : undefined;
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** `{ code }` from a host rejection, 'unknown' when it has none. */
export function errorCode(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code ? code : 'unknown';
}

/** The signed-in player and their private save document, or null (offline, signed out, not allowed). Never rejects. */
export async function connectAccount(timeoutMs = 10_000): Promise<Account | null> {
  try {
    let c = host();
    for (let waited = 0; !c && waited < 2000; waited += 100) {
      await sleep(100);
      c = host();
    }
    if (!c) return null;
    const both = Promise.all([c.use('user'), c.use('db')]);
    const timeout = sleep(timeoutMs).then(() => null);
    const got = await Promise.race([both, timeout]);
    if (!got) return null;
    const [user, db] = got as [UserNs | null, DbNs | null];
    if (!user || !db) return null;
    const me = await user.me();
    if (!me || typeof me.id !== 'string' || !me.id) return null;
    const ref = db.doc(`data/users/${me.id}/save`);
    const doc: CloudDoc = {
      async read() {
        const snap = await ref.get();
        if (!snap.exists) {
          if (snap.metadata?.fromCache) throw { code: 'stale', message: 'Only cached data answered.' };
          return null;
        }
        return snap.data() ?? null;
      },
      async write(body) {
        await ref.set(body);
      },
    };
    return { name: typeof me.name === 'string' ? me.name : '', doc };
  } catch {
    return null;
  }
}

/**
 * The db and user namespaces for the Weekly Climb board (see leaderboard.ts), or null: offline,
 * not on claude.ai, signed out, or not allowed. Never rejects.
 */
export async function connectBoard(timeoutMs = 10_000): Promise<BoardHost | null> {
  try {
    let c = host();
    for (let waited = 0; !c && waited < 2000; waited += 100) {
      await sleep(100);
      c = host();
    }
    if (!c) return null;
    const got = await Promise.race([Promise.all([c.use('user'), c.use('db')]), sleep(timeoutMs).then(() => null)]);
    if (!got) return null;
    const [user, db] = got as [BoardHost['user'] | null, BoardHost['db'] | null];
    if (!user || !db || typeof db.doc !== 'function' || typeof db.collection !== 'function') return null;
    return { user, db };
  } catch {
    return null;
  }
}

/** Asks Claude for JSON. Rejects { code, message }: 'not_granted', 'rate_limited', or others. */
export interface Sampler {
  json(input: string, signal: AbortSignal): Promise<unknown>;
}
interface SampleNs {
  json(input: string, opts: { signal?: AbortSignal; modelTier?: 'quick' | 'default' | 'complex'; cache?: boolean }): Promise<unknown>;
}

let ai: Promise<Sampler | null> | null = null;

/**
 * The page's way to ask Claude (the 'sample' capability), or null: offline, not on claude.ai, or not granted.
 * Asked once per visit and never rejects. Calls use the quick model tier.
 */
export function connectAi(timeoutMs = 15_000): Promise<Sampler | null> {
  ai ??= (async () => {
    try {
      let c = host();
      for (let waited = 0; !c && waited < 2000; waited += 100) {
        await sleep(100);
        c = host();
      }
      if (!c) return null;
      const got = (await Promise.race([c.use('sample'), sleep(timeoutMs).then(() => null)])) as SampleNs | null;
      if (!got || typeof got.json !== 'function') return null;
      return { json: (input: string, signal: AbortSignal) => got.json(input, { signal, modelTier: 'quick' }) };
    } catch {
      return null;
    }
  })();
  return ai;
}
