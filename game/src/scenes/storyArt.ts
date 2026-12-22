import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../game/tuning';

/** The painted sky and hills of the story panels, shared by the intro and the ending. */
type G = Phaser.GameObjects.Graphics;

/** A fixed scatter (so the stars stay put between panels and runs). */
export function scatter(n: number, seed: number): { x: number; y: number; r: number }[] {
  let a = seed;
  const next = () => ((a = (a * 1103515245 + 12345) >>> 0) / 0x100000000);
  return Array.from({ length: n }, () => ({ x: next(), y: next(), r: next() }));
}

export function paintSky(g: G, top: number, bottom: number, stars = 1): void {
  const bands = 18;
  const a = Phaser.Display.Color.IntegerToColor(top);
  const b = Phaser.Display.Color.IntegerToColor(bottom);
  for (let k = 0; k < bands; k++) {
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, bands - 1, k);
    g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b)).fillRect(0, Math.floor((k * VIEW_H) / bands), VIEW_W, Math.ceil(VIEW_H / bands) + 1);
  }
  for (const s of scatter(70, 7)) {
    g.fillStyle(0xdfe8ff, (0.3 + s.r * 0.6) * stars).fillRect(Math.floor(s.x * VIEW_W), Math.floor(s.y * 150), 1, 1);
  }
}

/** Ridges: a jagged line of hills filled down to the bottom. */
export function paintRidge(g: G, base: number, height: number, color: number, seed: number): void {
  const pts = scatter(12, seed);
  const poly: Phaser.Types.Math.Vector2Like[] = [{ x: 0, y: VIEW_H }];
  pts.forEach((p, k) => poly.push({ x: (k / (pts.length - 1)) * VIEW_W, y: base - p.r * height }));
  poly.push({ x: VIEW_W, y: VIEW_H });
  g.fillStyle(color).fillPoints(poly, true);
}
