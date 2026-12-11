import Phaser from 'phaser';
import { TILE_KINDS } from '../world/map';

type G = Phaser.GameObjects.Graphics;

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** Draw every placeholder texture once. Tile order matches TILE_KINDS. */
export function makeTextures(scene: Phaser.Scene): void {
  bake(scene, 'shield', 7, 9, (g) => {
    g.fillStyle(0x5a6a80).fillRect(0, 0, 7, 6).fillTriangle(0, 6, 7, 6, 3.5, 9);
    g.fillStyle(0xc8d4e4).fillRect(1, 1, 5, 4);
    g.fillStyle(0x7fd0ff).fillRect(3, 1, 1, 6);
  });
  // The hidden collision layer needs a tileset; its pictures are never shown.
  if (!scene.textures.exists('kinds')) scene.textures.createCanvas('kinds', 16 * TILE_KINDS.length, 16);
  // A stone waystone, base at the bottom. The rune is a separate white layer, tinted when attuned.
  bake(scene, 'shrine', 12, 22, (g) => {
    g.fillStyle(0x3c4250).fillRect(0, 18, 12, 4);
    g.fillStyle(0x6a7284).fillRect(2, 4, 8, 15).fillTriangle(2, 4, 10, 4, 6, 0);
    g.fillStyle(0x8a94a8).fillRect(2, 4, 3, 15);
    g.fillStyle(0x2a2e38).fillRect(5, 8, 2, 7);
  });
  bake(scene, 'shrine_rune', 12, 22, (g) => {
    g.fillStyle(0xffffff).fillRect(5, 8, 2, 7).fillRect(4, 10, 4, 1);
  });
  bake(scene, 'shadow', 12, 5, (g) => {
    g.fillStyle(0x000000, 0.35).fillEllipse(6, 2.5, 12, 5);
  });
  bake(scene, 'crown', 9, 6, (g) => {
    g.fillStyle(0xffd040).fillRect(0, 2, 9, 4).fillRect(0, 0, 1, 2).fillRect(4, 0, 1, 2).fillRect(8, 0, 1, 2);
    g.fillStyle(0xd04040).fillRect(4, 3, 1, 1);
  });
  // A soft white disc. Lighting erases it from the darkness; torches also add it in orange as a glow.
  if (!scene.textures.exists('light')) {
    const tex = scene.textures.createCanvas('light', 64, 64)!;
    const ctx = tex.getContext();
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    tex.refresh();
    // Smooth when scaled up: with the game's pixel-art (nearest) filtering, light pools look blocky.
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  bake(scene, 'spark', 2, 2, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
  });
  bake(scene, 'swing', 20, 20, (g) => {
    g.lineStyle(2, 0xffffff, 0.9).beginPath().arc(10, 10, 8, -1.2, 1.2).strokePath();
  });
  bake(scene, 'bobber', 4, 4, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 4, 2);
    g.fillStyle(0xe04040).fillRect(0, 2, 4, 2);
  });
  bake(scene, 'gate', 16, 16, (g) => {
    g.fillStyle(0x3a1a5a).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0xb070ff).strokeEllipse(8, 8, 13, 15);
    g.fillStyle(0xe0c0ff).fillRect(7, 6, 2, 4);
  });
  bake(scene, 'gate_trial', 16, 16, (g) => {
    g.fillStyle(0x5a1a1a).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0xffc040).strokeEllipse(8, 8, 13, 15);
    g.fillStyle(0xffe08a).fillRect(7, 6, 2, 4);
  });
  bake(scene, 'portal_home', 16, 16, (g) => {
    g.fillStyle(0x12304a).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0x7fd0ff).strokeEllipse(8, 8, 13, 15);
  });
  bake(scene, 'portal_clear', 16, 16, (g) => {
    g.fillStyle(0xfff4c0).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0xffc040).strokeEllipse(8, 8, 13, 15);
  });
  bake(scene, 'trap', 12, 12, (g) => {
    g.lineStyle(1, 0xe8e8e8).strokeCircle(6, 6, 5);
    g.fillStyle(0xc0c0c0).fillTriangle(6, 1, 4, 6, 8, 6).fillTriangle(6, 11, 4, 6, 8, 6);
  });
}
