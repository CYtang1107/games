import { HERO_ROWS, HERO_COLORS, STRIKE_ROWS, WINDUP_ROWS } from '../../src/scenes/hero';
import { describe, expect, it } from 'vitest';
import { RARITIES } from '../../src/core/types';
import { DATA } from '../../src/data';
import { ICON_ART, ICON_SHAPES } from '../../src/scenes/iconArt';
import { gearIcon, iconFor, RARITY_COLOR, recipeIcon, tomeIcon, UNKNOWN_ICON } from '../../src/scenes/itemIcons';

const notFallback = (icon: { texture: string }) => expect(icon.texture).not.toBe(UNKNOWN_ICON.texture);

describe('item icons', () => {
  it('gives every gear base, material, recipe and tome a real picture', () => {
    for (const b of DATA.gearBases) notFallback(iconFor({ gear: b.id }));
    for (const m of [...DATA.fish, ...DATA.ores, ...DATA.supplies]) notFallback(iconFor({ material: m.id }));
    for (const r of DATA.recipes) notFallback(recipeIcon(r));
    for (const a of DATA.affixes) notFallback(iconFor({ tome: a.id }));
  });
  it('uses individual shop artwork for all equipment', () => {
    for (const base of DATA.gearBases) {
      expect(gearIcon(base.id)).toEqual({ texture: 'icon_' + base.id });
    }
    expect(gearIcon('nope')).toEqual(UNKNOWN_ICON);
  });
  it('gives each tome a distinct seal', () => {
    const covers = DATA.affixes.map(a => ICON_SHAPES[ICON_ART[tomeIcon(a.id).texture.slice(5)]!.shape]!.join(''));
    expect(new Set(covers).size).toBe(DATA.affixes.length);
  });
  it('has a colour for every rarity', () => {
    for (const r of RARITIES) expect(RARITY_COLOR[r]).toBeTypeOf('number');
  });
  it('has well-formed pixel art: 16 rows of 16, every letter in the palette', () => {
    for (const [name, rows] of Object.entries(ICON_SHAPES)) {
      expect(rows, name).toHaveLength(16);
      for (const r of rows) expect(r, name).toHaveLength(16);
    }
    for (const [id, art] of Object.entries(ICON_ART)) {
      const rows = ICON_SHAPES[art.shape];
      expect(rows, id).toBeDefined();
      const letters = new Set(rows!.join('').replace(/[.o]/g, ''));
      for (const ch of letters) expect(art.palette[ch], `${id} ${ch}`).toBeTypeOf('number');
    }
  });
});

it('keeps the hero and attack poses within the same frame', () => {
  for (const rows of [HERO_ROWS, WINDUP_ROWS, STRIKE_ROWS]) {
    expect(rows).toHaveLength(16);
    for (const row of rows) {
      expect(row).toHaveLength(16);
      for (const ch of row) if (ch !== '.') expect(ch in HERO_COLORS).toBe(true);
    }
  }
});
