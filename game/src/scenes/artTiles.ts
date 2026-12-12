import Phaser from 'phaser';
import { ART, ART_KEYS, FOAM_E, FOAM_N, FOAM_S, FOAM_W, type ArtOp } from '../world/tileArt';

/** Texture key of the composed tile strip. Each picture is also a frame named by its ART key. */
export const ART_TEXTURE = 'art';
const SHEET_COLS = 12;
const T = 16;

/** Position of each picture in the strip; the art tilemap layer uses these as tile indices. */
export const ART_INDEX: ReadonlyMap<string, number> = new Map(ART_KEYS.map((k, i) => [k, i]));
const WATER_KEYS = ART_KEYS.filter((k) => k.startsWith('water'));

type Ctx = CanvasRenderingContext2D;

function drawWater(ctx: Ctx, x: number, mask: number, phase: number): void {
  ctx.fillStyle = '#2f6fa8';
  ctx.fillRect(x, 0, T, T);
  ctx.fillStyle = '#3a7cb6';
  ctx.fillRect(x, 6, T, 4);
  // Ripples slide sideways a little each phase, so the river shimmers.
  ctx.fillStyle = '#8cc4ec';
  for (const row of [3, 8, 12]) ctx.fillRect(x + ((row * 5 + phase * 3) % 12), row, 4, 1);
  ctx.fillStyle = '#d8eef8';
  if (mask & FOAM_N) ctx.fillRect(x, 0, T, 2);
  if (mask & FOAM_S) ctx.fillRect(x, T - 2, T, 2);
  if (mask & FOAM_W) ctx.fillRect(x, 0, 2, T);
  if (mask & FOAM_E) ctx.fillRect(x + T - 2, 0, 2, T);
}

const DRAW: Record<'bridge' | 'planks' | 'ore' | 'rubble', (ctx: Ctx, x: number) => void> = {
  bridge(ctx, x) {
    ctx.fillStyle = '#9a7445';
    ctx.fillRect(x, 0, T, T);
    ctx.fillStyle = '#6b4f2b';
    for (let i = 3; i < T; i += 4) ctx.fillRect(x + i, 0, 1, T);
    ctx.fillStyle = '#4a3420';
    ctx.fillRect(x, 0, T, 2);
    ctx.fillRect(x, T - 2, T, 2);
  },
  planks(ctx, x) {
    ctx.fillStyle = '#b08a5a';
    ctx.fillRect(x, 0, T, T);
    ctx.fillStyle = '#93704a';
    for (let row = 3; row < T; row += 4) ctx.fillRect(x, row, T, 1);
    ctx.fillRect(x + 5, 0, 1, 3);
    ctx.fillRect(x + 11, 4, 1, 3);
    ctx.fillRect(x + 3, 8, 1, 3);
    ctx.fillRect(x + 9, 12, 1, 3);
  },
  ore(ctx, x) {
    ctx.fillStyle = '#5c5c66';
    ctx.fillRect(x + 3, 5, 10, 8);
    ctx.fillRect(x + 4, 4, 8, 10);
    ctx.fillStyle = '#80808c';
    ctx.fillRect(x + 4, 5, 5, 3);
    ctx.fillStyle = '#d08a3c';
    ctx.fillRect(x + 5, 9, 2, 2);
    ctx.fillRect(x + 9, 7, 2, 2);
    ctx.fillRect(x + 10, 11, 1, 1);
    ctx.fillStyle = '#ffe0a0';
    ctx.fillRect(x + 9, 7, 1, 1);
  },
  rubble(ctx, x) {
    ctx.fillStyle = '#6a6a72';
    ctx.fillRect(x + 4, 10, 3, 2);
    ctx.fillRect(x + 9, 11, 2, 2);
    ctx.fillRect(x + 7, 8, 2, 1);
  },
};

function paint(scene: Phaser.Scene, ctx: Ctx, ops: readonly ArtOp[], x: number, phase: number): void {
  for (const op of ops) {
    if ('sheet' in op) {
      const img = scene.textures.get(op.sheet).getSourceImage() as CanvasImageSource;
      ctx.drawImage(img, (op.frame % SHEET_COLS) * T, Math.floor(op.frame / SHEET_COLS) * T, T, T, x, 0, T, T);
    } else if (op.draw === 'water') {
      drawWater(ctx, x, op.mask, phase);
    } else {
      DRAW[op.draw](ctx, x);
    }
  }
}

/** Compose every tile picture into one canvas strip. Call once, after the Kenney sheets load. */
export function bakeArtTiles(scene: Phaser.Scene): void {
  if (scene.textures.exists(ART_TEXTURE)) return;
  const tex = scene.textures.createCanvas(ART_TEXTURE, T * ART_KEYS.length, T)!;
  const ctx = tex.getContext();
  ART_KEYS.forEach((k, i) => {
    paint(scene, ctx, ART[k]!, i * T, 0);
    tex.add(k, 0, i * T, 0, T, T);
  });
  tex.refresh();
}

/** Redraw the water pictures for shimmer phase 0–2. */
export function animateWater(scene: Phaser.Scene, phase: number): void {
  const tex = scene.textures.get(ART_TEXTURE) as Phaser.Textures.CanvasTexture;
  const ctx = tex.getContext();
  for (const k of WATER_KEYS) {
    const x = ART_INDEX.get(k)! * T;
    ctx.clearRect(x, 0, T, T);
    paint(scene, ctx, ART[k]!, x, phase);
  }
  tex.refresh();
}
