import { describe, expect, it } from 'vitest';
import { DATA } from '../../src/data';
import { GameCore } from '../../src/core/GameCore';
import {
  exportSave, importSave, loadSave, memoryStore, migrate, MIGRATIONS, SAVE_KEYS, writeSave,
} from '../../src/core/save';
import { newGameState, SAVE_VERSION } from '../../src/core/state';

describe('writeSave / loadSave', () => {
  it('returns nothing for a fresh store', () => {
    expect(loadSave(memoryStore())).toEqual({ state: null, notices: [] });
  });

  it('alternates slots and loads the latest', () => {
    const store = memoryStore();
    const s = newGameState(1);
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.latest)).toBe(SAVE_KEYS.a);
    s.player.level = 7;
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.latest)).toBe(SAVE_KEYS.b);
    expect(loadSave(store).state?.player.level).toBe(7);
  });

  it('falls back to the previous save and keeps the damaged copy', () => {
    const store = memoryStore();
    const s = newGameState(1);
    s.player.level = 3;
    writeSave(store, s);
    s.player.level = 4;
    writeSave(store, s);
    store.setItem(SAVE_KEYS.b, '{not json');
    const loaded = loadSave(store);
    expect(loaded.state?.player.level).toBe(3);
    expect(loaded.notices[0]?.type).toBe('warning');
    expect(store.getItem(SAVE_KEYS.corrupt)).toBe('{not json');
  });

  it('never silently returns a new game when both slots are damaged', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, 'x');
    store.setItem(SAVE_KEYS.b, 'y');
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.a);
    const loaded = loadSave(store);
    expect(loaded.state).toBeNull();
    expect(loaded.notices).toHaveLength(1);
  });
});

describe('migrate', () => {
  it('runs migrations in order up to the target version', () => {
    const migrations = {
      0: (s: any) => ({ ...s, loot: { pity: 0, essence: 0 } }),
    };
    const out = migrate({ version: 0, player: {} } as { version: number }, migrations, 1);
    expect(out).toEqual({ version: 1, player: {}, loot: { pity: 0, essence: 0 } });
  });

  it('refuses a missing migration or a newer save', () => {
    expect(() => migrate({ version: 0 }, {}, 1)).toThrow('No migration from save version 0.');
    expect(() => migrate({ version: 5 }, {}, 1)).toThrow('Save version 5 is newer than this game (1).');
  });
});

describe('export / import', () => {
  it('round-trips a played game', () => {
    const core = GameCore.newGame(9);
    for (let i = 0; i < 20; i++) core.handle({ type: 'FishCaught', waitMs: 9000 });
    const snap = core.snapshot();
    const r = importSave(exportSave(snap));
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    expect(r.value).toEqual(snap);
    expect(new GameCore(r.value).state.player.level).toBe(snap.player.level);
  });

  it('rejects files that are not saves', () => {
    expect(importSave('hello')).toEqual({ ok: false, reason: 'Save file is not valid JSON.' });
    expect(importSave('{}')).toEqual({ ok: false, reason: 'Save file has no version.' });
    expect(importSave('{"version":1}')).toEqual({ ok: false, reason: 'Save file is missing required fields.' });
  });
});

describe('save safety', () => {
  it('keeps a save from a newer game version instead of treating it as damaged', () => {
    const store = memoryStore();
    const s = newGameState(1);
    writeSave(store, s);
    store.setItem(SAVE_KEYS.b, JSON.stringify({ ...s, version: SAVE_VERSION + 1 }));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.b);
    const loaded = loadSave(store);
    expect(loaded.state).toBeNull();
    expect(loaded.notices).toHaveLength(1);
    expect(loaded.notices[0]).toMatchObject({ type: 'warning' });
    expect((loaded.notices[0] as { message: string }).message).toMatch(/newer version/);
    writeSave(store, s);
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.newer)).toContain(`"version":${SAVE_VERSION + 1}`);
  });

  it('loads a slot when the latest pointer is missing, with one warning', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, exportSave(newGameState(1)));
    const loaded = loadSave(store);
    expect(loaded.state).not.toBeNull();
    expect(loaded.notices).toHaveLength(1);
    expect(loaded.notices[0]?.type).toBe('warning');
  });

  it('points latest at the slot that loaded, so the next write keeps it', () => {
    const store = memoryStore();
    const s = newGameState(1);
    s.player.level = 3;
    writeSave(store, s);
    s.player.level = 4;
    writeSave(store, s);
    store.setItem(SAVE_KEYS.b, '{not json');
    const loaded = loadSave(store);
    expect(loaded.state?.player.level).toBe(3);
    const next = structuredClone(loaded.state!);
    next.player.level = 5;
    writeSave(store, next);
    const a = importSave(store.getItem(SAVE_KEYS.a)!);
    expect(a.ok && a.value.player.level).toBe(3);
  });

  it('says the slot was missing, not damaged, when it is missing', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, exportSave(newGameState(1)));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.b);
    const loaded = loadSave(store);
    expect(loaded.state).not.toBeNull();
    expect((loaded.notices[0] as { message: string }).message).toMatch(/missing/);
  });
});

