import { describe, expect, it } from 'vitest';
import type { Gear, Skill } from '../../src/core/types';
import { affixEffectText, gearTypeWord, materialSource, noticeText } from '../../src/game/noticeText';

const skill: Skill = {
  id: 's1', name: 'Quick Shadow Dash', source: 'generated', action: 'Dash',
  element: 'Shadow', modifier: 'Quick', uses: 0, level: 1,
};
const gear: Gear = { id: 'g1', baseId: 'copper_sword', name: 'Copper Sword', slot: 'weapon', rarity: 'rare', affixes: [] };

describe('noticeText', () => {
  it('writes System lines for the notices players care about', () => {
    expect(noticeText({ type: 'levelUp', level: 3 })).toBe('Level up! You are level 3. +3 stat points.');
    expect(noticeText({ type: 'masteryUp', activity: 'fishing', level: 2 })).toBe('Fishing mastery 2.');
    expect(noticeText({ type: 'trialAvailable', rank: 'D' })).toBe('A rank D trial gate is waiting for you.');
    expect(noticeText({ type: 'rankUp', rank: 'D' })).toBe('Rank up! You are now rank D.');
    expect(noticeText({ type: 'skillUnlocked', skill })).toBe('New skill: Quick Shadow Dash.');
    expect(noticeText({ type: 'skillEmpowered', skill })).toBe('Quick Shadow Dash grew stronger.');
    expect(noticeText({ type: 'skillLevelUp', skill })).toBe('Quick Shadow Dash reached level 1.');
    expect(noticeText({ type: 'hint', uniqueId: 'x', text: 'Something stirs.' })).toBe('Something stirs.');
    expect(noticeText({ type: 'gearGained', gear, pending: false })).toBe('Got Copper Sword (rare).');
    expect(noticeText({ type: 'gearGained', gear, pending: true })).toBe('Got Copper Sword (rare). Leave the gate safely to keep it.');
    expect(noticeText({ type: 'tomeGained', tome: { id: 't1', affixId: 'keen', tier: 2 }, pending: false })).toBe('Got a tome: Keen II.');
    expect(noticeText({ type: 'materialGained', materialId: 'copper', qty: 1, pending: false })).toBe('+1 Copper Ore');
    expect(noticeText({ type: 'gateLootLost' })).toBe("You fell. The gate's loot is lost.");
    expect(noticeText({ type: 'warning', message: 'Not enough Essence.' })).toBe('Not enough Essence.');
  });

  it('stays quiet for XP ticks', () => {
    expect(noticeText({ type: 'xp', activity: 'combat', amount: 10 })).toBeNull();
  });

  it('falls back to the raw id for unknown materials and affixes', () => {
    expect(noticeText({ type: 'materialGained', materialId: 'mystery', qty: 2, pending: false })).toBe('+2 mystery');
    expect(noticeText({ type: 'tomeGained', tome: { id: 't2', affixId: 'gone', tier: 1 }, pending: false })).toBe('Got a tome: gone I.');
  });
});

describe('gear tooltip words', () => {
  it('describes affix effects, as percentages where they are fractions', () => {
    expect(affixEffectText('keen', 2)).toBe('crit +6%');
    expect(affixEffectText('sturdy', 1)).toBe('DEF +3');
    expect(affixEffectText('tempest', 1)).toBe('chains to 1 more');
    expect(affixEffectText('nope', 1)).toBe('');
  });
  it('says where each material comes from', () => {
    expect(materialSource('copper')).toBe('Found by mining');
    expect(materialSource('carp')).toBe('Caught by fishing');
    expect(materialSource('arrow')).toBe('Made at the anvil');
  });
  it('names weapon kinds and other slots', () => {
    expect(gearTypeWord('iron_spear')).toBe('spear');
    expect(gearTypeWord('copper_armor')).toBe('armor');
  });
});
