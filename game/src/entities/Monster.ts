import Phaser from 'phaser';
import { newBrain, type Brain } from '../game/combat';
import type { MonsterDef } from '../data/monsters';
import type { NamedPoint } from '../world/map';

export class Monster extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly brain: Brain = newBrain();
  /** Set on the first hit: was the monster still unaware of the player? */
  firstHitUnaware: boolean | null = null;

  constructor(scene: Phaser.Scene, readonly def: MonsterDef, readonly spawn: NamedPoint, x: number, y: number) {
    super(scene, x, y, def.id === 'wolf' ? 'wolf' : 'slime');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = def.hp;
    this.setDepth(4);
  }

  /** Show the telegraph wind-up as a yellow tint. */
  showState(): void {
    if (this.brain.state === 'telegraph') this.setTint(0xffe066);
    else if (this.brain.state !== 'strike') this.clearTint();
  }
}
