import Phaser from 'phaser';
import type { MapMarker, MapView } from '../game/runtime';
import { FOG_COLOR, MAP_COLORS } from '../world/mapView';

export const MARKER_COLORS: Readonly<Record<MapMarker['kind'], number>> = {
  gate: 0xc080ff, trial: 0xffe08a, anvil: 0xff9a40, draw: 0xff7adc, rift: 0xff5f8a, finale: 0xffffc0, ore: 0xe0a050, spent: 0x707070,
  chest: 0xffbf49, deeper: 0xce8dff, portal: 0x7fd0ff, clear: 0xfff0a0, boss: 0xff4040, shrine: 0x7fe8ff, shrine_off: 0x56607a, road: 0xffb070,
};

/**
 * Paint the terrain at one pixel per tile, with unexplored tiles in fog, and return the texture key.
 * Each map size gets its own canvas, so an image showing one map never sees another's texture removed.
 */
export function paintMap(scene: Phaser.Scene, view: MapView): string {
  const { grid } = view;
  const key = `map-${grid.width}x${grid.height}`;
  const tex = (scene.textures.exists(key)
    ? scene.textures.get(key)
    : scene.textures.createCanvas(key, grid.width, grid.height)) as Phaser.Textures.CanvasTexture;
  const ctx = tex.getContext();
  const img = ctx.createImageData(grid.width, grid.height);
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const kind = grid.tiles[y]![x]!;
      const c = view.known(x, y) ? view.colors?.[kind] ?? MAP_COLORS[kind] : FOG_COLOR;
      const i = (y * grid.width + x) * 4;
      img.data[i] = (c >> 16) & 255;
      img.data[i + 1] = (c >> 8) & 255;
      img.data[i + 2] = c & 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return key;
}

/** Draw the markers and the blinking player dot over a map drawn at (ox, oy), `scale` px per tile. */
export function drawMarkers(
  g: Phaser.GameObjects.Graphics, view: MapView, ox: number, oy: number, scale: number, time: number, dot: number,
): void {
  for (const m of view.markers) {
    g.fillStyle(MARKER_COLORS[m.kind]).fillRect(ox + (m.x + 0.5) * scale - dot / 2, oy + (m.y + 0.5) * scale - dot / 2, dot, dot);
  }
  const blink = 0.55 + 0.45 * Math.sin(time / 160);
  g.fillStyle(0xffffff, blink).fillRect(ox + view.player.x * scale - dot / 2, oy + view.player.y * scale - dot / 2, dot + 1, dot + 1);
}
