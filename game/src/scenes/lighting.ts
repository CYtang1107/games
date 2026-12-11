import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../game/tuning';

export interface Light {
  x: number;
  y: number;
  radius: number;
}

const LIGHT_SIZE = 64; // the 'light' texture's width

/** A screen-sized layer of darkness with soft holes erased where lights are. */
export class Lighting {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly stamp: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene, private readonly color: number) {
    this.rt = scene.add.renderTexture(0, 0, VIEW_W, VIEW_H).setOrigin(0).setScrollFactor(0).setDepth(20);
    this.stamp = scene.make.image({ key: 'light', add: false });
  }

  /** Redraw for this frame. Darkness 0 hides the layer. Lights are in world pixels. */
  draw(darkness: number, lights: readonly Light[]): void {
    const on = darkness > 0.01;
    this.rt.setVisible(on);
    if (!on) return;
    const view = this.scene.cameras.main.worldView;
    this.rt.clear().fill(this.color, darkness);
    for (const l of lights) {
      const sx = l.x - view.x;
      const sy = l.y - view.y;
      if (sx < -l.radius || sy < -l.radius || sx > VIEW_W + l.radius || sy > VIEW_H + l.radius) continue;
      this.stamp.setScale((l.radius * 2) / LIGHT_SIZE);
      this.rt.erase(this.stamp, sx, sy);
    }
  }
}
