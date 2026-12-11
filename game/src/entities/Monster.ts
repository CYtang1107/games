import Phaser from 'phaser';
import { newBrain, type Brain } from '../game/combat';
import type { MonsterDef } from '../data/monsters';
import type { NamedPoint } from '../world/map';

const TEXTURE: Record<string, string> = {
  slime: 'slime', wolf: 'wolf', boar: 'boar', stone_imp: 'imp', slime_king: 'slime_king', stone_warden: 'warden',
};

export class Monster extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly brain: Brain = newBrain();
  /** Set on the first hit: was the monster still unaware of the player? */
  firstHitUnaware: boolean | null = null;
  /** Game time until which the white hit flash shows. */
  flashUntil = 0;
  private slowUntil = 0;
  private slowFactor = 1;

  constructor(
    scene: Phaser.Scene, readonly def: MonsterDef, readonly spawn: NamedPoint, x: number, y: number,
    readonly size = 1,
  ) {
    super(scene, x, y, TEXTURE[def.id] ?? 'slime');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = def.hp;
    this.setScale(size);
    this.setDepth(4);
  }

  /** Hit feedback: a white flash and a shove away from the attacker. */
  hit(now: number, fromX: number, fromY: number, shove: number, canStand?: (x: number, y: number) => boolean): void {
    this.flashUntil = now + 80;
    const d = new Phaser.Math.Vector2(this.x - fromX, this.y - fromY);
    if (d.lengthSq() > 0) d.setLength(shove);
    const nx = this.x + d.x;
    const ny = this.y + d.y;
    // No shove into a wall: the monster would end up inside the tile.
    if (!canStand || canStand(nx, ny)) this.setPosition(nx, ny);
  }

  /** Slow the monster to `factor` of its speed until game time `until`. */
  slow(until: number, factor: number): void {
    this.slowUntil = Math.max(this.slowUntil, until);
    this.slowFactor = Math.min(this.slowFactor, factor);
  }

  speedFactor(now: number): number {
    if (now >= this.slowUntil) this.slowFactor = 1;
    return this.slowFactor;
  }

  /** Flash (white), telegraph (yellow), slowed (blue-violet), alert (light blue). */
  showState(now: number): void {
    if (now < this.flashUntil) this.setTintFill(0xffffff);
    else if (this.brain.state === 'telegraph') this.setTint(0xffe066);
    else if (now < this.slowUntil) this.setTint(0x8090ff);
    else if (this.brain.state === 'alert') this.setTint(0x9ad0ff);
    else if (this.brain.state !== 'strike') this.clearTint();
  }
}
