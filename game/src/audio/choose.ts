import type { Notice } from '../core/notices';
import type { TrackId } from './music';
import type { SfxId } from './sounds';

export interface TrackInputs {
  inGate: boolean;
  bossNear: boolean;
  night: boolean;
  dead: boolean;
  /** The overworld region the player is in (home when absent). */
  region?: string;
  /** Inside the Ascension Tower (Endless or a Weekly Climb). */
  tower?: boolean;
  /** On one of the tower's boss floors. */
  bossFloor?: boolean;
  /** Behind the First Gate. */
  finale?: boolean;
  /** On the title screen. */
  title?: boolean;
}

/** The track for where the player is: title, the tower, a gate, the Highlands, the coast, or home by day or night. */
export function pickTrack(o: TrackInputs): TrackId | null {
  if (o.dead) return null;
  if (o.title) return 'title';
  if (o.finale) return o.bossNear ? 'boss' : 'tower';
  if (o.inGate && o.tower) return o.bossFloor || o.bossNear ? 'boss' : 'tower';
  if (o.inGate) return o.bossNear ? 'boss' : 'gate';
  if (o.region === 'ash') return 'ash';
  if (o.region === 'coast') return 'coast';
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
    case 'codexMilestone': return 'lootRare';
    default: return null;
  }
}
