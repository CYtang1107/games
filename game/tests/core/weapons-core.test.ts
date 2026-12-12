import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { newGameState } from '../../src/core/state';

describe('arrows and weapons in the core', () => {
  it('crafts 20 arrows from 1 copper, with XP and a material notice, and no gear', () => {
    const st = newGameState(11);
    st.inventory.materials.copper = 1;
    const core = new GameCore(st);
    const r = core.craft('arrows');
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    expect(r.value).toBeNull();
    expect(core.state.inventory.materials.arrow).toBe(20);
    expect(core.state.inventory.materials.copper).toBe(0);
    expect(core.state.inventory.gear).toHaveLength(0);
    expect(r.notices).toContainEqual({ type: 'materialGained', materialId: 'arrow', qty: 20, pending: false });
    expect(r.notices).toContainEqual({ type: 'xp', activity: 'smithing', amount: 2 });
  });

  it('adds to arrows already held', () => {
    const st = newGameState(12);
    st.inventory.materials.copper = 2;
    st.inventory.materials.arrow = 5;
    const core = new GameCore(st);
    core.craft('arrows');
    expect(core.state.inventory.materials.arrow).toBe(25);
  });

  it('spends one arrow at a time and refuses with none', () => {
    const st = newGameState(13);
    st.inventory.materials.arrow = 2;
    const core = new GameCore(st);
    expect(core.spendArrow()).toEqual({ ok: true, value: undefined, notices: [] });
    expect(core.state.inventory.materials.arrow).toBe(1);
    core.spendArrow();
    expect(core.spendArrow()).toEqual({ ok: false, reason: 'No arrows: make some at the anvil.' });
    expect(core.state.inventory.materials.arrow).toBe(0);
  });

  it('unequips a slot and refuses an empty one', () => {
    const st = newGameState(14);
    st.inventory.materials.copper = 5;
    const core = new GameCore(st);
    const r = core.craft('copper_sword');
    if (!r.ok || !r.value) throw new Error('craft failed');
    core.equip(r.value.id);
    expect(core.unequip('weapon').ok).toBe(true);
    expect(core.state.equipped.weapon).toBeNull();
    expect(core.unequip('weapon')).toEqual({ ok: false, reason: 'Nothing is equipped there.' });
  });

  it('crafts a bow and reports the equipped weapon kind', () => {
    const st = newGameState(15);
    st.inventory.materials.copper = 4;
    const core = new GameCore(st);
    expect(core.equippedWeaponKind()).toBeNull();
    const r = core.craft('copper_bow');
    if (!r.ok || !r.value) throw new Error('craft failed');
    expect(r.value.baseId).toBe('copper_bow');
    core.equip(r.value.id);
    expect(core.equippedWeaponKind()).toBe('bow');
  });
});
