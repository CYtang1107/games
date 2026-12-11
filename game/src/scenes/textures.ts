import Phaser from 'phaser';
import { TILE_KINDS, type TileKind } from '../world/map';

type G = Phaser.GameObjects.Graphics;

function speckle(g: G, ox: number, color: number, seed: number): void {
  g.fillStyle(color);
  for (let i = 0; i < 6; i++) {
    const x = (seed * 7 + i * 5) % 15;
    const y = (seed * 3 + i * 11) % 15;
    g.fillRect(ox + x, y, 1, 1);
  }
}

const DRAW: Record<TileKind, (g: G, ox: number) => void> = {
  grass: (g, ox) => { g.fillStyle(0x4c8a3c).fillRect(ox, 0, 16, 16); speckle(g, ox, 0x63a34f, 1); },
  tree: (g, ox) => {
    g.fillStyle(0x4c8a3c).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x6b4a2b).fillRect(ox + 7, 10, 2, 5);
    g.fillStyle(0x24502a).fillCircle(ox + 8, 7, 7);
    g.fillStyle(0x3a7a3a).fillCircle(ox + 6, 5, 3);
  },
  water: (g, ox) => {
    g.fillStyle(0x2f6fa8).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x5a9ad0).fillRect(ox + 2, 4, 5, 1).fillRect(ox + 9, 11, 5, 1);
  },
  bridge: (g, ox) => {
    g.fillStyle(0x8a6a3e).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x6b4f2b);
    for (let y = 3; y < 16; y += 4) g.fillRect(ox, y, 16, 1);
  },
  rock: (g, ox) => { g.fillStyle(0x4a4a52).fillRect(ox, 0, 16, 16); speckle(g, ox, 0x60606a, 2); },
  cave: (g, ox) => { g.fillStyle(0x3a3530).fillRect(ox, 0, 16, 16); speckle(g, ox, 0x4a443d, 3); },
  ore: (g, ox) => {
    g.fillStyle(0x3a3530).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x6c6c74).fillCircle(ox + 8, 9, 6);
    g.fillStyle(0xd08a3c).fillRect(ox + 5, 7, 2, 2).fillRect(ox + 9, 10, 2, 2).fillRect(ox + 8, 5, 1, 1);
  },
  wall: (g, ox) => {
    g.fillStyle(0x7a5a3a).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x5e4329).fillRect(ox, 7, 16, 1).fillRect(ox + 7, 0, 1, 7).fillRect(ox + 3, 8, 1, 8);
  },
  floor: (g, ox) => { g.fillStyle(0xb08a5a).fillRect(ox, 0, 16, 16); g.fillStyle(0x9c784b).fillRect(ox, 15, 16, 1); },
  anvil: (g, ox) => {
    g.fillStyle(0xb08a5a).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x30323a).fillRect(ox + 2, 5, 12, 4).fillRect(ox + 6, 9, 4, 4).fillRect(ox + 4, 13, 8, 2);
  },
};

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** Draw every placeholder texture once. Tile order matches TILE_KINDS. */
export function makeTextures(scene: Phaser.Scene): void {
  bake(scene, 'tiles', 16 * TILE_KINDS.length, 16, (g) => TILE_KINDS.forEach((k, i) => DRAW[k](g, i * 16)));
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
  bake(scene, 'depleted', 16, 16, (g) => {
    g.fillStyle(0x3a3530).fillRect(0, 0, 16, 16);
    g.fillStyle(0x55555c).fillCircle(8, 10, 4);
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
