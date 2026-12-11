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
  // The hidden collision layer needs a tileset; its pictures are never shown.
  if (!scene.textures.exists('kinds')) scene.textures.createCanvas('kinds', 16 * TILE_KINDS.length, 16);
  bake(scene, 'player', 12, 14, (g) => {
    g.fillStyle(0x2b3a67).fillRect(2, 6, 8, 7);
    g.fillStyle(0xf1c27d).fillRect(3, 1, 6, 5);
    g.fillStyle(0x1b1b1b).fillRect(4, 3, 1, 1).fillRect(7, 3, 1, 1);
    g.fillStyle(0x9ad0ff).fillRect(2, 6, 8, 1);
  });
  bake(scene, 'slime', 14, 10, (g) => {
    g.fillStyle(0x58c05a).fillEllipse(7, 6, 14, 9);
    g.fillStyle(0xa8f0a0).fillRect(4, 3, 2, 1);
    g.fillStyle(0x10301a).fillRect(4, 5, 1, 2).fillRect(9, 5, 1, 2);
  });
  bake(scene, 'wolf', 16, 11, (g) => {
    g.fillStyle(0x8a8f98).fillRect(2, 3, 11, 6).fillRect(11, 1, 5, 5);
    g.fillStyle(0x6a6f78).fillRect(2, 9, 2, 2).fillRect(10, 9, 2, 2).fillRect(0, 3, 3, 2);
    g.fillStyle(0xffe066).fillRect(14, 2, 1, 1);
  });
  bake(scene, 'swing', 20, 20, (g) => {
    g.lineStyle(2, 0xffffff, 0.9).beginPath().arc(10, 10, 8, -1.2, 1.2).strokePath();
  });
  bake(scene, 'bobber', 4, 4, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 4, 2);
    g.fillStyle(0xe04040).fillRect(0, 2, 4, 2);
  });
  bake(scene, 'boar', 16, 11, (g) => {
    g.fillStyle(0x7a4a2a).fillRect(1, 3, 13, 6).fillRect(12, 2, 4, 5);
    g.fillStyle(0x5a3418).fillRect(2, 9, 2, 2).fillRect(10, 9, 2, 2);
    g.fillStyle(0xf0e0c0).fillRect(15, 6, 1, 2);
    g.fillStyle(0x1b1b1b).fillRect(13, 3, 1, 1);
  });
  bake(scene, 'imp', 12, 12, (g) => {
    g.fillStyle(0x6a6478).fillRect(2, 3, 8, 8);
    g.fillStyle(0x4a4458).fillRect(1, 1, 2, 3).fillRect(9, 1, 2, 3);
    g.fillStyle(0xff7050).fillRect(4, 5, 1, 1).fillRect(7, 5, 1, 1);
  });
  bake(scene, 'slime_king', 16, 13, (g) => {
    g.fillStyle(0x3aa040).fillEllipse(8, 8, 16, 10);
    g.fillStyle(0xffd040).fillRect(4, 0, 8, 3).fillRect(4, 0, 2, 4).fillRect(7, 0, 2, 4).fillRect(10, 0, 2, 4);
    g.fillStyle(0x10301a).fillRect(5, 7, 1, 2).fillRect(10, 7, 1, 2);
  });
  bake(scene, 'warden', 16, 16, (g) => {
    g.fillStyle(0x6c6c74).fillRect(3, 2, 10, 12);
    g.fillStyle(0x50505a).fillRect(0, 5, 3, 7).fillRect(13, 5, 3, 7).fillRect(4, 14, 3, 2).fillRect(9, 14, 3, 2);
    g.fillStyle(0x7fd0ff).fillRect(5, 5, 2, 2).fillRect(9, 5, 2, 2);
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
