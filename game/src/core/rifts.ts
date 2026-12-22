import type { RegionId } from '../world/regions';
import { Rng } from './rng';
import { isSolid, type Grid, type Point } from '../world/map';

/**
 * Rifts: once a day a tear opens somewhere in each region. Breaking its seal brings three waves of that
 * region's monsters, the last led by an elite; clearing them closes it until tomorrow. Pure rules.
 */
export const RIFT_LEVEL = 3;
export const RIFT_WAVES = 3;
/** Walking this far (tiles) from an open rift lets it close over: the waves start again next time. */
export const RIFT_LEAVE = 14;
export const RIFT_REWARD: Record<RegionId, { essence: number; tier: 1 | 2; mythril: number }> = {
  home: { essence: 6, tier: 1, mythril: 0 }, ash: { essence: 12, tier: 1, mythril: 1 }, coast: { essence: 20, tier: 2, mythril: 2 },
};

export interface RiftFoe { monsterId: string; elite: boolean }

/** The monsters of wave 1, 2 or 3. */
export function riftWave(wave: number, kinds: readonly string[]): RiftFoe[] {
  const weak = kinds[0]!;
  const strong = kinds[1] ?? weak;
  if (wave === 1) return [weak, weak, strong].map((monsterId) => ({ monsterId, elite: false }));
  if (wave === 2) return [weak, strong, weak, strong].map((monsterId) => ({ monsterId, elite: false }));
  return [{ monsterId: strong, elite: true }, { monsterId: weak, elite: false }, { monsterId: weak, elite: false }];
}

/**
 * Where today's rift is: the same tile all day. It needs open ground two tiles around (room to fight) and keeps
 * 9 tiles from the town and 4 from everything in `avoid` (gates, shrines, roads). Null when a map has no such tile.
 */
export function riftSpot(grid: Grid, day: number, region: string, town: Point, avoid: readonly Point[]): Point | null {
  const spots: Point[] = [];
  for (let y = 3; y < grid.height - 3; y++) {
    for (let x = 3; x < grid.width - 3; x++) {
      if (Math.hypot(x - town.x, y - town.y) < 9 || avoid.some((p) => Math.hypot(x - p.x, y - p.y) < 4)) continue;
      let open = true;
      for (let dy = -2; dy <= 2 && open; dy++) for (let dx = -2; dx <= 2 && open; dx++) open = !isSolid(grid, x + dx, y + dy);
      if (open) spots.push({ x, y });
    }
  }
  if (!spots.length) return null;
  const seed = [...region].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, day * 7919);
  return spots[new Rng(seed).int(0, spots.length - 1)]!;
}
