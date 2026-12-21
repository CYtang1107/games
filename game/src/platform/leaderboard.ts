/**
 * The Weekly Climb board, kept in the artifact's db: one document per player, `climb/<userId>`
 * = { week, floor, ms, name, at }. The db and user namespaces come in as parameters (see
 * claude.ts connectBoard), so tests pass fakes. Expected db rules:
 *   { path: "climb", read: "view", write: "owner" }
 *   { path: "climb/{self}", read: "view", write: "interact" }
 * Everything read is untrusted: rows are checked and clamped here, and shown only as Phaser text.
 */
import { MAX_FLOOR, isBetter, weekId } from '../core/weekly';

export interface BoardSnap { id?: string; exists: boolean; data(): unknown }
export interface BoardDoc { get(): Promise<BoardSnap>; set(body: object): Promise<unknown> }
export interface BoardQuery {
  where(field: string, op: string, value: unknown): BoardQuery;
  orderBy(field: string, dir?: 'asc' | 'desc'): BoardQuery;
  limit(n: number): BoardQuery;
  get(): Promise<{ docs: BoardSnap[] }>;
}
export interface BoardDb { doc(path: string): BoardDoc; collection(path: string): BoardQuery }
export interface BoardUser {
  id?(): Promise<string | null>;
  me?(): Promise<{ id: string | null; name?: string }>;
}
export interface BoardHost { db: BoardDb; user: BoardUser }

export interface BoardRow { name: string; floor: number; ms: number; self: boolean }
export type BoardView = { status: 'ok'; rows: BoardRow[]; mine: BoardRow | null; rank: number | null } | { status: 'offline' };
export type SubmitOutcome = 'posted' | 'kept' | 'offline';

export const TOP = 10;
const NAME_MAX = 12;
const TIMEOUT_MS = 10_000;

/** Letters people can read: no control or bidi-override characters. */
const clean = (s: string): string => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '');

/** A db row for `week` as { name, floor, ms }, or null when it is malformed or from another week. */
export function cleanRow(raw: unknown, week: string): { name: string; floor: number; ms: number } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.week !== week || typeof r.floor !== 'number' || !Number.isFinite(r.floor)) return null;
  if (typeof r.ms !== 'number' || !Number.isFinite(r.ms) || r.ms < 0 || typeof r.name !== 'string') return null;
  const floor = Math.min(MAX_FLOOR, Math.max(0, Math.floor(r.floor)));
  const name = clean(r.name).trim().slice(0, NAME_MAX);
  if (!floor || !name) return null;
  return { name, floor, ms: Math.round(r.ms) };
}

/** "Climber" and the last four hex digits of a hash of the user id: the same every time, never the id itself. */
export function anonName(userId: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < userId.length; i++) h = Math.imul(h ^ userId.charCodeAt(i), 0x01000193) >>> 0;
  return 'Climber' + h.toString(16).toUpperCase().padStart(8, '0').slice(-4);
}

/** The name saved with a score: the profile's first word cut to 12 characters, or the anonymous tag. */
export function boardName(profileName: string, show: boolean, userId: string): string {
  const first = clean(profileName).trim().split(/\s+/)[0]?.slice(0, NAME_MAX) ?? '';
  return show && first ? first : anonName(userId);
}

function limited<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((r) => { timer = setTimeout(() => r(null), ms); });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

/** The signed-in player's id and profile name, or null when signed out. */
async function whoAmI(user: BoardUser): Promise<{ id: string; name: string } | null> {
  const me = typeof user.me === 'function' ? await user.me() : null;
  const id = typeof user.id === 'function' ? await user.id() : me?.id;
  if (typeof id !== 'string' || !id) return null;
  return { id, name: typeof me?.name === 'string' ? me.name : '' };
}

const better = (a: { floor: number; ms: number }, b: { floor: number; ms: number }) => b.floor - a.floor || a.ms - b.ms;

/** This week's top ten and the player's own line. Reads once; never writes. Offline on any failure or after the time limit. */
export async function loadBoard(host: BoardHost | null, week: string, timeoutMs = TIMEOUT_MS): Promise<BoardView> {
  if (!host) return { status: 'offline' };
  try {
    const view = await limited((async (): Promise<BoardView> => {
      const me = await whoAmI(host.user);
      if (!me) return { status: 'offline' };
      const base = () => host.db.collection('climb').where('week', '==', week);
      let got: { docs: BoardSnap[] };
      try {
        got = await base().orderBy('floor', 'desc').orderBy('ms', 'asc').limit(TOP).get();
      } catch {
        // No ordering on two fields: order by floor, fetch a few more, and sort ties here.
        got = await base().orderBy('floor', 'desc').limit(TOP * 2).get();
      }
      const own = await host.db.doc(`climb/${me.id}`).get();
      const rows: BoardRow[] = [];
      for (const snap of got.docs ?? []) {
        const row = cleanRow(snap.data(), week);
        if (row) rows.push({ ...row, self: snap.id === me.id });
      }
      rows.sort(better);
      const top = rows.slice(0, TOP);
      const mineRow = own.exists ? cleanRow(own.data(), week) : null;
      const mine = mineRow ? { ...mineRow, self: true } : null;
      const at = top.findIndex((r) => r.self);
      return { status: 'ok', rows: top, mine, rank: at >= 0 ? at + 1 : null };
    })(), timeoutMs);
    return view ?? { status: 'offline' };
  } catch {
    return { status: 'offline' };
  }
}

/**
 * Posts a finished climb when it beats the player's stored score for the week (or the stored one
 * is from an earlier week). Never writes a worse run, a run that cleared nothing, or a run from a week
 * that is over (it began before the Monday reset).
 */
export async function submitClimb(
  host: BoardHost | null, score: { week: string; floor: number; ms: number }, showName: boolean, now = Date.now(), timeoutMs = TIMEOUT_MS,
): Promise<SubmitOutcome> {
  if (score.floor <= 0 || score.week !== weekId(now)) return 'kept';
  if (!host) return 'offline';
  try {
    const out = await limited((async (): Promise<SubmitOutcome> => {
      const me = await whoAmI(host.user);
      if (!me) return 'offline';
      const ref = host.db.doc(`climb/${me.id}`);
      const snap = await ref.get();
      const stored = snap.exists ? cleanRow(snap.data(), score.week) : null;
      const floor = Math.min(MAX_FLOOR, score.floor), ms = Math.max(0, Math.round(score.ms));
      if (!isBetter({ floor, ms }, stored)) return 'kept';
      await ref.set({ week: score.week, floor, ms, name: boardName(me.name, showName, me.id), at: now });
      return 'posted';
    })(), timeoutMs);
    return out ?? 'offline';
  } catch {
    return 'offline';
  }
}
