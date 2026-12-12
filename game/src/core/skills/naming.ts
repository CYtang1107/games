import type { Skill } from '../types';

/** A name Claude wrote for a skill, with what it does and why the player earned it. */
export interface Naming { name: string; description: string; why: string }

export const NAME_MAX = 24;
export const TEXT_MAX = 90;

/** Control, format, private-use and unassigned characters, and anything that looks like markup. */
const BAD = /[\p{C}<>{}[\]`\\]/u;

function textProblem(x: unknown, max: number): string | null {
  if (typeof x !== 'string') return 'not text';
  if (x !== x.trim()) return 'untrimmed';
  const n = [...x].length;
  if (n < 1 || n > max) return 'length';
  if (BAD.test(x)) return 'characters';
  return null;
}

/** Why this naming cannot be used for skill `skillId` among `skills`, or null when it can. */
export function namingProblem(n: Naming, skills: readonly Skill[], skillId: string): string | null {
  if (!n || typeof n !== 'object') return 'not an object';
  const problem = textProblem(n.name, NAME_MAX) ?? textProblem(n.description, TEXT_MAX) ?? textProblem(n.why, TEXT_MAX);
  if (problem) return problem;
  const lower = n.name.toLowerCase();
  if (skills.some((s) => s.id !== skillId && s.name.toLowerCase() === lower)) return 'name taken';
  return null;
}
