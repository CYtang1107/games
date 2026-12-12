import type { TrackedEvent } from '../core/events';
import type { TagId } from '../core/types';
import { BALANCE } from './balance';
import { WEAPON_KINDS } from './gear';

/** Tag points earned from one event. Ordinary actions earn a little; skilled ones earn more. */
export function tagGains(e: TrackedEvent): Partial<Record<TagId, number>> {
  switch (e.type) {
    case 'Kill': {
      const g: Partial<Record<TagId, number>> = { aggression: 1 };
      if (e.firstStrike) g.stealth = 3;
      if (e.lowHp) g.endurance = 3;
      if (e.sinceLastKillMs <= BALANCE.chainKillMs) g.aggression = (g.aggression ?? 0) + 2;
      return g;
    }
    case 'Dodge':
      return { evasion: e.perfect ? 3 : 1 };
    case 'Block':
      return { guard: e.parry ? 3 : 1 };
    case 'CriticalHit':
      return { precision: 2 };
    case 'FishCaught':
      return e.waitMs >= BALANCE.patientWaitMs ? { water: 1, patience: 2 } : { water: 1 };
    case 'OreMined':
      return { earth: 1 };
    case 'WeaponHit':
      return WEAPON_KINDS.includes(e.weapon) ? { [e.weapon]: 1 } : {};
    default:
      return {};
  }
}
