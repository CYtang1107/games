import { describe, expect, it } from 'vitest';
import { tagGains } from '../../src/data/tagRules';

describe('tagGains', () => {
  it('rewards perfect dodges more than normal ones', () => {
    expect(tagGains({ type: 'Dodge', perfect: true })).toEqual({ evasion: 3 });
    expect(tagGains({ type: 'Dodge', perfect: false })).toEqual({ evasion: 1 });
  });

  it('scores a first-strike, low-HP chain kill on every matching tag', () => {
    expect(tagGains({ type: 'Kill', monsterId: 'slime', firstStrike: true, lowHp: true, sinceLastKillMs: 500 }))
      .toEqual({ aggression: 3, stealth: 3, endurance: 3 });
  });

  it('gives an ordinary kill a little aggression', () => {
    expect(tagGains({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 9000 }))
      .toEqual({ aggression: 1 });
  });

  it('adds patience only for long waits', () => {
    expect(tagGains({ type: 'FishCaught', waitMs: 9000 })).toEqual({ water: 1, patience: 2 });
    expect(tagGains({ type: 'FishCaught', waitMs: 1000 })).toEqual({ water: 1 });
  });

  it('gives guard for blocks, more for a parry', () => {
    expect(tagGains({ type: 'Block', parry: false })).toEqual({ guard: 1 });
    expect(tagGains({ type: 'Block', parry: true })).toEqual({ guard: 3 });
  });

  it('gives nothing for events with no tag rule', () => {
    expect(tagGains({ type: 'GateLeft' })).toEqual({});
  });
});
