import Phaser from 'phaser';
import type { DerivedStats } from '../core/GameCore';
import {
  ATTACK_COOLDOWN_MS, DODGE_MS, DODGE_SPEED, HIT_INVULN_MS, PERFECT_DODGE_MS, PLAYER_SPEED, RESPAWN_INVULN_MS,
} from '../game/tuning';
import { GUARD_SPEED } from '../game/guard';
import type { InputSnapshot } from '../scenes/controls';
import { DUNGEON } from '../world/tileArt';
import { Look } from './look';

export class Player extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  private look!: Look;
  readonly facing = new Phaser.Math.Vector2(0, 1);
  private attackReadyAt = 0;
  private dodgeReadyAt = 0;
  private dodgeStartedAt = 0;
  private dodgeUntil = 0;
  private dodgeOpen = false;
  private dodgeAvoided = false;
  private invulnUntil = 0;
  /** Game time the guard went up, or null while it is down. */
  guardSince: number | null = null;
  private shield!: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, maxHp: number) {
    super(scene, x, y, 'dungeon', DUNGEON.player);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = maxHp;
    this.setDepth(5);
    this.setCollideWorldBounds(true);
    (this.body as Phaser.Physics.Arcade.Body).setSize(8, 6).setOffset(4, 10);
    this.look = new Look(this);
    this.shield = scene.add.image(x, y, 'shield').setVisible(false);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.look.update(delta);
    // The shield is held in front: drawn behind the player when facing up, in front otherwise.
    this.shield.setPosition(this.x + this.facing.x * 6, this.y + this.facing.y * 4 + 2)
      .setDepth(this.facing.y < -0.5 ? 4.9 : 5.1).setFlipX(this.facing.x < 0);
  }

  destroy(fromScene?: boolean): void {
    this.look?.destroy();
    this.shield?.destroy();
    super.destroy(fromScene);
  }

  /** Raise or lower the guard. `now` is game time. */
  setGuard(up: boolean, now: number): void {
    if (up) this.guardSince ??= now;
    else this.guardSince = null;
    this.shield.setVisible(up);
  }

  /** Can a strike reach the player right now (not rolling, not invulnerable)? */
  exposed(now: number): boolean {
    return !this.dodging(now) && now >= this.invulnUntil;
  }

  dodging(now: number): boolean {
    return now < this.dodgeUntil;
  }

  /** Move from input. While rolling, keep the roll's velocity. */
  steer(input: InputSnapshot, stats: DerivedStats, now: number, frozen: boolean): void {
    if (this.dodging(now)) return;
    const v = new Phaser.Math.Vector2(frozen ? 0 : input.moveX, frozen ? 0 : input.moveY);
    if (v.lengthSq() > 0) {
      v.normalize();
      this.facing.copy(v);
    }
    v.scale(PLAYER_SPEED * stats.moveSpeed * (this.guardSince !== null ? GUARD_SPEED : 1));
    this.setVelocity(v.x, v.y);
  }

  tryAttack(now: number, stats: DerivedStats): boolean {
    if (now < this.attackReadyAt || this.dodging(now)) return false;
    this.attackReadyAt = now + ATTACK_COOLDOWN_MS / Math.max(0.1, stats.attackSpeed);
    return true;
  }

  tryDodge(now: number, stats: DerivedStats): boolean {
    if (now < this.dodgeReadyAt) return false;
    this.dodgeStartedAt = now;
    this.dodgeUntil = now + DODGE_MS;
    this.dodgeReadyAt = now + stats.dodgeCooldownMs;
    this.dodgeOpen = true;
    this.dodgeAvoided = false;
    this.setVelocity(this.facing.x * DODGE_SPEED, this.facing.y * DODGE_SPEED);
    this.setAlpha(0.5);
    return true;
  }

  /** Ignore hits until game time now + ms (used by dash skills). */
  grantInvuln(now: number, ms: number): void {
    this.invulnUntil = Math.max(this.invulnUntil, now + ms);
  }

  /** A monster's strike reached the player. Returns the damage actually taken (0 when avoided). */
  struck(now: number, amount: number): number {
    if (this.dodging(now)) {
      if (now - this.dodgeStartedAt <= PERFECT_DODGE_MS) this.dodgeAvoided = true;
      return 0;
    }
    if (now < this.invulnUntil) return 0;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnUntil = now + HIT_INVULN_MS;
    this.setTint(0xff6060);
    this.scene.time.delayedCall(120, () => { if (!this.look.fallen) this.clearTint(); });
    return amount;
  }

  /** HP reached 0: topple over and grey out. */
  fall(): void {
    this.setGuard(false, 0);
    this.look.fallen = true;
    this.setVelocity(0, 0);
    this.setAlpha(1);
    this.setTint(0x8a8a9a);
    this.scene.tweens.add({ targets: this, angle: this.flipX ? -90 : 90, duration: 350, ease: 'Quad.easeIn' });
  }

  /** Stand up with full HP and a moment of safety (game time `now`). */
  rise(now: number, maxHp: number): void {
    this.scene.tweens.killTweensOf(this);
    this.look.fallen = false;
    this.setAngle(0);
    this.clearTint();
    this.setAlpha(1);
    this.hp = maxHp;
    this.dodgeUntil = 0;
    this.dodgeOpen = false;
    this.invulnUntil = now + RESPAWN_INVULN_MS;
    // Blink while protected.
    this.scene.tweens.add({ targets: this, alpha: 0.4, duration: 125, yoyo: true, repeat: 7 });
  }

  /** After a roll ends, report it once: perfect when a strike was avoided early in the roll. */
  finishedDodge(now: number): { perfect: boolean } | null {
    if (!this.dodgeOpen || this.dodging(now)) return null;
    this.dodgeOpen = false;
    this.setAlpha(1);
    return { perfect: this.dodgeAvoided };
  }
}
