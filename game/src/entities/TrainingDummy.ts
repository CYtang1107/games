import Phaser from 'phaser';
import type { MonsterDef } from '../data/monsters';
import { Monster } from './Monster';

export const DUMMY_TEXTURE = 'training_dummy';
/** The wind-up before a practice swing: a clear red tell. */
export const DUMMY_WINDUP_MS = 800;
/** One swing every this long while the guard or parry step is active and the player is near. */
export const DUMMY_SWING_MS = 3000;

/** Never in the monster data: it gives no XP, drops or tags, and never dies. */
const DUMMY_DEF: MonsterDef = { id: 'training_dummy', name: 'Training Dummy', rank: 'E', hp: 1, damage: 0, xp: 0, boss: false };

/** Is this "monster" the training dummy? Its hits never reach GameCore. */
export const isDummy = (m: Monster): m is TrainingDummy => (m as unknown as { dummy?: boolean }).dummy === true;

/** A straw dummy on a post, 16 x 16, drawn once. */
function ensureTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(DUMMY_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x5a3a22).fillRect(7, 10, 2, 6);            // post
  g.fillStyle(0x6b4428).fillRect(1, 6, 14, 2);            // cross bar (arms)
  g.fillStyle(0xd9b45a).fillRect(4, 5, 8, 8);             // straw body
  g.fillStyle(0xb38b3c).fillRect(4, 8, 8, 1).fillRect(4, 11, 8, 1); // rope ties
  g.fillStyle(0xe8c978).fillRect(5, 0, 6, 5);             // head
  g.fillStyle(0x7a2f2a).fillRect(6, 2, 1, 1).fillRect(9, 2, 1, 1); // painted eyes
  g.fillStyle(0xf3dc95).fillRect(5, 5, 1, 7).fillRect(1, 6, 1, 1).fillRect(14, 6, 1, 1); // straw tufts
  g.generateTexture(DUMMY_TEXTURE, 16, 16);
  g.destroy();
}

/**
 * The training dummy by the home house. It takes hits with a flash, a wobble and damage numbers, never dies,
 * and is solid. While the guard or parry quest is active it winds up (red) and swings at a near player.
 */
export class TrainingDummy extends Monster {
  readonly dummy = true;
  /** Game time the current wind-up began, or null. */
  windupAt: number | null = null;
  /** Game time the next wind-up may begin. */
  nextSwingAt = 0;
  private wobble = 0;
  private wobbleClock = 0;
  private readonly tell: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string) {
    ensureTexture(scene);
    super(scene, DUMMY_DEF, { id: 'training_dummy', x: Math.floor(x / 16), y: Math.floor(y / 16) }, x, y, 1, DUMMY_TEXTURE);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setImmovable(true);
    body.moves = false;
    this.tell = scene.add.graphics().setDepth(2.8);
    this.label = scene.add.text(x, y - 11, label, {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffe394', backgroundColor: '#251c33', padding: { x: 2, y: 1 },
    }).setOrigin(0.5, 1).setDepth(4).setVisible(false);
  }

  /** A hit: white flash and a wobble. */
  struck(now: number): void {
    this.flashUntil = now + 80;
    this.wobble = 16;
    this.wobbleClock = 0;
  }

  /** The swing itself: a hard lean toward the player. */
  swing(towardX: number): void {
    this.wobble = 24;
    this.wobbleClock = 0;
    this.setFlipX(towardX < this.x);
  }

  /** Draw the red tell while winding up; `now` is game time. */
  showTell(now: number): void {
    this.tell.clear();
    if (this.windupAt === null) return;
    const k = Math.min(1, (now - this.windupAt) / DUMMY_WINDUP_MS);
    this.tell.fillStyle(0xff3a2a, 0.12 + 0.18 * k).fillCircle(this.x, this.y + 2, 10 + 16 * k);
    this.tell.lineStyle(1, 0xff6a50, 0.9).strokeCircle(this.x, this.y + 2, 26);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.wobbleClock += delta;
    this.wobble *= Math.pow(0.9, delta / 16);
    if (this.wobble < 0.3) this.wobble = 0;
    this.setAngle(this.wobble * Math.sin(this.wobbleClock / 45));
    // Winding up: leaning back, away from the player.
    if (this.windupAt !== null) this.setAngle((this.flipX ? 1 : -1) * 10);
  }

  /** Clear the hit flash or tell tint; `now` is game time. */
  showTint(now: number): void {
    if (now < this.flashUntil) this.setTintFill(0xffffff);
    else if (this.windupAt !== null) this.setTint(0xff5a48);
    else this.clearTint();
  }

  destroy(fromScene?: boolean): void {
    this.tell?.destroy();
    this.label?.destroy();
    super.destroy(fromScene);
  }
}
