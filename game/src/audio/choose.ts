import type { Notice } from '../core/notices';
import type { TrackId } from './music';
import type { SfxId } from './sounds';

export function pickTrack(o: { inGate: boolean; bossNear: boolean; night: boolean; dead: boolean }): TrackId | null {
  if (o.dead) return null;
  if (o.inGate) return o.bossNear ? 'boss' : 'gate';
  return o.night ? 'night' : 'day';
}

const RARE = ['rare', 'epic', 'legendary'];

/** The sound a System notice makes, if any. */
export function noticeSound(n: Notice): SfxId | null {
  switch (n.type) {
    case 'levelUp': return 'levelUp';
    case 'rankUp': return 'rankUp';
    case 'skillUnlocked': return 'skillNew';
    case 'gearGained': return RARE.includes(n.gear.rarity) ? 'lootRare' : 'loot';
    case 'tomeGained': return n.tome.tier >= 2 ? 'lootRare' : 'loot';
    case 'gateOpened': return 'gateOpen';
    case 'questDone': return 'attune';
    default: return null;
  }
}