describe('deep validation on import', () => {
  const played = () => {
    const core = GameCore.newGame(9);
    for (let i = 0; i < 20; i++) core.handle({ type: 'FishCaught', waitMs: 9000 });
    return core.snapshot();
  };
  const imp = (s: unknown) => importSave(JSON.stringify(s));

  it('rejects a save with masteries deleted', () => {
    const s: any = played();
    delete s.player.masteries;
    expect(imp(s).ok).toBe(false);
  });

  it('rejects a save with activeGate deleted', () => {
    const s: any = played();
    delete s.world.activeGate;
    expect(imp(s).ok).toBe(false);
  });

  it('rejects a bad rank or hotkey count', () => {
    let s: any = played();
    s.player.rank = 'Z';
    expect(imp(s).ok).toBe(false);
    s = played();
    s.hotkeys = [];
    expect(imp(s).ok).toBe(false);
  });

  it('repairs, with a warning, an unknown base, unknown tome affix and dangling equipped id', () => {
    const s: any = played();
    s.inventory.gear.push({ id: 'g900', baseId: 'nope', name: 'x', slot: 'weapon', rarity: 'common', affixes: [] });
    s.inventory.tomes.push({ id: 't900', affixId: 'nope', tier: 1 });
    s.equipped.weapon = 'missing';
    const r = imp(s);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.inventory.gear.some((g) => g.id === 'g900')).toBe(false);
    expect(r.value.inventory.tomes.some((t) => t.id === 't900')).toBe(false);
    expect(r.value.equipped.weapon).toBeNull();
    expect(r.notices.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects duplicate tome ids', () => {
    const s: any = played();
    const tome = { id: 't7', affixId: DATA.affixes[0]!.id, tier: 1 };
    s.inventory.tomes.push({ ...tome }, { ...tome });
    expect(imp(s).ok).toBe(false);
  });

  it('repairs nextId so it never reuses an existing id', () => {
    const s: any = played();
    const tome = { id: 't5', affixId: DATA.affixes[0]!.id, tier: 1 };
    s.inventory.tomes = [tome];
    s.nextId = 1;
    const r = imp(s);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.nextId).toBeGreaterThanOrEqual(6);
  });
});

