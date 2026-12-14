import { CALLINGS, rankIndex, type Calling, type Rank, type SkillElement, type TagId } from './types';

/**
 * Class paths: chosen once the player reaches rank C, and stronger at B, A and S.
 * Pure rules; GameCore saves the choice and the scenes apply the bonuses.
 */
export { CALLINGS, type Calling };

/** The rank that opens the choice. */
export const CALLING_RANK: Rank = 'C';
/** Changing an existing path costs this much Essence (the first choice is free). */
export const CALLING_CHANGE_COST = 5000;

/** The hero's ring and the path's ink in the UI. */
export const CALLING_COLORS: Record<Calling, number> = { warden: 0x7fb8ff, hunter: 0x8fe36b, arcanist: 0xc98bff };

export interface CallingBonus {
  /** Extra share of damage cut while guarding (added to the set bonus, capped with it). */
  guardBlock: number;
  /** Share of max HP healed by a perfect parry. */
  parryHeal: number;
  /** Extra max HP per VIT point (the base is 10). */
  hpPerVit: number;
  /** Attack bonus while holding a bow or dagger. */
  rangedPower: number;
  /** Multiplier on the roll cooldown. */
  rollCooldown: number;
  /** Multiplier on the bow's auto-aim and shot range. */
  aimRange: number;
  /** Multiplier on skill cooldowns. */
  skillCooldown: number;
  /** Skill damage bonus. */
  skillPower: number;
  /** Further skill damage bonus for skills with an element. */
  elementPower: number;
}

export const NO_BONUS: Readonly<CallingBonus> = {
  guardBlock: 0, parryHeal: 0, hpPerVit: 0, rangedPower: 0, rollCooldown: 1, aimRange: 1, skillCooldown: 1, skillPower: 0, elementPower: 0,
};

/** Values at ranks C, B, A and S. */
const TABLE: Record<Calling, Partial<Record<keyof CallingBonus, readonly [number, number, number, number]>>> = {
  warden: { guardBlock: [0.15, 0.2, 0.25, 0.3], parryHeal: [0.05, 0.07, 0.09, 0.12], hpPerVit: [2, 3, 4, 5] },
  hunter: { rangedPower: [0.15, 0.2, 0.25, 0.3], rollCooldown: [0.85, 0.8, 0.75, 0.7], aimRange: [1.25, 1.35, 1.45, 1.6] },
  arcanist: { skillCooldown: [0.85, 0.82, 0.79, 0.75], skillPower: [0.15, 0.2, 0.25, 0.3], elementPower: [0.1, 0.15, 0.2, 0.25] },
};

/** 0 below rank C, then 1 (C) to 4 (S). */
export const callingTier = (rank: Rank): number => Math.max(0, rankIndex(rank) - rankIndex(CALLING_RANK) + 1);

export function callingBonus(calling: Calling | undefined, rank: Rank): CallingBonus {
  const tier = callingTier(rank);
  const out: CallingBonus = { ...NO_BONUS };
  if (!calling || tier === 0) return out;
  for (const [key, values] of Object.entries(TABLE[calling])) out[key as keyof CallingBonus] = values![tier - 1]!;
  return out;
}

/** The weapons the Hunter's power applies to. */
export const RANGED_KINDS: readonly string[] = ['bow', 'dagger'];

/** A skill's damage and cooldown with the path's bonuses. Other fields are kept. */
export function empowerPlan<T extends { damage: number; cooldownMs: number }>(plan: T, element: SkillElement, b: Readonly<CallingBonus>): T {
  const power = 1 + b.skillPower + (element !== 'none' ? b.elementPower : 0);
  return { ...plan, damage: Math.round(plan.damage * power), cooldownMs: Math.round(plan.cooldownMs * b.skillCooldown) };
}

/** Behaviour tags each path reads; the Arcanist reads skill uses instead. */
const PATH_TAGS: Record<Exclude<Calling, 'arcanist'>, readonly TagId[]> = {
  warden: ['guard', 'endurance', 'sword', 'axe', 'hammer'],
  hunter: ['bow', 'dagger', 'evasion', 'stealth', 'precision'],
};

export function callingScores(tags: Readonly<Record<TagId, number>>, skills: readonly { uses: number }[]): Record<Calling, number> {
  const sum = (ids: readonly TagId[]) => ids.reduce((a, id) => a + (tags[id] ?? 0), 0);
  return { warden: sum(PATH_TAGS.warden), hunter: sum(PATH_TAGS.hunter), arcanist: skills.reduce((a, k) => a + k.uses, 0) };
}

/** The path that fits how the player has played (ties go to the earlier path). */
export function recommendCalling(tags: Readonly<Record<TagId, number>>, skills: readonly { uses: number }[]): Calling {
  const s = callingScores(tags, skills);
  return CALLINGS.reduce((best, c) => (s[c] > s[best] ? c : best), CALLINGS[0]);
}

/** Essence needed to take a path: free with none yet, CALLING_CHANGE_COST to change. */
export const callingCost = (current: Calling | undefined): number => (current ? CALLING_CHANGE_COST : 0);

export type CallingEffect = 'guard' | 'parry' | 'vit' | 'ranged' | 'roll' | 'aim' | 'cooldown' | 'power' | 'element';

/** The path's three bonuses at a rank, as whole numbers for the UI (percent, or HP per VIT). */
export function callingEffects(c: Calling, rank: Rank): { key: CallingEffect; n: number }[] {
  const b = callingBonus(c, rank);
  const pct = (v: number) => Math.round(v * 100);
  if (c === 'warden') return [{ key: 'guard', n: pct(b.guardBlock) }, { key: 'parry', n: pct(b.parryHeal) }, { key: 'vit', n: b.hpPerVit }];
  if (c === 'hunter') return [{ key: 'ranged', n: pct(b.rangedPower) }, { key: 'roll', n: pct(1 - b.rollCooldown) }, { key: 'aim', n: pct(b.aimRange - 1) }];
  return [{ key: 'cooldown', n: pct(1 - b.skillCooldown) }, { key: 'power', n: pct(b.skillPower) }, { key: 'element', n: pct(b.elementPower) }];
}
