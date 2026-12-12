import Phaser from 'phaser';

const WADDLE_DEG = 7;
const WADDLE_MS = 55;
const SHADOW_DEPTH = 1.5;

/**
 * How a character looks beyond its frame: a soft ground shadow, an optional crown, a waddle
 * while it moves, and facing the way it moves. Only rotation is used: arcade physics ignores it,
 * while scaling would resize the physics body every frame.
 */
export class Look {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly crown: Phaser.GameObjects.Image | null;
  private clock = 0;
  /** While true (the player is down), the sprite keeps its own angle: no waddle, no turning. */
  fallen = false;

  constructor(private readonly sprite: Phaser.Physics.Arcade.Sprite, crowned = false) {
    const s = sprite.scale;
    this.shadow = sprite.scene.add.image(sprite.x, sprite.y, 'shadow').setScale(s).setDepth(SHADOW_DEPTH);
    this.crown = crowned ? sprite.scene.add.image(sprite.x, sprite.y, 'crown').setScale(s).setDepth(sprite.depth + 0.1) : null;
  }

  update(delta: number): void {
    const sp = this.sprite;
    const body = sp.body as Phaser.Physics.Arcade.Body | null;
    const vx = body?.velocity.x ?? 0;
    const vy = body?.velocity.y ?? 0;
    const moving = vx * vx + vy * vy > 25;
    this.clock = moving ? this.clock + delta : 0;
    if (!this.fallen) {
      sp.setAngle(moving ? Math.sin(this.clock / WADDLE_MS) * WADDLE_DEG : 0);
      if (Math.abs(vx) > 1) sp.setFlipX(vx < 0);
    }
    this.shadow.setPosition(sp.x, sp.y + 7 * sp.scale).setVisible(sp.visible);
    this.crown?.setPosition(sp.x, sp.y - 9 * sp.scale).setAngle(sp.angle);
  }

  destroy(): void {
    this.shadow.destroy();
    this.crown?.destroy();
  }
}