describe('fail-safe validation and repair', () => {
  const base = () => structuredClone(newGameState(1)) as any;
  const gear = (id: string, baseId: string, affixIds: string[]) => ({
    id, baseId, name: id, slot: 'weapon', rarity: 'common', affixes: affixIds.map((affixId) => ({ affixId, tier: 1 })),
  });

  it('never throws on a malformed entry, and loadSave falls back to the good slot', () => {
    const s = base();
    s.player.level = 3;
    const bad = base();
    bad.inventory.gear = [null];
    expect(importSave(JSON.stringify(bad)).ok).toBe(false);
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, JSON.stringify(s));
    store.setItem(SAVE_KEYS.b, JSON.stringify(bad));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.b);
    const loaded = loadSave(store);
    expect(loaded.state?.player.level).toBe(3);
    expect(loaded.notices[0]?.type).toBe('warning');
  });

  it('repairs stale content with warnings instead of rejecting the save', () => {
    const [keep, drop] = [DATA.affixes[0]!.id, DATA.affixes[1]!.id];
    const baseId = DATA.gearBases[0]!.id;
    const s = base();
    s.inventory.gear = [gear('g1', baseId, [keep, drop]), gear('g2', 'gone_base', [])];
    s.inventory.tomes = [{ id: 't3', affixId: drop, tier: 1 }, { id: 't4', affixId: keep, tier: 1 }];
    s.equipped.weapon = 'g2';
    s.nextId = 10;
    const store = memoryStore();
    writeSave(store, s);
    const data = { ...DATA, affixes: DATA.affixes.filter((a) => a.id !== drop) };
    const loaded = loadSave(store, MIGRATIONS, data);
    expect(loaded.state).not.toBeNull();
    const st = loaded.state!;
    expect(st.inventory.gear.map((g) => g.id)).toEqual(['g1']);
    expect(st.inventory.gear[0]!.affixes.map((a) => a.affixId)).toEqual([keep]);
    expect(st.inventory.tomes.map((t) => t.id)).toEqual(['t4']);
    expect(st.equipped.weapon).toBeNull();
    const text = loaded.notices.map((n) => (n as { message: string }).message).join(' ');
    expect(text).toContain(drop);
    expect(text).toContain('g2');
    expect(text).toContain('t3');
  });

  it('puts the validation problem in the notice when nothing is readable', () => {
    const bad = base();
    delete bad.player.xp;
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, JSON.stringify(bad));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.a);
    const loaded = loadSave(store);
    expect(loaded.state).toBeNull();
    expect((loaded.notices[0] as { message: string }).message).toContain('player.xp');
  });

  it('checks skills: duplicate ids rejected, unknown hotkeys repaired, nextId repaired', () => {
    const skill = (id: string) => ({ id, name: id, source: 'generated', action: 'Strike', element: 'none', modifier: null, uses: 0, level: 1 });
    let s = base();
    s.skills = [skill('s7'), skill('s7')];
    expect(importSave(JSON.stringify(s)).ok).toBe(false);
    s = base();
    s.skills = [skill('s7')];
    s.hotkeys[0] = 'zz';
    s.hotkeys[1] = 's7';
    const r = importSave(JSON.stringify(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.hotkeys[0]).toBeNull();
    expect(r.value.hotkeys[1]).toBe('s7');
    expect(r.value.nextId).toBeGreaterThanOrEqual(8);
    expect(r.notices.some((n) => n.type === 'warning' && n.message.includes('zz'))).toBe(true);
  });

  it('rejects missing or non-finite numeric fields and a malformed active gate', () => {
    for (const path of [['player', 'xp'], ['player', 'level'], ['player', 'statPoints'], ['loot', 'essence'], ['loot', 'pity'], ['world', 'day']]) {
      const s = base();
      delete s[path[0]!][path[1]!];
      expect(importSave(JSON.stringify(s)).ok).toBe(false);
    }
    let s = base();
    s.player.xp = -1;
    expect(importSave(JSON.stringify(s)).ok).toBe(false);
    s = base();
    s.world.activeGate = { gateId: 'x', bossKilled: false, pityAtEntry: 0 };
    expect(importSave(JSON.stringify(s)).ok).toBe(false);
  });

  it('writeSave keeps a newer-version save that sits in the slot it is about to overwrite', () => {
    const store = memoryStore();
    const s = newGameState(1);
    store.setItem(SAVE_KEYS.a, JSON.stringify({ ...s, version: SAVE_VERSION + 1 }));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.b);
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.newer)).toContain(`"version":${SAVE_VERSION + 1}`);
    store.setItem(SAVE_KEYS.newer, 'keep me');
    store.setItem(SAVE_KEYS.a, JSON.stringify({ ...s, version: SAVE_VERSION + 2 }));
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.b);
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.newer)).toBe('keep me');
  });
});

