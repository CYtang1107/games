import { describe, expect, it } from 'vitest';
import { formatFightTime } from '../../src/core/bosses';
import { materialSource, setLines } from '../../src/game/noticeText';
import { setLang } from '../../src/i18n';

const store = { setItem: () => {} };

describe('set tooltip lines', () => {
  it('ordinary gear has none', () => {
    expect(setLines('iron_sword', {})).toEqual([]);
  });

  it('names the set and how many pieces are worn, and lights the bonuses that apply', () => {
    setLang('en', store);
    expect(setLines('slime_king_helm', { slime_king: 2 })).toEqual([
      { text: 'Royal Gel set (2/4 worn)', on: true },
      { text: '2 pieces: +10% damage to bosses', on: true },
      { text: '4 pieces: heals 8% of damage', on: false },
    ]);
    expect(setLines('stone_warden_charm', { stone_warden: 4 }).map((l) => l.on)).toEqual([true, true, true]);
    expect(setLines('stone_warden_charm', { stone_warden: 4 })[2]!.text).toBe('4 pieces: guarding takes 30% less damage');
    expect(setLines('frost_queen_weapon', {})[0]).toEqual({ text: 'Frostbound set (0/4 worn)', on: false });
  });

  it('is translated', () => {
    setLang('zh', store);
    expect(setLines('slime_king_helm', { slime_king: 1 })[0]!.text).toBe('Royal Gel套装（已穿 1/4）');
    setLang('ja', store);
    expect(setLines('slime_king_helm', { slime_king: 1 })[1]!.text).toBe('2個：ボスへのダメージ +10%');
    setLang('en', store);
  });

  it('trophies say where they come from', () => {
    expect(materialSource('trophy_slime_king')).toBe('Boss trophy: craft boss sets at the anvil');
  });
});

describe('fight times', () => {
  it('shows minutes, seconds and tenths, or a dash', () => {
    expect(formatFightTime(null)).toBe('-');
    expect(formatFightTime(41234)).toBe('0:41.2');
    expect(formatFightTime(65300)).toBe('1:05.3');
    expect(formatFightTime(600000)).toBe('10:00.0');
  });
});
