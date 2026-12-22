import { describe, expect, it } from 'vitest';
import { BOSS_IDS, trophyId } from '../../src/core/bosses';
import { DATA, materialName } from '../../src/data';
import { BOSS_SETS, SET_PIECES, TROPHIES, setBonuses, setCounts, setOf } from '../../src/data/bossSets';
import { ICON_ART, ICON_SHAPES } from '../../src/scenes/iconArt';
import { iconFor, materialIcon } from '../../src/scenes/itemIcons';

describe('trophies', () => {
  it('one trophy per boss, each a material with its own name and its own picture', () => {
    expect(TROPHIES.map((t) => t.id)).toEqual(BOSS_IDS.map(trophyId));
    const names = new Set(TROPHIES.map((t) => materialName(t.id)));
    expect(names.size).toBe(BOSS_IDS.length);
    for (const t of TROPHIES) expect(materialName(t.id)).not.toBe(t.id);
    const art = TROPHIES.map((t) => {
      const a = ICON_ART[materialIcon(t.id).texture.slice(5)]!;
      return ICON_SHAPES[a.shape]!.join('') + JSON.stringify(a.palette);
    });
    expect(new Set(art).size).toBe(TROPHIES.length);
  });
});

describe('boss sets', () => {
  it('each boss has a set of 4 pieces: weapon, helm, chest and charm', () => {
    expect(BOSS_SETS.map((s) => s.id)).toEqual([...BOSS_IDS]);
    expect(SET_PIECES).toEqual(['weapon', 'helm', 'armor', 'charm']);
    for (const set of BOSS_SETS) {
      const pieces = DATA.gearBases.filter((b) => b.set === set.id);
      expect(pieces.map((p) => p.slot)).toEqual(['weapon', 'helm', 'armor', 'charm']);
      expect(pieces[0]!.weapon).toBeDefined();
      for (const p of pieces) expect(setOf(p.id)).toBe(set.id);
    }
    expect(setOf('iron_sword')).toBeNull();
  });

  it('each piece is crafted from 3 trophies plus ingredients for its tier', () => {
    for (const b of DATA.gearBases.filter((x) => x.set)) {
      const r = DATA.recipes.find((x) => x.gearBaseId === b.id)!;
      expect(r.materials[trophyId(b.set!)]).toBe(3);
      expect(Object.keys(r.materials).length).toBeGreaterThan(1);
    }
  });

  it('keeps the existing bases and recipes first, so shop and recipe indices do not move', () => {
    const firstSet = DATA.gearBases.findIndex((b) => b.set);
    expect(DATA.gearBases.slice(firstSet).every((b) => b.set)).toBe(true);
    const firstRecipe = DATA.recipes.findIndex((r) => r.materials[trophyId(BOSS_IDS[0]!)] !== undefined);
    expect(firstRecipe).toBe(24);
  });

  it('every piece and trophy has a picture', () => {
    for (const b of DATA.gearBases.filter((x) => x.set)) expect(iconFor({ gear: b.id }).texture).toBe('icon_' + b.id);
  });
});

describe('set bonus counting', () => {
  const pieces = (id: string) => DATA.gearBases.filter((b) => b.set === id).map((b) => b.id);
  it('counts worn pieces per set, ignoring empty slots and other gear', () => {
    const slime = pieces('slime_king');
    expect(setCounts([slime[0], slime[2], undefined, 'iron_sword'])).toEqual({ slime_king: 2 });
    expect(setCounts([])).toEqual({});
  });

  it('1 piece gives nothing, 2 pieces give +10% boss damage, 4 pieces add the set theme', () => {
    expect(setBonuses({ slime_king: 1 })).toEqual({ effects: {}, bossDamage: 0, guardReduction: 0 });
    expect(setBonuses({ slime_king: 2 })).toEqual({ effects: {}, bossDamage: 0.1, guardReduction: 0 });
    expect(setBonuses({ slime_king: 3 }).effects).toEqual({});
    expect(setBonuses({ slime_king: 4 })).toEqual({ effects: { lifesteal: 0.08 }, bossDamage: 0.1, guardReduction: 0 });
    expect(setBonuses({ stone_warden: 4 })).toEqual({ effects: {}, bossDamage: 0.1, guardReduction: 0.3 });
    expect(setBonuses({ slime_king: 2, stone_warden: 2 }).bossDamage).toBeCloseTo(0.2);
  });
});

describe('set pieces only come from the anvil', async () => {
  const { GameCore } = await import('../../src/core/GameCore');
  const { rollGear } = await import('../../src/core/items/gear');
  const { Rng } = await import('../../src/core/rng');
  it('random drops, vaults and the Lucky Draw never give set pieces', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 500; i++) expect(setOf(rollGear('g', DATA.gearBases, 3, 0, DATA.affixes, rng).baseId)).toBeNull();
    const core = GameCore.newGame(4);
    (core.state.loot as { essence: number }).essence = 10_000;
    for (let i = 0; i < 30; i++) {
      const r = core.prayTen();
      expect(r.ok).toBe(true);
      if (r.ok) for (const g of r.value) expect(setOf(g.baseId)).toBeNull();
    }
  });
  it('the shop refuses set pieces', () => {
    const core = GameCore.newGame(4);
    (core.state.loot as { essence: number }).essence = 100;
    expect(core.buyEquipment('slime_king_helm').ok).toBe(false);
    expect(core.buyEquipment('iron_sword').ok).toBe(true);
  });
  it('helm and charm pieces take enchantments', () => {
    for (const slot of ['helm', 'charm'] as const) expect(DATA.affixes.some((a) => a.slots.includes(slot))).toBe(true);
  });
});
