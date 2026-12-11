import { describe, expect, it } from 'vitest';
import {
  addMasteryXp, addPlayerXp, canAttemptTrial, grantXp, nextRank, promote, spendStatPoint, xpToNext,
} from '../../src/core/progression';
import { newGameState } from '../../src/core/state';

const player = () => newGameState(1).player;

describe('xpToNext', () => {
  it('follows floor(50 × level^1.5)', () => {
    expect(xpToNext(1)).toBe(50);
    expect(xpToNext(2)).toBe(141);
    expect(xpToNext(4)).toBe(400);
    expect(xpToNext(9)).toBe(1350);
  });
});

describe('addPlayerXp', () => {
  it('levels up, grants 3 stat points and keeps overflow XP', () => {
    const p = player();
    const notices = addPlayerXp(p, 60);
    expect(p.level).toBe(2);
    expect(p.xp).toBe(10);
    expect(p.statPoints).toBe(3);
    expect(notices).toEqual([{ type: 'levelUp', level: 2 }]);
  });

  it('can gain several levels at once', () => {
    const p = player();
    addPlayerXp(p, 50 + 141);
    expect(p.level).toBe(3);
    expect(p.xp).toBe(0);
  });

  it('announces the rank trial when reaching the next rank level', () => {
    const p = player();
    p.level = 9;
    const notices = addPlayerXp(p, 1350);
    expect(notices).toContainEqual({ type: 'trialAvailable', rank: 'D' });
  });

  it('does not announce trials above the first-version max rank (D)', () => {
    const p = player();
    p.rank = 'D';
    p.level = 19;
    const notices = addPlayerXp(p, xpToNext(19));
    expect(p.level).toBe(20);
    expect(notices.some((n) => n.type === 'trialAvailable')).toBe(false);
  });
});

describe('mastery', () => {
  it('levels the activity and stops at 30', () => {
    const p = player();
    p.masteries.fishing.level = 29;
    const notices = addMasteryXp(p, 'fishing', 10_000_000);
    expect(p.masteries.fishing.level).toBe(30);
    expect(notices).toContainEqual({ type: 'masteryUp', activity: 'fishing', level: 30 });
  });

  it('grantXp feeds both the activity and the overall level', () => {
    const p = player();
    const notices = grantXp(p, 'mining', 50);
    expect(notices[0]).toEqual({ type: 'xp', activity: 'mining', amount: 50 });
    expect(p.masteries.mining.level).toBe(2);
    expect(p.level).toBe(2);
  });
});

describe('rank', () => {
  it('nextRank walks E→S and stops', () => {
    expect(nextRank('E')).toBe('D');
    expect(nextRank('S')).toBeNull();
  });

  it('needs the level before a trial can promote', () => {
    const p = player();
    expect(canAttemptTrial(p)).toBe(false);
    expect(promote(p)).toEqual([]);
    p.level = 10;
    expect(canAttemptTrial(p)).toBe(true);
    expect(promote(p)).toEqual([{ type: 'rankUp', rank: 'D' }]);
    expect(p.rank).toBe('D');
  });

  it('cannot promote past the first-version max rank', () => {
    const p = player();
    p.rank = 'D';
    p.level = 25;
    expect(canAttemptTrial(p)).toBe(false);
  });
});

describe('spendStatPoint', () => {
  it('refuses with no points, spends one otherwise', () => {
    const p = player();
    expect(spendStatPoint(p, 'str')).toEqual({ ok: false, reason: 'No stat points to spend.' });
    p.statPoints = 1;
    expect(spendStatPoint(p, 'str').ok).toBe(true);
    expect(p.stats.str).toBe(6);
    expect(p.statPoints).toBe(0);
  });
});

describe('invalid XP amounts', () => {
  it.each([0, -5, NaN])('grantXp ignores %s', (amount) => {
    const p = player();
    expect(grantXp(p, 'mining', amount)).toEqual([]);
    expect(p.level).toBe(1);
    expect(p.xp).toBe(0);
    expect(p.masteries.mining).toEqual({ level: 1, xp: 0 });
  });
});
