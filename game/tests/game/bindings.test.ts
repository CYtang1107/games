import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../src/core/save';
import {
  ACTIONS, actionForKey, BINDINGS_KEY, bindings, bindingsVersion, clearSlot, DEFAULT_BINDINGS, keyLabel, keyNameFromCode,
  keysFor, loadBindings, moveLabel, readBindings, rebind, resetBindings, setBindings, validBindings,
} from '../../src/game/bindings';

describe('key bindings', () => {
  it('has a main key for every action and no key twice in the defaults', () => {
    expect(validBindings(DEFAULT_BINDINGS)).toBe(true);
    for (const a of ACTIONS) expect(DEFAULT_BINDINGS[a][0]).toBeTruthy();
    expect(keysFor(DEFAULT_BINDINGS, 'attack')).toEqual(['SPACE', 'J']);
    expect(keysFor(DEFAULT_BINDINGS, 'guard')).toEqual(['Q']);
  });

  it('round-trips through the store and falls back to the defaults when the table is bad', () => {
    const st = memoryStore();
    expect(readBindings(st)).toEqual(DEFAULT_BINDINGS);
    const r = rebind(DEFAULT_BINDINGS, 'attack', 0, 'F');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    setBindings(r.value, st);
    expect(readBindings(st).attack).toEqual(['F', 'J']);
    // A duplicate, a reserved key, a missing action or junk: defaults.
    st.setItem(BINDINGS_KEY, JSON.stringify({ ...DEFAULT_BINDINGS, guard: ['E', null] }));
    expect(readBindings(st)).toEqual(DEFAULT_BINDINGS);
    st.setItem(BINDINGS_KEY, JSON.stringify({ ...DEFAULT_BINDINGS, guard: ['ESC', null] }));
    expect(readBindings(st)).toEqual(DEFAULT_BINDINGS);
    const { map: _gone, ...missing } = DEFAULT_BINDINGS;
    st.setItem(BINDINGS_KEY, JSON.stringify(missing));
    expect(readBindings(st)).toEqual(DEFAULT_BINDINGS);
    st.setItem(BINDINGS_KEY, '{oops');
    expect(readBindings(st)).toEqual(DEFAULT_BINDINGS);
  });

  it('refuses a key another action already has, and says which', () => {
    expect(rebind(DEFAULT_BINDINGS, 'attack', 0, 'E')).toEqual({ ok: false, reason: 'taken', by: 'interact' });
    expect(rebind(DEFAULT_BINDINGS, 'map', 1, 'K')).toEqual({ ok: false, reason: 'taken', by: 'roll' });
  });

  it('refuses reserved keys (menus, fullscreen, mute, hide, zoom)', () => {
    for (const k of ['ESC', 'ENTER', 'BACKSPACE', 'DELETE', 'F11', 'N', 'H', 'PLUS', 'MINUS']) {
      expect(rebind(DEFAULT_BINDINGS, 'attack', 0, k)).toEqual({ ok: false, reason: 'reserved' });
    }
  });

  it('swaps the two keys of one action, and changes nothing else', () => {
    const r = rebind(DEFAULT_BINDINGS, 'attack', 0, 'J');
    expect(r).toMatchObject({ ok: true });
    if (r.ok) {
      expect(r.value.attack).toEqual(['J', 'SPACE']);
      expect(r.value.roll).toEqual(DEFAULT_BINDINGS.roll);
    }
    expect(DEFAULT_BINDINGS.attack).toEqual(['SPACE', 'J']);
  });

  it('clears a second key but never a main key', () => {
    const r = clearSlot(DEFAULT_BINDINGS, 'attack', 1);
    expect(r.ok && r.value.attack).toEqual(['SPACE', null]);
    expect(clearSlot(DEFAULT_BINDINGS, 'attack', 0)).toEqual({ ok: false, reason: 'main' });
  });

  it('finds the action for a key, and resets', () => {
    expect(actionForKey(DEFAULT_BINDINGS, 'TAB')).toBe('system');
    expect(actionForKey(DEFAULT_BINDINGS, 'I')).toBe('system');
    expect(actionForKey(DEFAULT_BINDINGS, 'Z')).toBeNull();
    const st = memoryStore();
    const v = bindingsVersion();
    setBindings({ ...DEFAULT_BINDINGS, map: ['G', null] }, st);
    expect(bindings().map).toEqual(['G', null]);
    expect(bindingsVersion()).toBeGreaterThan(v);
    resetBindings(st);
    expect(bindings()).toEqual(DEFAULT_BINDINGS);
    expect(loadBindings(st)).toEqual(DEFAULT_BINDINGS);
  });

  it('labels keys for people', () => {
    expect(keyLabel('SPACE')).toBe('Space');
    expect(keyLabel('ONE')).toBe('1');
    expect(keyLabel('W')).toBe('W');
    expect(keyLabel('NUMPAD_ONE')).toBe('Num 1');
    expect(keyLabel('UP')).toBe('Up');
    expect(moveLabel(DEFAULT_BINDINGS)).toBe('WASD');
    expect(moveLabel({ ...DEFAULT_BINDINGS, up: ['UP', 'W'] })).toBe('Up/A/S/D');
  });

  it('names a key code from the key table', () => {
    const table = { A: 65, SPACE: 32, ONE: 49 };
    expect(keyNameFromCode(65, table)).toBe('A');
    expect(keyNameFromCode(49, table)).toBe('ONE');
    expect(keyNameFromCode(999, table)).toBeNull();
  });
});
