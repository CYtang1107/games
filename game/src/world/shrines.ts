import { STARTING_SHRINE } from '../core/state';
import type { Point } from './map';

/** A waystone the player can attune to and respawn beside. x and y are its tile on the region's map. */
export interface Shrine {
  id: string;
  name: string;
  x: number;
  y: number;
}

/** The home region's shrines. Each future town or village adds its own list with ids like `town:name`. */
export const HOME_SHRINES: readonly Shrine[] = [
  { id: STARTING_SHRINE, name: 'Home', x: 14, y: 26 },
  { id: 'home:riverside', name: 'Riverside', x: 28, y: 14 },
  { id: 'home:cave', name: 'Cave Mouth', x: 43, y: 14 },
];

/** The Ashen Highlands' shrines: in Emberfall, under the basalt ridge, and by the caldera. */
export const ASH_SHRINES: readonly Shrine[] = [
  { id: 'ash:emberfall', name: 'Emberfall', x: 13, y: 23 },
  { id: 'ash:ridge', name: 'Basalt Ridge', x: 38, y: 12 },
  { id: 'ash:caldera', name: 'Caldera', x: 38, y: 26 },
];

/** The Sunken Coast's shrines: in Saltmere, inside the wreck on the reef, and under the lighthouse. */
export const COAST_SHRINES: readonly Shrine[] = [
  { id: 'coast:saltmere', name: 'Saltmere', x: 13, y: 23 },
  { id: 'coast:reef', name: 'Wreck Reef', x: 24, y: 3 },
  { id: 'coast:lighthouse', name: 'Lighthouse', x: 40, y: 4 },
];

/** Where the player stands after respawning: the tile just below the shrine. */
export function respawnTile(s: Shrine): Point {
  return { x: s.x, y: s.y + 1 };
}

/**
 * The shrines the death screen offers: the attuned ones this map has, nearest to `from` first.
 * If none here are attuned (only a hand-edited save can do that), the map's first shrine is offered.
 */
export function respawnChoices(attuned: readonly string[], shrines: readonly Shrine[], from: Point): Shrine[] {
  const d = (s: Shrine) => (s.x - from.x) ** 2 + (s.y - from.y) ** 2;
  const out = shrines.filter((s) => attuned.includes(s.id)).sort((a, b) => d(a) - d(b));
  if (out.length > 0 || shrines.length === 0) return out;
  return [shrines[0]!];
}
