import { WEAPON_KINDS } from '../data/gear';
import type { TrackedEvent } from './events';

/** Which play count an event adds one to (for the AI skill summary), or null. */
export function tallyKey(e: TrackedEvent): string | null {
  switch (e.type) {
    case 'Kill': return 'kills';
    case 'Block': return e.parry ? 'parries' : 'blocks';
    case 'Dodge': return 'rolls';
    case 'FishCaught': return 'fish';
    case 'OreMined': return 'ore';
    case 'Crafted': return 'crafts';
    case 'WeaponHit': return WEAPON_KINDS.includes(e.weapon) ? `hits.${e.weapon}` : null;
    default: return null;
  }
}
