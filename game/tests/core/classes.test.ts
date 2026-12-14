import { describe, expect, it } from 'vitest';
import {
  CALLINGS, CALLING_CHANGE_COST, callingBonus, callingCost, callingEffects, callingTier, empowerPlan, NO_BONUS, recommendCalling,
} from '../../src/core/classes';
import { GameCore } from '../../src/core/GameCore';
import { achievementById, unlockAchievements } from '../../src/core/achievements';
import { importSave, exportSave, migrate } from '../../src/core/save';
import { SAVE_VERSION, newGameState } from '../../src/core/state';
import { TAGS, type Rank, type TagId } from '../../src/core/types';

const zero = () => Object.fromEntries(TAGS.map((t) => [t, 0])) as Record<TagId, number>;

describe('class path rules', () => {
  it('opens at rank C and grows at B, A and S', () => {
    expect((['E', 'D', 'C', 'B', 'A', 'S'] as Rank[]).map(callingTier)).toEqual([0, 0, 1, 2, 3, 4]);
    expect(callingBonus(undefined, 'S')).toEqual(NO_BONUS);
    expect(callingBonus('warden', 'D')).toEqual(NO_BONUS);
    for (const c of CALLINGS) {
      const tiers = (['C', 'B', 'A', 'S'] as Rank[]).map((r) => callingBonus(c, r));
      for (let i = 1; i < tiers.length; i++) {
        const a = tiers[i - 1]!, b = tiers[i]!;
        // Every bonus is at least as good one rank up, and at least one is better.
        expect(b.guardBlock).toBeGreaterThanOrEqual(a.guardBlock);
        expect(b.skillCooldown).toBeLessThanOrEqual(a.skillCooldown);
        expect(b.rollCooldown).toBeLessThanOrEqual(a.rollCooldown);
        expect(JSON.stringify(b)).not.toBe(JSON.stringify(a));
      }
    }
  });

  it('gives each path its own strengths', () => {
    const w = callingBonus('warden', 'C'), h = callingBonus('hunter', 'C'), a = callingBonus('arcanist', 'C');
    expect(w.guardBlock).toBeGreaterThan(0);
    expect(w.parryHeal).toBeGreaterThan(0);
    expect(w.hpPerVit).toBeGreaterThan(0);
    expect(h.rangedPower).toBeGreaterThan(0);
    expect(h.rollCooldown).toBeLessThan(1);
    expect(h.aimRange).toBeGreaterThan(1);
    expect(a.skillCooldown).toBeCloseTo(0.85);
    expect(a.skillPower).toBeGreaterThan(0);
    expect(a.elementPower).toBeGreaterThan(0);
    expect(w.skillPower).toBe(0);
    expect(h.guardBlock).toBe(0);
    expect(a.aimRange).toBe(1);
  });

  it('empowers skill plans for the Arcanist only, elemental skills a little more', () => {
    const plan = { damage: 100, cooldownMs: 4000, shape: 'arc' };
    expect(empowerPlan(plan, 'Frost', NO_BONUS)).toEqual(plan);
    const b = callingBonus('arcanist', 'C');
    const plain = empowerPlan(plan, 'none', b), frost = empowerPlan(plan, 'Frost', b);
    expect(plain.cooldownMs).toBe(3400);
    expect(plain.damage).toBe(115);
    expect(frost.damage).toBeGreaterThan(plain.damage);
    expect(frost.shape).toBe('arc');
  });

  it('recommends the path that matches how the player plays', () => {
    const t = zero();
    expect(recommendCalling(t, [])).toBe('warden');
    t.guard = 40; t.hammer = 30;
    expect(recommendCalling(t, [])).toBe('warden');
    t.bow = 60; t.evasion = 30;
    expect(recommendCalling(t, [])).toBe('hunter');
    expect(recommendCalling(t, [{ uses: 200 }])).toBe('arcanist');
  });

  it('lists three bonuses per path for the panel, growing with the rank', () => {
    expect(callingEffects('warden', 'C')).toEqual([{ key: 'guard', n: 15 }, { key: 'parry', n: 5 }, { key: 'vit', n: 2 }]);
    expect(callingEffects('hunter', 'S')).toEqual([{ key: 'ranged', n: 30 }, { key: 'roll', n: 30 }, { key: 'aim', n: 60 }]);
    expect(callingEffects('arcanist', 'C')).toEqual([{ key: 'cooldown', n: 15 }, { key: 'power', n: 15 }, { key: 'element', n: 10 }]);
  });

  it('is free the first time and costs a lot to change', () => {
    expect(callingCost(undefined)).toBe(0);
    expect(callingCost('hunter')).toBe(CALLING_CHANGE_COST);
    expect(CALLING_CHANGE_COST).toBeGreaterThanOrEqual(5000);
  });
});

