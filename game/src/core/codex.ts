/**
 * The Hunter's Codex: what the player has found, by section, worked out from the save. Only what the
 * save cannot prove is stored (in `codex`): kills per monster, shades ever bound, sets ever owned,
 * and the milestones paid. Bosses, regions and shrines come from the boss record and the world.
 */
import { BOSS_SETS, setOf } from '../data/bossSets';
import { MONSTERS } from '../data/monsters';
import { REGION_IDS } from '../world/regions';
import { ASH_SHRINES, COAST_SHRINES, HOME_SHRINES } from '../world/shrines';
import { BOSS_IDS } from './bosses';
import type { GameState } from './types';

export interface CodexRecord {
  /** Kills per (non-boss) monster id. */
  kills: Record<string, number>;
  /** Monster ids ever bound as shades. */
  bound: string[];
  /** Boss set ids of which any piece was ever owned. */
  sets: string[];
  /** Milestones already paid, as percentages. */
  paid: number[];
}

export const CODEX_SECTIONS = ['monsters', 'bosses', 'shades', 'sets', 'regions', 'shrines'] as const;
export type CodexSection = (typeof CODEX_SECTIONS)[number];

const MONSTER_IDS: readonly string[] = MONSTERS.filter((m) => !m.boss).map((m) => m.id);
const IDS: Record<CodexSection, readonly string[]> = {
  monsters: MONSTER_IDS,
  bosses: BOSS_IDS,
  shades: MONSTER_IDS,
  sets: BOSS_SETS.map((b) => b.id),
  regions: REGION_IDS,
  shrines: [...HOME_SHRINES, ...ASH_SHRINES, ...COAST_SHRINES].map((s) => s.id),
};

/** The ids of a section's entries, in the order the Codex shows them. */
export const sectionIds = (section: CodexSection): readonly string[] => IDS[section];

export const CODEX_MILESTONES = [25, 50, 75, 100] as const;
const PAY: Record<number, number> = { 25: 300, 50: 600, 75: 1000, 100: 1500 };
/** Essence for reaching a milestone (a share of all entries found), paid once. */
export const codexPay = (pct: number): number => PAY[pct] ?? 0;

export const newCodex = (): CodexRecord => ({ kills: {}, bound: [], sets: [], paid: [] });

export interface CodexEntry { id: string; found: boolean; kills?: number }

function isFound(s: Readonly<GameState>, section: CodexSection, id: string): boolean {
  const c = s.codex;
  switch (section) {
    case 'monsters': return (c?.kills[id] ?? 0) > 0;
    case 'bosses': return (s.bossRecord?.[id]?.kills ?? 0) > 0;
    case 'shades': return c?.bound.includes(id) ?? false;
    case 'sets': return c?.sets.includes(id) ?? false;
    case 'regions': return id === 'home' || s.world.visited.includes(id);
    case 'shrines': return s.world.shrines.includes(id);
  }
}

/** Every entry of every section, found or not; monsters carry their kill count. */
export function codexEntries(s: Readonly<GameState>): Record<CodexSection, CodexEntry[]> {
  const out = {} as Record<CodexSection, CodexEntry[]>;
  for (const section of CODEX_SECTIONS) {
    out[section] = IDS[section].map((id) => ({
      id, found: isFound(s, section, id), ...(section === 'monsters' ? { kills: s.codex?.kills[id] ?? 0 } : {}),
    }));
  }
  return out;
}

export interface CodexProgress { found: number; total: number; sections: Record<CodexSection, { found: number; total: number }> }

export function codexProgress(s: Readonly<GameState>): CodexProgress {
  const sections = {} as CodexProgress['sections'];
  let found = 0, total = 0;
  for (const section of CODEX_SECTIONS) {
    const n = IDS[section].filter((id) => isFound(s, section, id)).length;
    sections[section] = { found: n, total: IDS[section].length };
    found += n;
    total += IDS[section].length;
  }
  return { found, total, sections };
}

/** The milestones reached and not yet paid, lowest first. */
export function codexMilestonesDue(s: Readonly<GameState>): number[] {
  const { found, total } = codexProgress(s);
  const paid = s.codex?.paid ?? [];
  return CODEX_MILESTONES.filter((m) => found * 100 >= m * total && !paid.includes(m));
}

export const codexComplete = (s: Readonly<GameState>): boolean => {
  const p = codexProgress(s);
  return p.found === p.total;
};

/** A kill of `monsterId` (bosses are counted by the boss record, not here). */
export function noteKill(c: CodexRecord, monsterId: string): void {
  if (MONSTER_IDS.includes(monsterId)) c.kills[monsterId] = (c.kills[monsterId] ?? 0) + 1;
}

export function noteBound(c: CodexRecord, monsterId: string): void {
  if (MONSTER_IDS.includes(monsterId) && !c.bound.includes(monsterId)) c.bound.push(monsterId);
}

/** Every set with a piece in the inventory (equipped gear is in it too). Returns true when one is new. */
export function noteSets(c: CodexRecord, gear: readonly { baseId: string }[]): boolean {
  let added = false;
  for (const g of gear) {
    const set = setOf(g.baseId);
    if (set && !c.sets.includes(set)) {
      c.sets.push(set);
      added = true;
    }
  }
  return added;
}

/**
 * The codex an older save (version 13) starts with: shades from the roster, sets from the gear held,
 * and a kill count of 0 for every monster, or 1 for a monster the player has a shade of.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function backfillCodex(s: any): CodexRecord {
  const c = newCodex();
  const roster: unknown[] = Array.isArray(s?.companions) ? s.companions : [];
  for (const x of roster) if (x && typeof x === 'object') noteBound(c, String((x as { monsterId?: unknown }).monsterId));
  const gear: unknown[] = Array.isArray(s?.inventory?.gear) ? s.inventory.gear : [];
  noteSets(c, gear.filter((g): g is { baseId: string } => !!g && typeof (g as { baseId?: unknown }).baseId === 'string'));
  for (const id of MONSTER_IDS) c.kills[id] = c.bound.includes(id) ? 1 : 0;
  return c;
}

const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/**
 * A saved codex with unknown ids dropped (and duplicates merged), or null when it is malformed:
 * counts must be whole numbers 0 or more, and `paid` a set of the four milestones.
 */
export function cleanCodex(v: unknown): { codex: CodexRecord; dropped: number } | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const r = v as Record<string, unknown>;
  const kills = r.kills;
  if (!kills || typeof kills !== 'object' || Array.isArray(kills)) return null;
  if (!isStrList(r.bound) || !isStrList(r.sets) || !Array.isArray(r.paid)) return null;
  const paid = r.paid as unknown[];
  if (!paid.every((m) => (CODEX_MILESTONES as readonly unknown[]).includes(m)) || new Set(paid).size !== paid.length) return null;
  let dropped = 0;
  const out = newCodex();
  for (const [id, n] of Object.entries(kills as Record<string, unknown>)) {
    if (!Number.isInteger(n) || (n as number) < 0) return null;
    if (MONSTER_IDS.includes(id)) out.kills[id] = n as number;
    else dropped++;
  }
  for (const [list, known, into] of [[r.bound, IDS.shades, out.bound], [r.sets, IDS.sets, out.sets]] as const) {
    for (const id of list) {
      if (!known.includes(id)) dropped++;
      else if (!into.includes(id)) into.push(id);
    }
  }
  out.paid = [...(paid as number[])];
  return { codex: out, dropped };
}
