import { describe, expect, it } from 'vitest';
import { noticeSound, pickTrack } from '../../src/audio/choose';

describe('pickTrack', () => {
  it('chooses by place and danger', () => {
    expect(pickTrack({ inGate: false, bossNear: false, night: false, dead: false })).toBe('day');
    expect(pickTrack({ inGate: false, bossNear: false, night: true, dead: false })).toBe('night');
    expect(pickTrack({ inGate: true, bossNear: false, night: true, dead: false })).toBe('gate');
    expect(pickTrack({ inGate: true, bossNear: true, night: false, dead: false })).toBe('boss');
    expect(pickTrack({ inGate: true, bossNear: true, night: false, dead: true })).toBeNull();
  });
});

describe('noticeSound', () => {
  it('maps notices to sounds, rarer loot to the shinier one', () => {
    expect(noticeSound({ type: 'levelUp', level: 2 } as never)).toBe('levelUp');
    expect(noticeSound({ type: 'rankUp', rank: 'D' } as never)).toBe('rankUp');
    expect(noticeSound({ type: 'skillUnlocked' } as never)).toBe('skillNew');
    expect(noticeSound({ type: 'gearGained', gear: { rarity: 'common' } } as never)).toBe('loot');
    expect(noticeSound({ type: 'gearGained', gear: { rarity: 'rare' } } as never)).toBe('lootRare');
    expect(noticeSound({ type: 'tomeGained', tome: { tier: 1 } } as never)).toBe('loot');
    expect(noticeSound({ type: 'tomeGained', tome: { tier: 2 } } as never)).toBe('lootRare');
    expect(noticeSound({ type: 'gateOpened' } as never)).toBe('gateOpen');
    expect(noticeSound({ type: 'xp' } as never)).toBeNull();
  });
});
