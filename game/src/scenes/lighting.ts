import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../game/tuning';

export interface Light {
  x: number;
  y: number;
  radius: number;
}

const LIGHT_SIZE = 64; // the 'light' texture's width
/**
 * Extra darkness around the view. The camera's view is only updated after the scene's update,
 * so the layer is placed from last frame's view; the margin covers that frame's camera movement.
 */
const MARGIN = 32;

/** A layer of darkness over the view, with soft holes erased where lights are. */
export class Lighting {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly stamp: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene, private readonly color: number) {
    // In world space (scroll factor 1), so the light pools stay fixed to the world as the camera moves.
    this.rt = scene.add.renderTexture(0, 0, VIEW_W + 2 * MARGIN, VIEW_H + 2 * MARGIN).setOrigin(0).setDepth(20);
    // Zoomed in, the darkness is scaled up; linear filtering keeps the light pools soft instead of blocky.
    this.rt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.stamp = scene.make.image({ key: 'light', add: false });
  }

  /** Redraw for this frame. Darkness 0 hides the layer. Lights are in world pixels. */
  draw(darkness: number, lights: readonly Light[]): void {
    const on = darkness > 0.01;
    this.rt.setVisible(on);
    if (!on) return;
    const view = this.scene.cameras.main.worldView;
    const ox = Math.floor(view.x - MARGIN);
    const oy = Math.floor(view.y - MARGIN);
    this.rt.setPosition(ox, oy);
    this.rt.clear().fill(this.color, darkness);
    const w = this.rt.width;
    const h = this.rt.height;
    for (const l of lights) {
      const sx = l.x - ox;
      const sy = l.y - oy;
      if (sx < -l.radius || sy < -l.radius || sx > w + l.radius || sy > h + l.radius) continue;
      this.stamp.setScale((l.radius * 2) / LIGHT_SIZE);
      this.rt.erase(this.stamp, sx, sy);
    }
  }
}
