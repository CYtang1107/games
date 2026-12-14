import Phaser from 'phaser';
import { newBrain, type Brain } from '../game/combat';
import type { MonsterDef } from '../data/monsters';
import type { NamedPoint } from '../world/map';
import { DUNGEON } from '../world/tileArt';
import { Look } from './look';

interface MonsterLook { frame: number; tint?: number; crown?: boolean }

/** Each monster's Kenney frame. Stone monsters are tinted grey; the Slime King wears a crown. */
const LOOKS: Record<string, MonsterLook> = {
  slime: { frame: DUNGEON.slime },
  wolf: { frame: DUNGEON.hornedBeast },
  boar: { frame: DUNGEON.beast },
  stone_imp: { frame: DUNGEON.cyclops, tint: 0xb4b4c4 },
  slime_king: { frame: DUNGEON.slime, crown: true },
  stone_warden: { frame: DUNGEON.knight, tint: 0x9a9aac },
  cave_bat: { frame: DUNGEON.bat },
  ember_crab: { frame: DUNGEON.crab },
  hive_drone: { frame: DUNGEON.spider, tint: 0xd7b25a },
  void_acolyte: { frame: DUNGEON.hooded, tint: 0x9a88d8 },
  lantern_wraith: { frame: DUNGEON.ghost, tint: 0xffe2a0, crown: true },
  bell_colossus: { frame: DUNGEON.cyclops, tint: 0xd9a066, crown: true },
  hive_sovereign: { frame: DUNGEON.spider, tint: 0xf0c040, crown: true },
  eclipse_monarch: { frame: DUNGEON.wizard, tint: 0xb79cff, crown: true },
};
const FALLBACK: MonsterLook = { frame: DUNGEON.slime };

export class Monster extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly brain: Brain = newBrain();
  /** Set on the first hit: was the monster still unaware of the player? */
  firstHitUnaware: boolean | null = null;
  /** Game time until which the white hit flash shows. */
  flashUntil = 0;
  /** Game time until which a parried monster reels (for its dazed tint). */
  staggerUntil = 0;
  /** Game time of the first damage taken (boss fight time), or null. */
  firstDamageAt: number | null = null;
  private slowUntil = 0;
  private slowFactor = 1;
  private readonly baseTint: number | null;
  /** The monster's own colour (null: none), for pictures of it. */
  get restingTint(): number | null { return this.baseTint; }
  private look!: Look;

  constructor(
    scene: Phaser.Scene, readonly def: MonsterDef, readonly spawn: NamedPoint, x: number, y: number,
    readonly size = 1, skin?:string,
  ) {
    super(scene, x, y, 'dungeon', (LOOKS[def.id] ?? FALLBACK).frame);
    const look = LOOKS[def.id] ?? FALLBACK;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = def.hp;
    if(skin)this.setTexture(skin);
    this.baseTint = skin ? null : look.tint ?? null;
    this.setScale(size);
    this.setDepth(4);
    (this.body as Phaser.Physics.Arcade.Body).setSize(12, 10).setOffset(2, 6);
    this.restTint();
    this.look = new Look(this, !skin && look.crown === true);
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
    else if (now < this.staggerUntil) this.setTint(0xb8b8b8);
    else if (this.brain.state === 'telegraph') this.setTint(0xffe066);
    else if (now < this.slowUntil) this.setTint(0x8090ff);
    else if (this.brain.state === 'alert') this.setTint(0x9ad0ff);
    else if (this.brain.state !== 'strike') this.restTint();
  }

  /** Back to the monster's own colour (grey for stone monsters). */
  private restTint(): void {
    if (this.baseTint === null) this.clearTint();
    else this.setTint(this.baseTint);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.look.update(delta);
    if(this.brain.state==='telegraph') this.setAngle(this.flipX ? 13 : -13);
    if(this.brain.state==='strike') this.setAngle(this.flipX ? -21 : 21);
  }

  destroy(fromScene?: boolean): void {
    this.look?.destroy();
    super.destroy(fromScene);
  }
}