describe('deeper import checks', () => {
  const played = () => {
    const core = GameCore.newGame(21);
    for (let i = 0; i < 30; i++) core.handle({ type: 'FishCaught', waitMs: 9000 });
    core.advanceDay(['sp1', 'sp2', 'sp3']);
    const gate = core.state.world.gates[0]!;
    core.handle({ type: 'GateEntered', gateId: gate.id });
    for (let i = 0; i < 40; i++) core.handle({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 5000 });
    return core.snapshot();
  };
  const imp = (s: unknown) => importSave(JSON.stringify(s));

  it('accepts a played game saved inside a gate', () => {
    const r = imp(played());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.notices).toEqual([]);
  });

  it('rejects a missing or broken equipped record', () => {
    const s: any = played();
    delete s.equipped;
    expect(imp(s).ok).toBe(false);
    const t: any = played();
    t.equipped.weapon = 7;
    expect(imp(t).ok).toBe(false);
  });

  it('rejects broken materials', () => {
    const s: any = played();
    delete s.inventory.materials;
    expect(imp(s).ok).toBe(false);
    const t: any = played();
    t.inventory.materials.copper = -1;
    expect(imp(t).ok).toBe(false);
  });

  it('rejects broken skills', () => {
    const s: any = played();
    s.skills.push({ id: 's999', name: 'X', source: 'generated', action: 'Fly', element: 'none', modifier: null, uses: 0, level: 1 });
    expect(imp(s).ok).toBe(false);
    const t: any = played();
    t.skills.push({ id: 's998', name: 'Y', source: 'generated', action: 'Strike', element: 'none', modifier: null, level: 1 });
    expect(imp(t).ok).toBe(false);
  });

  it('rejects broken gates, tomes and gear', () => {
    const a: any = played();
    a.world.gates[0].rank = 'Q';
    expect(imp(a).ok).toBe(false);
    const b: any = played();
    b.inventory.tomes.push({ id: 't999', affixId: 'keen', tier: 4 });
    expect(imp(b).ok).toBe(false);
    const c: any = played();
    c.inventory.gear.push({ id: 'g999', baseId: 'copper_sword', name: 'Copper Sword', slot: 'hat', rarity: 'common', affixes: [] });
    expect(imp(c).ok).toBe(false);
  });

  it('rejects gate loot gear without an affix list', () => {
    const s: any = played();
    s.world.activeGate.loot.gear.push({ id: 'g997', baseId: 'copper_sword', name: 'Copper Sword', slot: 'weapon', rarity: 'common' });
    expect(imp(s).ok).toBe(false);
  });

  it('repairs a missing unique-skill record with a warning, but rejects a missing unique table', () => {
    const s: any = played();
    delete s.unique.untouched;
    const r = imp(s);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.unique.untouched).toEqual({ counters: {}, hintsShown: 0, unlocked: false });
      expect(r.notices.some((n) => n.type === 'warning')).toBe(true);
    }
    const t: any = played();
    delete t.unique;
    expect(imp(t).ok).toBe(false);
  });

  it('accepts every rank up to S and rejects unknown ranks', () => {
    const s: any = played();
    s.player.rank = 'S';
    s.world.gates[0].rank = 'S';
    expect(imp(s).ok).toBe(true);
    const t: any = played();
    t.player.rank = 'SS';
    expect(imp(t).ok).toBe(false);
    const u: any = played();
    u.world.gates[0].rank = 'Z';
    expect(imp(u).ok).toBe(false);
  });

  it('counts gate loot ids as duplicates', () => {
    const s: any = played();
    const tome = { id: 't77', affixId: DATA.affixes[0]!.id, tier: 1 };
    s.inventory.tomes.push({ ...tome });
    s.world.activeGate.loot.tomes.push({ ...tome });
    expect(imp(s).ok).toBe(false);
    const t: any = played();
    const g = { id: 'g77', baseId: DATA.gearBases[0]!.id, name: 'x', slot: 'weapon', rarity: 'common', affixes: [] };
    t.inventory.gear.push({ ...g });
    t.world.activeGate.loot.gear.push({ ...g });
    expect(imp(t).ok).toBe(false);
  });

  it('repairs stale gate loot with warnings', () => {
    const s: any = played();
    const keep = { id: 'g80', baseId: DATA.gearBases[0]!.id, name: 'k', slot: 'weapon', rarity: 'common', affixes: [{ affixId: 'nope', tier: 1 }] };
    s.world.activeGate.loot.gear.push(keep, { id: 'g81', baseId: 'gone', name: 'x', slot: 'weapon', rarity: 'common', affixes: [] });
    s.world.activeGate.loot.tomes.push({ id: 't80', affixId: 'nope', tier: 1 });
    const r = imp(s);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const loot = r.value.world.activeGate!.loot;
    expect(loot.gear.some((g) => g.id === 'g81')).toBe(false);
    expect(loot.gear.find((g) => g.id === 'g80')!.affixes).toEqual([]);
    expect(loot.tomes.some((t) => t.id === 't80')).toBe(false);
  });
});

