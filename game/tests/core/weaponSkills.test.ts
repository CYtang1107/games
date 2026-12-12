import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { addPlayerXp, xpToNext } from '../../src/core/progression';
import { skillName } from '../../src/core/skills/generator';
import { tallyKey } from '../../src/core/tally';
import { BALANCE } from '../../src/data/balance';
import { SKILL_PARTS, SKILL_WEAPON } from '../../src/data/skillParts';
import { WEAPON_KINDS } from '../../src/data/gear';

const hits = (c: GameCore, weapon: (typeof WEAPON_KINDS)[number], n: number) => {
  for (let i = 0; i < n; i++) c.handle({ type: 'WeaponHit', weapon });
};

describe('weapon tags and signature skills', () => {
  it('gives each weapon kind its own tag with two signature actions', () => {
    for (const kind of WEAPON_KINDS) {
      expect(SKILL_PARTS[kind].actions).toHaveLength(2);
      for (const a of SKILL_PARTS[kind].actions) expect(SKILL_WEAPON[a]).toBe(kind);
    }
    expect(Object.keys(SKILL_WEAPON)).toHaveLength(12);
  });

  it('unlocks a sword move after 100 sword hits and tallies them', () => {
    const c = GameCore.newGame(7);
    hits(c, 'sword', 99);
    expect(c.state.skills).toHaveLength(0);
    hits(c, 'sword', 1);
    expect(c.state.skills).toHaveLength(1);
    expect(['Dash Strike', 'Blade Storm']).toContain(c.state.skills[0]!.action);
    expect(c.state.tally?.['hits.sword']).toBe(100);
    expect(c.state.behaviour.tags.sword).toBe(100);
  });

  it('keeps empowering a renamed skill instead of making a duplicate', () => {
    const c = GameCore.newGame(7);
    hits(c, 'hammer', 300);
    expect(c.state.skills).toHaveLength(2);
    c.state.skills.forEach((s, i) => { s.name = `Named ${i}`; });
    hits(c, 'hammer', 400);
    expect(c.state.skills).toHaveLength(2);
    expect(c.state.skills.some((s) => s.uses === BALANCE.skillUsesPerLevel)).toBe(true);
  });

  it('still offers a renamed level-up skill as an upgrade', () => {
    const c = GameCore.newGame(41);
    addPlayerXp(c.state.player, xpToNext(1) + xpToNext(2));
    expect(c.chooseSkill(0).ok).toBe(true);
    const owned = c.state.skills[0]!;
    const builtIn = skillName(owned);
    owned.name = 'Starfall';
    for (const o of c.skillOffers()) {
      if (o.action === owned.action) expect(o.id).toBe(owned.id);
      expect(o.name).not.toBe(builtIn);
    }
  });

  it('counts play for the summary', () => {
    expect(tallyKey({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 1 })).toBe('kills');
    expect(tallyKey({ type: 'Block', parry: true })).toBe('parries');
    expect(tallyKey({ type: 'Block', parry: false })).toBe('blocks');
    expect(tallyKey({ type: 'Dodge', perfect: false })).toBe('rolls');
    expect(tallyKey({ type: 'FishCaught', waitMs: 1 })).toBe('fish');
    expect(tallyKey({ type: 'OreMined' })).toBe('ore');
    expect(tallyKey({ type: 'Crafted', recipeId: 'x' })).toBe('crafts');
    expect(tallyKey({ type: 'WeaponHit', weapon: 'bow' })).toBe('hits.bow');
    expect(tallyKey({ type: 'GateLeft' })).toBeNull();
  });

  it('names weapon skills from whole words, with no stray one-letter prefix', () => {
    const words = new Set<string>(['Chain', 'Lingering', 'Piercing', 'Quick', 'Frost', 'Stone', 'Tide', 'Shadow']);
    for (const kind of WEAPON_KINDS) {
      for (const seed of [1, 7, 42]) {
        const c = GameCore.newGame(seed);
        c.handle({ type: 'OreMined' });
        c.handle({ type: 'FishCaught', waitMs: 1 });
        hits(c, kind, 700);
        expect(c.state.skills.length).toBeGreaterThan(0);
        for (const s of c.state.skills) {
          expect(s.name).not.toMatch(/^\S\s/);
          expect(s.name.endsWith(s.action)).toBe(true);
          const prefix = s.name.slice(0, -s.action.length).trim();
          for (const w of prefix ? prefix.split(' ') : []) expect(words.has(w)).toBe(true);
        }
      }
    }
  });
});