describe('choosing a path in the game', () => {
  const atRank = (rank: Rank) => {
    const s = newGameState(3);
    s.player.rank = rank;
    s.player.level = 40;
    return new GameCore(s);
  };

  it('is offered from rank C, once, and saved', () => {
    expect(atRank('D').needsCalling()).toBe(false);
    expect(atRank('D').chooseCalling('warden').ok).toBe(false);
    const core = atRank('C');
    expect(core.needsCalling()).toBe(true);
    expect(core.chooseCalling('nope' as never).ok).toBe(false);
    expect(core.chooseCalling('hunter').ok).toBe(true);
    expect(core.needsCalling()).toBe(false);
    expect(core.state.player.calling).toBe('hunter');
    const loaded = importSave(exportSave(core.snapshot()));
    expect(loaded.ok && loaded.value.player.calling).toBe('hunter');
  });

  it('changes only for the Essence cost, outside gates, and never to the same path', () => {
    const core = atRank('B');
    core.chooseCalling('warden');
    expect(core.chooseCalling('arcanist').ok).toBe(false);
    (core.state as any).loot.essence = CALLING_CHANGE_COST + 7;
    expect(core.chooseCalling('warden').ok).toBe(false);
    expect(core.chooseCalling('arcanist').ok).toBe(true);
    expect(core.state.loot.essence).toBe(7);
    expect(core.state.player.calling).toBe('arcanist');
  });

  it('feeds the bonuses into the derived stats', () => {
    const plain = atRank('C').derivedStats();
    const w = atRank('C');
    w.chooseCalling('warden');
    const ws = w.derivedStats();
    expect(ws.maxHp).toBeGreaterThan(plain.maxHp);
    expect(ws.guardReduction).toBeGreaterThan(plain.guardReduction);
    expect(ws.calling.parryHeal).toBeGreaterThan(0);
    const h = atRank('C');
    h.chooseCalling('hunter');
    expect(h.derivedStats().dodgeCooldownMs).toBeLessThan(plain.dodgeCooldownMs);
    expect(h.derivedStats().calling.aimRange).toBeGreaterThan(1);
    expect(plain.calling).toEqual(NO_BONUS);
  });

  it('raises bow and dagger attack for the Hunter, not a sword', () => {
    const attackWith = (baseId: string, calling?: 'hunter') => {
      const core = atRank('C');
      if (calling) core.chooseCalling(calling);
      const st = core.state as any;
      st.inventory.gear.push({ id: 'gx', baseId, name: baseId, slot: 'weapon', rarity: 'common', affixes: [] });
      core.equip('gx');
      return core.derivedStats().attack;
    };
    expect(attackWith('iron_bow', 'hunter')).toBeGreaterThan(attackWith('iron_bow'));
    expect(attackWith('iron_dagger', 'hunter')).toBeGreaterThan(attackWith('iron_dagger'));
    expect(attackWith('iron_sword', 'hunter')).toBe(attackWith('iron_sword'));
  });

  it('has one achievement per path, earned at rank B on that path', () => {
    const ids = { warden: 'path_warden', hunter: 'path_hunter', arcanist: 'path_arcanist' } as const;
    for (const c of CALLINGS) {
      const a = achievementById(ids[c])!;
      expect(a).toBeDefined();
      for (const lang of ['en', 'zh', 'ja'] as const) expect(a.desc[lang].length).toBeGreaterThan(0);
      const s = newGameState(1);
      s.player.rank = 'C';
      s.player.calling = c;
      expect(unlockAchievements(s, new Set(), 1)).not.toContain(ids[c]);
      s.player.rank = 'B';
      const got = unlockAchievements(s, new Set(), 2);
      expect(got).toContain(ids[c]);
      for (const other of CALLINGS) if (other !== c) expect(got).not.toContain(ids[other]);
    }
  });
});

describe('save version 9', () => {
  it('migrates a v8 save with no path, and rejects a bad or too-early path', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(9);
    const old = { ...newGameState(5), version: 8 } as any;
    const m = migrate(old);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.player.calling).toBeUndefined();
    const bad = newGameState(5) as any;
    bad.player.rank = 'C';
    bad.player.calling = 'necromancer';
    expect(importSave(JSON.stringify(bad)).ok).toBe(false);
    const early = newGameState(5) as any;
    early.player.calling = 'warden';
    expect(importSave(JSON.stringify(early)).ok).toBe(false);
    early.player.rank = 'C';
    expect(importSave(JSON.stringify(early)).ok).toBe(true);
  });
});
