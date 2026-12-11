import { BALANCE } from '../data/balance';
import { TAGS, type BehaviourState, type TagId } from './types';

/**
 * Adds tag points. Returns one entry per threshold crossed, in tag order,
 * so the caller can generate one skill per entry.
 */
export function applyTags(b: BehaviourState, gains: Partial<Record<TagId, number>>): TagId[] {
  const crossed: TagId[] = [];
  const thresholds = BALANCE.tagThresholds;
  for (const tag of TAGS) {
    const gain = gains[tag];
    if (!(gain !== undefined && gain > 0)) continue;
    b.tags[tag] += gain;
    while (b.thresholdsHit[tag] < thresholds.length && b.tags[tag] >= thresholds[b.thresholdsHit[tag]]!) {
      b.thresholdsHit[tag] += 1;
      crossed.push(tag);
    }
  }
  return crossed;
}
