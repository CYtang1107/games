import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { makeGear } from '../../src/core/items/gear';
import { newGameState } from '../../src/core/state';
import { GEAR_BASES } from '../../src/data/gear';

const base = (id: string) => GEAR_BASES.find((b) => b.id === id)!;

describe('GameCore commands', () => {
  it('spends stat points', () => {
    const st = newGameState(1);
    st.player.statPoints = 1;
    const core = new GameCore(st);
    expect(core.allocateStat('vit').ok).toBe(true);
    expect(core.allocateStat('vit')).toEqual({ ok: false, reason: 'No stat points to spend.' });
  });

  it('crafts gear, uses materials and gives Smithing XP', () => {
    const st = newGameState(2);
    st.inventory.materials.copper = 5;
    const core = new GameCore(st);
    const r = core.craft('copper_sword');
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    expect(r.value?.baseId).toBe('copper_sword');
    expect(core.state.inventory.materials.copper).toBe(0);
    expect(core.state.inventory.gear).toHaveLength(1);
    expect(r.notices).toContainEqual({ type: 'xp', activity: 'smithing', amount: 10 });
  });

  it('refuses crafting without materials or with an unknown recipe', () => {
    const core = GameCore.newGame(3);
    expect(core.craft('copper_sword')).toEqual({ ok: false, reason: 'Not enough copper: need 5, have 0.' });
    expect(core.craft('laser_sword')).toEqual({ ok: false, reason: 'Unknown recipe laser_sword.' });
  });

  it('applies a tome and removes it from the inventory', () => {
    const st = newGameState(4);
    st.inventory.gear.push(makeGear('g1', base('copper_sword'), 'common', []));
    st.inventory.tomes.push({ id: 't1', affixId: 'keen', tier: 1 });
    const core = new GameCore(st);
    expect(core.applyTome('g1', 't1').ok).toBe(true);
    expect(core.state.inventory.gear[0]!.affixes).toEqual([{ affixId: 'keen', tier: 1 }]);
    expect(core.state.inventory.tomes).toEqual([]);
    expect(core.applyTome('g1', 't1')).toEqual({ ok: false, reason: 'That tome is not in your inventory.' });
  });

  it('combines, salvages and buys tomes', () => {
    const st = newGameState(5);
    st.inventory.tomes.push({ id: 'a', affixId: 'swift', tier: 1 }, { id: 'b', affixId: 'swift', tier: 1 });
    const core = new GameCore(st);
    const combined = core.combineTomes('a', 'b');
    expect(combined.ok).toBe(true);
    if (!combined.ok) throw new Error('unreachable');
    expect(combined.value.tier).toBe(2);
    expect(core.state.inventory.tomes).toHaveLength(1);

    expect(core.salvageTome(combined.value.id)).toEqual({ ok: true, value: 3, notices: [] });
    expect(core.state.loot.essence).toBe(3);
    expect(core.buyTome('keen')).toEqual({ ok: false, reason: 'Need 20 Essence; you have 3.' });

    st.loot.essence = 20;
    const bought = core.buyTome('keen');
    expect(bought.ok).toBe(true);
    expect(core.state.loot.essence).toBe(0);
  });

  it('moves a skill between hotkeys and rejects bad slots', () => {
    const st = newGameState(6);
    st.skills.push({ id: 's1', name: 'Quick Strike', source: 'generated', action: 'Strike', element: 'none', modifier: 'Quick', uses: 0, level: 1 });
    st.hotkeys[0] = 's1';
    const core = new GameCore(st);
    expect(core.setHotkey(2, 's1').ok).toBe(true);
    expect(core.state.hotkeys).toEqual([null, null, 's1', null]);
    expect(core.setHotkey(4, 's1')).toEqual({ ok: false, reason: 'Hotkey slot must be between 0 and 3.' });
    expect(core.setHotkey(0, 's9')).toEqual({ ok: false, reason: 'Unknown skill.' });
  });

  it('derives stats from base stats and equipped gear', () => {
    const st = newGameState(7);
    st.inventory.gear.push(
      makeGear('a1', base('iron_armor'), 'rare', [{ affixId: 'vigor', tier: 2 }]),
      makeGear('w1', base('iron_sword'), 'common', []),
    );
    const core = new GameCore(st);
    expect(core.derivedStats().maxHp).toBe(150);
    expect(core.equip('a1').ok).toBe(true);
    expect(core.equip('w1').ok).toBe(true);
    const d = core.derivedStats();
    expect(d.maxHp).toBe(170);
    expect(d.defense).toBe(10);
    expect(d.attack).toBe(10 + 5 * 2 + 14);
    expect(core.equip('nope')).toEqual({ ok: false, reason: 'That gear is not in your inventory.' });
  });

  it('counts anvil work toward Tempered Hand', () => {
    const st = newGameState(8);
    st.inventory.gear.push(makeGear('g1', base('iron_sword'), 'legendary', []));
    st.inventory.tomes.push({ id: 't1', affixId: 'keen', tier: 1 });
    const core = new GameCore(st);
    core.applyTome('g1', 't1');
    expect(core.state.unique.tempered_hand!.counters.applied).toBe(1);
  });

  it('refuses an unknown stat name', () => {
    const st = newGameState(9);
    st.player.statPoints = 1;
    const core = new GameCore(st);
    expect(core.allocateStat('nonsense' as any).ok).toBe(false);
    expect(core.state.player.statPoints).toBe(1);
  });

  it('attunes to a shrine once and refuses bad ids', () => {
    const core = new GameCore(newGameState(1));
    expect(core.state.world.shrines).toEqual(['home:house']);
    expect(core.attuneShrine('home:riverside').ok).toBe(true);
    expect(core.state.world.shrines).toEqual(['home:house', 'home:riverside']);
    expect(core.attuneShrine('home:riverside')).toEqual({ ok: false, reason: 'You are already attuned to that shrine.' });
    expect(core.attuneShrine('Riverside')).toEqual({ ok: false, reason: 'That is not a shrine.' });
  });
});
