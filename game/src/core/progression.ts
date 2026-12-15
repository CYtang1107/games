import { BALANCE } from '../data/balance';
import { fail, ok, type Notice, type Result } from './notices';
import { RANKS, rankIndex, type ActivityId, type PlayerState, type Rank, type StatId } from './types';

/** Each rank's colour in the UI: gate labels, the Status rank badge and the path panel. */
export const RANK_COLORS: Record<Rank, number> = {
  E: 0xb8c4d0, D: 0x7fe0a0, C: 0x6fc8ff, B: 0xc39bff, A: 0xffb35c, S: 0xff5f6d,
};

export const rankInk = (rank: Rank): string => '#' + RANK_COLORS[rank].toString(16).padStart(6, '0');

export function xpToNext(level: number): number {
  return Math.floor(50 * Math.pow(level, 1.5));
}

export function nextRank(rank: Rank): Rank | null {
  return RANKS[rankIndex(rank) + 1] ?? null;
}

function withinMaxRank(rank: Rank): boolean {
  return rankIndex(rank) <= rankIndex(BALANCE.maxRank);
}

/**
 * The trialAvailable notice fires once, at the moment the level is reached.
 * UI and gate spawning must use canAttemptTrial, not the notice.
 */
export function addPlayerXp(p: PlayerState, amount: number): Notice[] {
  if (!Number.isFinite(amount) || amount <= 0) return [];
  const notices: Notice[] = [];
  p.xp += amount;
  while (p.level < BALANCE.maxLevel && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level += 1;
    p.pendingSkills = (p.pendingSkills ?? 0) + 1;
    p.statPoints += BALANCE.statPointsPerLevel;
    notices.push({ type: 'levelUp', level: p.level });
    const next = nextRank(p.rank);
    if (next && withinMaxRank(next) && p.level === BALANCE.rankLevels[next]) {
      notices.push({ type: 'trialAvailable', rank: next });
    }
  }
  return notices;
}

export function addMasteryXp(p: PlayerState, activity: ActivityId, amount: number): Notice[] {
  if (!Number.isFinite(amount) || amount <= 0) return [];
  const notices: Notice[] = [];
  const m = p.masteries[activity];
  m.xp += amount;
  while (m.level < BALANCE.maxMastery && m.xp >= xpToNext(m.level)) {
    m.xp -= xpToNext(m.level);
    m.level += 1;
    notices.push({ type: 'masteryUp', activity, level: m.level });
  }
  return notices;
}

/** One action's XP goes to the activity's mastery and to the overall level. */
export function grantXp(p: PlayerState, activity: ActivityId, amount: number): Notice[] {
  if (!Number.isFinite(amount) || amount <= 0) return [];
  return [
    { type: 'xp', activity, amount },
    ...addMasteryXp(p, activity, amount),
    ...addPlayerXp(p, amount),
  ];
}

/** Source of truth for whether a rank trial is available. */
export function canAttemptTrial(p: PlayerState): boolean {
  const next = nextRank(p.rank);
  return next !== null && withinMaxRank(next) && p.level >= BALANCE.rankLevels[next];
}

/** Called when a trial gate of the player's current rank is cleared. */
export function promote(p: PlayerState): Notice[] {
  if (!canAttemptTrial(p)) return [];
  p.rank = nextRank(p.rank)!;
  return [{ type: 'rankUp', rank: p.rank }];
}

export function spendStatPoint(p: PlayerState, stat: StatId): Result {
  if (p.statPoints <= 0) return fail('No stat points to spend.');
  p.statPoints -= 1;
  p.stats[stat] += 1;
  return ok(undefined);
}
