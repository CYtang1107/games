import Phaser from 'phaser';
import { newBrain, type Brain } from '../game/combat';
import type { MonsterDef } from '../data/monsters';
import type { NamedPoint } from '../world/map';

export class Monster extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly brain: Brain = newBrain();
  /** Set on the first hit: was the monster still unaware of the player? */
  firstHitUnaware: boolean | null = null;
  /** Game time until which the white hit flash shows. */
  flashUntil = 0;

  constructor(scene: Phaser.Scene, readonly def: MonsterDef, readonly spawn: NamedPoint, x: number, y: number) {
    super(scene, x, y, def.id === 'wolf' ? 'wolf' : 'slime');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = def.hp;
    this.setDepth(4);
  }

  /** Hit feedback: a white flash and a small shove away from the attacker. */
  hit(now: number, fromX: number, fromY: number, shove: number): void {
    this.flashUntil = now + 80;
    const d = new Phaser.Math.Vector2(this.x - fromX, this.y - fromY);
    if (d.lengthSq() > 0) d.setLength(shove);
    this.setPosition(this.x + d.x, this.y + d.y);
  }

  /** Show the alert (light blue), the telegraph wind-up (yellow) and the hit flash (white). */
  showState(now: number): void {
    if (now < this.flashUntil) this.setTintFill(0xffffff);
    else if (this.brain.state === 'telegraph') this.setTint(0xffe066);
    else if (this.brain.state === 'alert') this.setTint(0x9ad0ff);
    else if (this.brain.state !== 'strike') this.clearTint();
  }
}
