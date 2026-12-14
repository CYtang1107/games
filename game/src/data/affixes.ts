import type { GearSlot, Rarity } from '../core/types';

export const AFFIX_EFFECTS = [
  'critChance', 'defense', 'attackSpeed', 'maxHp', 'slowOnHit', 'luck',
  'moveSpeed', 'lifesteal', 'fishingLuck', 'miningLuck', 'chainHit', 'allStats',
] as const;
export type AffixEffect = (typeof AFFIX_EFFECTS)[number];

export interface AffixDef {
  id: string;
  name: string;
  rarity: Rarity;
  effect: AffixEffect;
  /** Effect amount per tier (fractions are percentages, e.g. 0.08 = +8%). */
  perTier: number;
  slots: GearSlot[];
}

export const AFFIXES: AffixDef[] = [
  { id: 'keen', name: 'Keen', rarity: 'common', effect: 'critChance', perTier: 0.03, slots: ['weapon', 'charm'] },
  { id: 'swift', name: 'Swift', rarity: 'common', effect: 'attackSpeed', perTier: 0.08, slots: ['weapon', 'charm'] },
  { id: 'sturdy', name: 'Sturdy', rarity: 'common', effect: 'defense', perTier: 3, slots: ['armor', 'helm'] },
  { id: 'vigor', name: 'Vigor', rarity: 'common', effect: 'maxHp', perTier: 10, slots: ['armor', 'helm', 'charm'] },
  { id: 'frostbite', name: 'Frostbite', rarity: 'uncommon', effect: 'slowOnHit', perTier: 0.15, slots: ['weapon'] },
  { id: 'lucky', name: 'Lucky', rarity: 'uncommon', effect: 'luck', perTier: 5, slots: ['weapon', 'armor', 'tool', 'helm', 'charm'] },
  { id: 'haste', name: 'Haste', rarity: 'uncommon', effect: 'moveSpeed', perTier: 0.05, slots: ['armor', 'helm'] },
  { id: 'vampiric', name: 'Vampiric', rarity: 'rare', effect: 'lifesteal', perTier: 0.03, slots: ['weapon'] },
  { id: 'angler', name: 'Angler', rarity: 'rare', effect: 'fishingLuck', perTier: 10, slots: ['tool'] },
  { id: 'prospector', name: 'Prospector', rarity: 'rare', effect: 'miningLuck', perTier: 10, slots: ['tool'] },
  { id: 'tempest', name: 'Tempest', rarity: 'epic', effect: 'chainHit', perTier: 1, slots: ['weapon'] },
  { id: 'ascendant', name: 'Ascendant', rarity: 'legendary', effect: 'allStats', perTier: 2, slots: ['weapon', 'armor', 'tool', 'helm', 'charm'] },
];
