import type { GearSlot } from '../core/types';
import type { AffixEffect } from './affixes';
import type { SupplyDef } from './catches';
import { GEAR_BASES, type GearBase, type WeaponKind } from './gear';
import type { RecipeDef } from './recipes';

/**
 * Boss trophies and the 4-piece boss sets they craft into at the anvil.
 * Set membership lives on the gear base (`GearBase.set`), so worn gear needs no extra save data.
 */
export type SetEffect = { effect: AffixEffect | 'bossDamage' | 'guardReduction'; amount: number };

export interface BossSet {
  /** The boss id (core/bosses.ts). */
  id: string;
  /** Set name, also the start of each piece's name. */
  name: string;
  trophyName: string;
  tier: 1 | 2 | 3;
  weapon: WeaponKind;
  four: SetEffect;
  /** Main and light colour for the icons. */
  color: [number, number];
}

export const SET_PIECES = ['weapon', 'helm', 'armor', 'charm'] as const satisfies readonly GearSlot[];
export const TWO_PIECE: SetEffect = { effect: 'bossDamage', amount: 0.1 };

export const BOSS_SETS: BossSet[] = [
  { id: 'slime_king', name: 'Royal Gel', trophyName: "King's Gel", tier: 1, weapon: 'hammer', four: { effect: 'lifesteal', amount: 0.08 }, color: [0x3fbf6a, 0xa8f5b8] },
  { id: 'stone_warden', name: 'Warden Stone', trophyName: 'Warden Core', tier: 2, weapon: 'spear', four: { effect: 'guardReduction', amount: 0.3 }, color: [0x8a8aa0, 0xd0d0e0] },
  { id: 'lantern_wraith', name: 'Lantern', trophyName: 'Wraith Wick', tier: 2, weapon: 'dagger', four: { effect: 'critChance', amount: 0.1 }, color: [0xe0a830, 0xfff0b0] },
  { id: 'bell_colossus', name: 'Bellforged', trophyName: 'Bell Shard', tier: 2, weapon: 'axe', four: { effect: 'maxHp', amount: 40 }, color: [0xb87333, 0xf0c090] },
  { id: 'hive_sovereign', name: 'Hiveguard', trophyName: 'Hive Crown', tier: 3, weapon: 'bow', four: { effect: 'attackSpeed', amount: 0.15 }, color: [0xd0a020, 0xfff080] },
  { id: 'eclipse_monarch', name: 'Eclipse', trophyName: 'Eclipse Eye', tier: 3, weapon: 'sword', four: { effect: 'allStats', amount: 3 }, color: [0x6a4cc0, 0xc8b0ff] },
  { id: 'jade_guardian', name: 'Jade', trophyName: 'Jade Sigil', tier: 1, weapon: 'sword', four: { effect: 'defense', amount: 6 }, color: [0x20a080, 0x90f0d0] },
  { id: 'frost_queen', name: 'Frostbound', trophyName: 'Frost Tiara', tier: 2, weapon: 'spear', four: { effect: 'slowOnHit', amount: 0.25 }, color: [0x4a8ae0, 0xc0eaff] },
  { id: 'infernal_blacksmith', name: 'Forgefire', trophyName: 'Forge Ember', tier: 2, weapon: 'hammer', four: { effect: 'chainHit', amount: 1 }, color: [0xd8502a, 0xffb070] },
  { id: 'shadow_reaper', name: 'Reaper', trophyName: 'Reaper Shard', tier: 3, weapon: 'dagger', four: { effect: 'moveSpeed', amount: 0.1 }, color: [0x7a3aa8, 0xd090ff] },
  { id: 'golden_dragon', name: 'Dragonscale', trophyName: 'Dragon Scale', tier: 3, weapon: 'axe', four: { effect: 'luck', amount: 10 }, color: [0xe0a020, 0xffe890] },
];

export const TROPHIES: SupplyDef[] = BOSS_SETS.map((s) => ({ id: `trophy_${s.id}`, name: s.trophyName }));

const PIECE_WORD: Record<(typeof SET_PIECES)[number], string> = { weapon: '', helm: 'Helm', armor: 'Mail', charm: 'Charm' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const metalAttack = (kind: WeaponKind, metal: 'copper' | 'iron') => GEAR_BASES.find((b) => b.id === `${metal}_${kind}`)?.attack ?? 10;

function pieceBase(set: BossSet, slot: (typeof SET_PIECES)[number]): GearBase {
  const t = set.tier;
  const id = `${set.id}_${slot}`;
  const name = `${set.name} ${slot === 'weapon' ? cap(set.weapon) : PIECE_WORD[slot]}`;
  if (slot === 'weapon') {
    const attack = t === 1 ? metalAttack(set.weapon, 'copper') + 2 : metalAttack(set.weapon, 'iron') + (t === 2 ? 3 : 8);
    return { id, name, slot, tier: t, attack, defense: 0, weapon: set.weapon, set: set.id };
  }
  const defense = slot === 'helm' ? 1 + 2 * t : slot === 'armor' ? [7, 12, 16][t - 1]! : 0;
  return { id, name, slot, tier: t, attack: 0, defense, set: set.id, ...(slot === 'armor' ? { look: t === 1 ? 'copper_armor' : 'iron_armor' } : {}) };
}

export const SET_BASES: GearBase[] = BOSS_SETS.flatMap((s) => SET_PIECES.map((slot) => pieceBase(s, slot)));

const INGREDIENTS: Record<1 | 2 | 3, Record<string, number>> = { 1: { copper: 4 }, 2: { iron: 4, silver: 1 }, 3: { mythril: 2, silver: 3 } };
const SKILL = { 1: 1, 2: 5, 3: 12 } as const;
const XP = { 1: 20, 2: 40, 3: 70 } as const;

export const SET_RECIPES: RecipeDef[] = SET_BASES.map((b) => ({
  id: b.id,
  gearBaseId: b.id,
  materials: { [`trophy_${b.set}`]: 3, ...INGREDIENTS[b.tier] },
  masteryRequired: SKILL[b.tier],
  xp: XP[b.tier],
}));

/** The set a gear base belongs to, or null. */
export function setOf(baseId: string): string | null {
  return SET_BASES.find((b) => b.id === baseId)?.set ?? null;
}

/** Worn pieces per set, from the base ids in the equipment slots. */
export function setCounts(baseIds: readonly (string | undefined)[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of baseIds) {
    const set = id ? setOf(id) : null;
    if (set) out[set] = (out[set] ?? 0) + 1;
  }
  return out;
}

export interface SetTotals {
  effects: Partial<Record<AffixEffect, number>>;
  /** Extra damage to bosses, as a fraction. */
  bossDamage: number;
  /** Damage taken while guarding is cut by this fraction. */
  guardReduction: number;
}

/** 2 pieces: TWO_PIECE. 4 pieces: the set's own bonus as well. */
export function setBonuses(counts: Record<string, number>): SetTotals {
  const out: SetTotals = { effects: {}, bossDamage: 0, guardReduction: 0 };
  const add = (e: SetEffect) => {
    if (e.effect === 'bossDamage' || e.effect === 'guardReduction') out[e.effect] += e.amount;
    else out.effects[e.effect] = (out.effects[e.effect] ?? 0) + e.amount;
  };
  for (const set of BOSS_SETS) {
    const n = counts[set.id] ?? 0;
    if (n >= 2) add(TWO_PIECE);
    if (n >= 4) add(set.four);
  }
  return out;
}
