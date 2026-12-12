import type { AffixDef } from '../../data/affixes';
import { BALANCE } from '../../data/balance';
import { fail, ok, type Result } from '../notices';
import type { Gear, Tome, TomeTier } from '../types';
import { freeSlots } from './gear';

/** Adds or upgrades the tome's affix on the gear. Only mutates the gear on success. */
export function applyTomeToGear(gear: Gear, tome: Tome, affixes: readonly AffixDef[]): Result {
  const def = affixes.find((a) => a.id === tome.affixId);
  if (!def) return fail(`Unknown affix ${tome.affixId}.`);
  if (!def.slots.includes(gear.slot)) return fail(`${def.name} cannot be applied to ${gear.slot} gear.`);

  const existing = gear.affixes.find((a) => a.affixId === tome.affixId);
  if (existing) {
    if (tome.tier <= existing.tier) {
      return fail(`${gear.name} already has ${def.name} at tier ${existing.tier} or higher.`);
    }
    existing.tier = tome.tier;
    return ok(undefined);
  }
  if (freeSlots(gear) <= 0) return fail(`${gear.name} has no free affix slot.`);
  gear.affixes.push({ affixId: tome.affixId, tier: tome.tier });
  return ok(undefined);
}

export function combineTomePair(a: Tome, b: Tome): Result<{ affixId: string; tier: TomeTier }> {
  if (a.id === b.id) return fail('Pick two different tomes.');
  if (a.affixId !== b.affixId || a.tier !== b.tier) {
    return fail('Only two identical tomes (same affix and tier) can be combined.');
  }
  if (a.tier >= 3) return fail('Tier III is the highest tier.');
  return ok({ affixId: a.affixId, tier: (a.tier + 1) as TomeTier });
}

export function salvageValue(t: Tome): number {
  return BALANCE.essencePerTier[t.tier - 1]!;
}

export function canBuyTome(essence: number, affixId: string, affixes: readonly AffixDef[]): Result {
  if (!affixes.some((a) => a.id === affixId)) return fail(`Unknown affix ${affixId}.`);
  const cost = BALANCE.essenceTomeCost;
  if (essence < cost) return fail(`Need ${cost} Essence; you have ${essence}.`);
  return ok(undefined);
}

export const equipmentPrice = (tier: number): number => tier === 1 ? 4 : 9;
export const PRAYER_COST = 3;
// Weights sum to 100 so the shop can show them directly.
export const PRAYER_ODDS = [
  { item: 'common', weight: 50 },
  { item: 'uncommon', weight: 30 },
  { item: 'rare', weight: 15 },
  { item: 'epic', weight: 4 },
  { item: 'legendary', weight: 1 },
] as const;