describe('shrines in saves', () => {
  it('upgrades a version 2 save with the guard tag at zero', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = newGameState(1) as any;
    delete old.behaviour.tags.guard;
    delete old.behaviour.thresholdsHit.guard;
    old.version = 2;
    const r = importSave(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.version).toBe(SAVE_VERSION);
    expect(r.value.behaviour.tags.guard).toBe(0);
    expect(r.value.behaviour.thresholdsHit.guard).toBe(0);
  });
  it('upgrades a version 1 save to start attuned to the home shrine', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = newGameState(1) as any;
    delete old.world.shrines;
    old.version = 1;
    const r = importSave(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.version).toBe(SAVE_VERSION);
    expect(r.value.world.shrines).toEqual(['home:house']);
  });

  it('rejects a shrine list that is missing, malformed or repeats a shrine', () => {
    for (const shrines of [undefined, 'home:house', ['Home'], ['home:house', 'home:house'], [3]]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = newGameState(1) as any;
      s.world.shrines = shrines;
      expect(importSave(JSON.stringify(s)).ok).toBe(false);
    }
  });

  it('keeps shrine ids of every known region, and rejects one of no known region', () => {
    const s = newGameState(1);
    s.world.shrines.push('ash:ridge');
    expect(importSave(JSON.stringify(s)).ok).toBe(true);
    s.world.shrines.push('far_town:well');
    expect(importSave(JSON.stringify(s)).ok).toBe(false);
  });
});

describe('weapon tags in saves', () => {
  it('upgrades a version 3 save with the six weapon tags at zero', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = newGameState(1) as any;
    for (const k of ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow']) {
      delete old.behaviour.tags[k];
      delete old.behaviour.thresholdsHit[k];
    }
    old.version = 3;
    const r = importSave(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.version).toBe(SAVE_VERSION);
    expect(r.value.behaviour.tags.bow).toBe(0);
    expect(r.value.behaviour.thresholdsHit.hammer).toBe(0);
  });

  it('keeps a play tally and skill descriptions, and rejects bad ones', () => {
    const s = newGameState(1);
    s.tally = { kills: 3, 'hits.sword': 12 };
    s.skills.push({ id: 's900', name: 'Ember Rush', source: 'generated', action: 'Dash Strike', element: 'none', modifier: 'Quick', uses: 0, level: 1, description: 'A rush.', why: 'You swing a lot.' });
    s.nextId = 1000;
    expect(importSave(JSON.stringify(s)).ok).toBe(true);
    expect(importSave(JSON.stringify({ ...s, tally: { kills: -1 } })).ok).toBe(false);
    expect(importSave(JSON.stringify({ ...s, tally: [1] })).ok).toBe(false);
    const bad = structuredClone(s);
    bad.skills[0]!.description = 5 as unknown as string;
    expect(importSave(JSON.stringify(bad)).ok).toBe(false);
  });
});

describe('the Luck stat in saves', () => {
  it('upgrades a version 4 save with Luck at zero', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = newGameState(1) as any;
    delete old.player.stats.luk;
    old.player.stats.per = 9;
    old.version = 4;
    const r = importSave(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.version).toBe(SAVE_VERSION);
    expect(r.value.player.stats).toEqual({ str: 5, agi: 5, vit: 5, per: 9, luk: 0 });
  });

  it('upgrades a version 1 save all the way, Luck included', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = newGameState(1) as any;
    delete old.player.stats.luk;
    delete old.world.shrines;
    old.version = 1;
    const r = importSave(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.player.stats.luk).toBe(0);
  });

  it('rejects a current save with Luck missing or invalid', () => {
    for (const luk of [undefined, 'x', NaN]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = newGameState(1) as any;
      s.player.stats.luk = luk;
      expect(importSave(JSON.stringify(s)).ok).toBe(false);
    }
  });
});
