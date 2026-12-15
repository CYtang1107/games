import type { Gear } from '../core/types';
import { DATA } from '../data';
import { RARITY_COLOR } from '../scenes/itemIcons';
import Phaser from 'phaser';
import type { DerivedStats } from '../core/GameCore';
import {
  DODGE_MS, DODGE_SPEED, HIT_INVULN_MS, PERFECT_DODGE_MS, PLAYER_SPEED, RESPAWN_INVULN_MS,
} from '../game/tuning';
import { GUARD_SPEED } from '../game/guard';
import type { InputSnapshot } from '../scenes/controls';
import type { Icon } from '../scenes/itemIcons';
import { Look } from './look';

type AttackPose = 'poke' | 'swing' | 'shot';

export class Player extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  private look!: Look;
  readonly facing = new Phaser.Math.Vector2(0, 1);
  /** The pad's right stick is aiming: the hero faces it and the bow shoots straight that way. */
  aiming = false;
  private attackReadyAt = 0;
  private dodgeReadyAt = 0;
  private dodgeStartedAt = 0;
  private dodgeUntil = 0;
  private dodgeOpen = false;
  private dodgeAvoided = false;
  private invulnUntil = 0;
  /** A weapon dash (sword hold): keeps its velocity until this game time. */
  private lungeUntil = 0;
  /** Game time the guard went up, or null while it is down. */
  guardSince: number | null = null;
  private shield!: Phaser.GameObjects.Image;
  /** The equipped weapon, drawn in the hand; hidden for bare hands. */
  private radiant=false;
  private weapon!: Phaser.GameObjects.Image;
  private armorSuffix='';
  private aura!: Phaser.GameObjects.Image;
  /** The class path's ring under the feet, and its colour (null: no path). */
  private ring!: Phaser.GameObjects.Image;
  private ringColor: number | null = null;
  private sheen!: Phaser.GameObjects.Image;
  private weaponAnim: { style: AttackPose; at: number; ms: number; x: number; y: number } | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, maxHp: number) {
    super(scene, x, y, 'hero');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = maxHp;
    this.setDepth(5);
    this.setCollideWorldBounds(true);
    (this.body as Phaser.Physics.Arcade.Body).setSize(8, 6).setOffset(4, 10);
    this.look = new Look(this);
    this.aura=scene.add.image(x,y,'light').setDepth(4.8).setDisplaySize(29,29).setVisible(false);
    this.ring=scene.add.image(x,y,'light').setDepth(4.75).setDisplaySize(22,9).setVisible(false);
    this.sheen=scene.add.image(x,y,'light').setDepth(4.85).setDisplaySize(16,16).setVisible(false);
    this.shield = scene.add.image(x, y, 'shield').setVisible(false);
    // The new diagonal icons have their grip at the lower left.
    this.weapon = scene.add.image(x, y, 'icon_unknown').setScale(0.72).setOrigin(0.2, 0.8).setVisible(false);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.look.update(delta);
    // The shield is held in front: drawn behind the player when facing up, in front otherwise.
    this.shield.setPosition(this.x + this.facing.x * 6, this.y + this.facing.y * 4 + 2)
      .setDepth(this.facing.y < -0.5 ? 4.9 : 5.1).setFlipX(this.facing.x < 0);
    this.placeWeapon();
    this.aura.setPosition(this.x,this.y).setAlpha(this.alpha*(0.28+0.1*Math.sin(time/310)));
    this.ring.setPosition(this.x,this.y+7).setAlpha(this.alpha*(0.55+0.15*Math.sin(time/420))).setVisible(this.ringColor!==null && this.visible);
    if(this.radiant)this.sheen.setRotation(this.scene.time.now/410).setScale(0.32+0.06*Math.sin(this.scene.time.now/190));
    this.sheen.setPosition(this.weapon.x,this.weapon.y).setAlpha(this.weapon.visible?(this.weaponAnim?0.66:0.35):0);
  }

  /** Show this weapon in the hand, or nothing for bare hands. */
  showEquipment(armor:Gear|undefined,weapon:Gear|undefined):void {
    // Boss set chests are drawn with their tier's armor.
    const suffix=armor?'_'+(DATA.gearBases.find(b=>b.id===armor.baseId)?.look??armor.baseId):'';
    if(this.armorSuffix!==suffix){
      this.armorSuffix=suffix;
      this.setTexture('hero'+suffix);
    }
    this.aura.setVisible(!!armor && armor.rarity!=='common');
    this.sheen.setVisible(!!weapon && weapon.rarity!=='common');
    if(armor)this.aura.setTint(RARITY_COLOR[armor.rarity]);
    this.sheen.setDisplaySize(16,16);
    this.radiant=weapon?.rarity==='legendary';
    const hues:Record<string,number>={bow:0x63eeff,hammer:0xb0eaff,sword:0xff752a,dagger:0xff3266,axe:0xce81ff,spear:0x65ffbf};
    const hue=hues[weapon?.baseId.split('_').pop()??''];
    if(weapon)this.sheen.setTint(this.radiant && hue?hue:RARITY_COLOR[weapon.rarity]);
  }

  /** A soft ring of the class path's colour under the hero; null hides it. Cheap to call every frame. */
  showCalling(color: number | null): void {
    if (color === this.ringColor) return;
    this.ringColor = color;
    if (color !== null) this.ring.setTint(color);
  }

  /** The ring's colour, for the e2e test. */
  callingColor(): number | null {
    return this.ringColor;
  }

  setWeapon(icon: Icon | null): void {
    this.weapon.setData('shown', icon !== null);
    if (!icon) return;
    this.weapon.setTexture(icon.texture, icon.frame);
    if (icon.tint !== undefined) this.weapon.setTint(icon.tint);
    else this.weapon.clearTint();
  }

  /** Visual poses only. Movement, impact and cooldown belong to the combat system. */
  swingWeapon(style: AttackPose, direction: { x: number; y: number } = this.facing): void {
    if (this.look.fallen) return;
    const ms = style === 'poke' ? 165 : style === 'swing' ? 235 : 195;
    this.weaponAnim = { style, at: this.scene.time.now, ms, x: direction.x, y: direction.y };
  }

  private endPose(): void {
    this.weaponAnim = null;
    if (this.texture.key !== 'hero'+this.armorSuffix) this.setTexture('hero'+this.armorSuffix);
  }

  private placeWeapon(): void {
    const w = this.weapon;
    w.setVisible(w.getData('shown') === true && this.guardSince === null && !this.look.fallen && this.visible);
    const a = this.weaponAnim;
    const t = a ? Phaser.Math.Clamp((this.scene.time.now - a.at) / a.ms, 0, 1) : 1;
    if (!a || t >= 1 || this.guardSince !== null || this.look.fallen) {
      if (a) this.endPose();
      const side = this.flipX ? -1 : 1;
      w.setPosition(this.x + side*5,this.y+3).setRotation(side*0.42-Math.PI/4)
        .setDepth(this.facing.y < -0.5 ? 4.9 : 5.1);
      return;
    }
    const side = Math.abs(a.x) > 0.1 ? Math.sign(a.x) : this.flipX ? -1 : 1;
    const windup = t < 0.21;
    const frame = (windup ? 'hero_windup' : t < 0.68 ? 'hero_strike' : 'hero')+this.armorSuffix;
    if (this.texture.key !== frame) this.setTexture(frame);
    const push = windup ? -Math.sin(t/0.21*Math.PI/2) :
      t < 0.42 ? -Math.cos((t-0.21)/0.21*Math.PI) : (1+Math.cos((t-0.42)/0.58*Math.PI))/2;
    const tilt = a.style === 'swing' ? 18 : a.style === 'shot' ? -10 : 12;
    this.setFlipX(side < 0).setAngle(tilt*side*push);
    if (!w.visible) return;
    const arc = a.style === 'swing' ? side * Phaser.Math.Linear(-1.3,1.25,Phaser.Math.SmoothStep(t,0.12,0.72)) : 0;
    const aim = Math.atan2(a.y,a.x) + arc;
    const reach = a.style === 'poke' ? 6 + 5*push : a.style === 'shot' ? 6 - 2*push : 6;
    const dx = Math.cos(aim), dy = Math.sin(aim);
    w.setPosition(this.x+dx*reach,this.y+2+dy*reach)
      .setRotation(aim+Math.PI/4).setDepth(dy < -0.5 ? 4.9 : 5.1);
  }

  destroy(fromScene?: boolean): void {
    this.look?.destroy();
    this.shield?.destroy();
    this.weapon?.destroy();
    this.aura?.destroy();
    this.ring?.destroy();
    this.sheen?.destroy();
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

  /** Move from input, `speedFactor` slower while charging. While rolling or dashing, keep that velocity. */
  steer(input: InputSnapshot, stats: DerivedStats, now: number, frozen: boolean, speedFactor = 1): void {
    if (this.dodging(now) || this.lunging(now)) return;
    const v = new Phaser.Math.Vector2(frozen ? 0 : input.moveX, frozen ? 0 : input.moveY);
    if (v.lengthSq() > 0) {
      v.normalize();
      this.facing.copy(v);
    }
    this.aiming = !frozen && input.aim !== null;
    if (this.aiming) this.facing.set(input.aim!.x, input.aim!.y);
    v.scale(PLAYER_SPEED * stats.moveSpeed * speedFactor * (this.guardSince !== null ? GUARD_SPEED : 1));
    this.setVelocity(v.x, v.y);
  }

  /** Can an attack start now (off cooldown, not rolling or dashing)? */
  attackReady(now: number): boolean {
    return now >= this.attackReadyAt && !this.dodging(now) && !this.lunging(now);
  }

  /** Start an attack if ready; the next one waits `cooldownMs` (already divided by attack speed). */
  tryAttack(now: number, cooldownMs: number): boolean {
    if (!this.attackReady(now)) return false;
    this.attackReadyAt = now + cooldownMs;
    return true;
  }

  lunging(now: number): boolean {
    return now < this.lungeUntil;
  }

  /** Dash along the facing at `speed` px/s for `ms` (game time); walls stop it as usual. */
  lunge(now: number, speed: number, ms: number): void {
    this.lungeUntil = now + ms;
    this.setVelocity(this.facing.x * speed, this.facing.y * speed);
  }

  /** End a dash early (a panel opened, the scene is leaving). */
  stopLunge(): void {
    this.lungeUntil = 0;
  }

  tryDodge(now: number, stats: DerivedStats): boolean {
    if (now < this.dodgeReadyAt) return false;
    this.endPose();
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
    this.endPose();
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
    this.lungeUntil = 0;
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
