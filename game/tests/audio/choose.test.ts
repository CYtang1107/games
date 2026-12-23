import { describe, expect, it } from 'vitest';
import { noticeSound, pickTrack } from '../../src/audio/choose';

describe('pickTrack', () => {
  const base = { inGate: false, bossNear: false, night: false, dead: false };
  it('plays ash in the Ashen Highlands, day and night', () => {
    expect(pickTrack({ ...base, region: 'ash' })).toBe('ash');
    expect(pickTrack({ ...base, region: 'ash', night: true })).toBe('ash');
    expect(pickTrack({ ...base, region: 'home', night: true })).toBe('night');
    expect(pickTrack({ ...base, region: 'home' })).toBe('day');
  });
  it('plays tower in the Ascension Tower, and boss on its boss floors', () => {
    expect(pickTrack({ ...base, inGate: true, tower: true })).toBe('tower');
    expect(pickTrack({ ...base, inGate: true, tower: true, bossFloor: true })).toBe('boss');
    expect(pickTrack({ ...base, inGate: true, tower: true, bossNear: true })).toBe('boss');
    expect(pickTrack({ ...base, inGate: true, tower: true, region: 'ash' })).toBe('tower');
    expect(pickTrack({ ...base, inGate: true, region: 'ash' })).toBe('gate');
  });
  it('plays tower music at the First Gate, and boss while the Climber fights', () => {
    expect(pickTrack({ ...base, finale: true, region: 'home', night: true })).toBe('tower');
    expect(pickTrack({ ...base, finale: true, bossNear: true })).toBe('boss');
    expect(pickTrack({ ...base, finale: true, bossNear: true, dead: true })).toBeNull();
  });
  it('plays title on the title screen, and nothing when dead', () => {
    expect(pickTrack({ ...base, title: true })).toBe('title');
    expect(pickTrack({ ...base, inGate: true, tower: true, dead: true })).toBeNull();
  });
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
