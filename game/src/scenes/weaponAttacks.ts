import { Combo } from '../core/relics';
import { cleave, impact, pierce } from './attackArt';
import Phaser from 'phaser';
import type { DerivedStats } from '../core/GameCore';
import type { Rarity } from '../core/types';
import { sfx } from '../audio/player';
import type { SfxId } from '../audio/sounds';
import type { Monster } from '../entities/Monster';
import { isDummy } from '../entities/TrainingDummy';
import { damage, stagger } from '../game/combat';
import { session } from '../game/runtime';
import { distToSegment } from '../game/skillCast';
import { TILE } from '../game/tuning';
import {
  autoAim, chargeFraction, fanDirections, hammerReady, HOLD_START_MS, inCircle, inLine, inShape, KNIFE_SPEED, lerpCharge, WEAPONS,
  type AttackKind, type HoldSpec, type Vec, type WeaponSpec,
} from '../game/weapons';
import { isSolid, type Point } from '../world/map';
import type { ArenaScene, HitOptions } from './ArenaScene';
import { gearIcon, RARITY_COLOR } from './itemIcons';

/** What the weapon system needs from the play scene, beyond its public fields. */
export interface WeaponHost {
  live(): Monster[];
  hit(m: Monster, amount: number, o: HitOptions, stats: DerivedStats): void;
  nearest(p: Point, range: number, exclude: Monster[]): Monster | null;
}

/** What the scene should do with the player this frame. */
export interface WeaponFrame {
  /** Movement speed factor (charging and spinning are slower). */
  speed: number;
  /** Dizzy: no moving, attacking, rolling or casting. */
  frozen: boolean;
}

/** Each weapon's own effect colour, used for common weapons; better rarities tint effects their colour. */
const BASE_TINT: Record<AttackKind, number> = {
  none: 0xffffff, sword: 0x79dfff, dagger: 0x7fe8ff, axe: 0xffa040, spear: 0xa1fff0, hammer: 0xffb555, bow: 0x8cffaf,
};

const TAP_SOUND: Record<AttackKind, SfxId> = {
  none: 'swing', sword: 'swing', dagger: 'stab', axe: 'cleave', spear: 'thrust', hammer: 'smash', bow: 'arrowShot',
};

/** A monster's body radius for hit tests. */
export const bodyRadius = (m: Monster): number => 6 * m.size;

/** How long the sword's dash slash lasts. */
const DASH_MS = 180;
/** The hammer's hop before the slam lands (up and down). */
const HOP_MS = 120;

interface Projectile {
  trail: Phaser.GameObjects.Graphics;
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  /** Distance left to fly, px. */
  left: number;
  pierce: number;
  mult: number;
  hitIds: Set<Monster>;
  stats: DerivedStats;
  hitSound: SfxId;
}

interface Dash { from: Point; until: number; hit: Set<Monster>; spec: Extract<HoldSpec, { kind: 'dash' }>; stats: DerivedStats }
interface Spin { start: number; nextTick: number; img: Phaser.GameObjects.Image; spec: Extract<HoldSpec, { kind: 'spin' }> }

/**
 * Weapon attacks for the play scene: taps by weapon kind, with their effects and sounds.
 * The rules (shapes, numbers) are in game/weapons.ts; this is the Phaser side.
 */
export class WeaponAttacks {
  private combo=new Combo();
  private kind: AttackKind = 'none';
  private spec: WeaponSpec = WEAPONS.none;
  private rarity: Rarity | null = null;
  private armorId:string|null=null;
  private gearId: string | null = null;
  /** Game time the attack input went down, while it is still held and being tracked. */
  private pressAt: number | null = null;
  private readySounded = false;
  private drawSounded = false;
  private dizzyUntil = 0;
  private hopUntil = 0;
  private lastNow = 0;
  private dash: Dash | null = null;
  private spin: Spin | null = null;
  private stars: Phaser.GameObjects.Image[] = [];
  private projectiles: Projectile[] = [];
  private readonly bar: Phaser.GameObjects.Graphics;
  /** Marks the bow's auto-aim target while a shot is drawn. */
  private readonly reticle: Phaser.GameObjects.Image;
  private lastArrowNote = Number.NEGATIVE_INFINITY;

  constructor(private readonly scene: ArenaScene, private readonly host: WeaponHost) {
    this.bar = scene.add.graphics().setDepth(7);
    this.reticle = scene.add.image(0, 0, 'fx_reticle').setDepth(7).setVisible(false);
  }

  /** Dizzy after a long spin: the player can't move, attack, roll or cast. */
  dizzy(now: number): boolean {
    return now < this.dizzyUntil;
  }

  /**
   * Run one frame of weapon input. `canAct` is false while a panel is open, or the player guards or rolls:
   * that cancels a charge. `paused` (a panel is open) also stops projectiles.
   */
  update(input: { attack: boolean; attackHeld: boolean }, stats: DerivedStats, now: number, o: { canAct: boolean; paused: boolean }): WeaponFrame {
    const dt = Math.max(0, now - this.lastNow);
    this.lastNow = now;
    const changed = this.readWeapon();
    if (!o.paused) this.updateProjectiles(dt);
    this.updateDash(now);
    this.drawStars(now);
    if (this.dizzy(now) || now < this.hopUntil) {
      this.cancel();
      return { speed: 0, frozen: true };
    }
    // A new weapon drops the old one's charge; a press this same frame still counts.
    if (changed) this.cancel();
    if (!o.canAct) {
      this.cancel();
      return { speed: 1, frozen: false };
    }
    const p = this.scene.player;
    if (input.attack) {
      this.pressAt = now;
      this.readySounded = false;
      this.drawSounded = false;
      if (this.kind !== 'bow' && p.tryAttack(now, this.cooldown(stats))) this.tap(stats);
    }
    if (this.pressAt === null) return { speed: 1, frozen: false };
    const held = now - this.pressAt;
    if (!input.attackHeld) {
      this.pressAt = null;
      this.release(held, stats, now);
      this.bar.clear();
      return { speed: 1, frozen: false };
    }
    if (this.spin) return this.updateSpin(now, stats);
    const hold = this.spec.hold;
    if (!hold || held < HOLD_START_MS) {
      this.bar.clear();
      return { speed: 1, frozen: false };
    }
    const f = chargeFraction(held, hold.chargeMs);
    if (this.kind === 'bow' && !this.drawSounded) {
      sfx('bowDraw');
      this.drawSounded = true;
    }
    if (this.kind === 'bow') this.aimReticle(f, now);
    if (f >= 1 && !this.readySounded) {
      sfx('chargeReady');
      this.readySounded = true;
    }
    if (hold.kind === 'spin' && f >= 1) {
      this.startSpin(now, hold);
      return this.updateSpin(now, stats);
    }
    this.drawBar(f, now);
    return { speed: 0.5, frozen: false };
  }

  /** Drop any charge or spin (guard, roll, a panel, death). */
  cancel(): void {
    this.pressAt = null;
    this.bar.clear();
    this.reticle.setVisible(false);
    this.endSpin();
  }

  /** Reads the equipped weapon's kind and rarity each frame, so the Gear tab applies at once. True when it changed. */
  private readWeapon(): boolean {
    const core = session().core;
    const id = core.state.equipped.weapon;
    const gear = id ? core.state.inventory.gear.find((g) => g.id === id) : undefined;
    const changed = (gear?.id ?? null) !== this.gearId;
    if(changed)this.combo=new Combo();
    this.gearId = gear?.id ?? null;
    this.kind = core.equippedWeaponKind() ?? 'none';
    this.spec = WEAPONS[this.kind];
    this.rarity = gear?.rarity ?? null;
    if(changed || this.armorId!==core.state.equipped.armor){
      this.armorId=core.state.equipped.armor;
      this.scene.player.showEquipment(core.equippedItem('armor'),gear);
    }
    if (changed) this.scene.player.setWeapon(gear ? gearIcon(gear.baseId) : null);
    return changed;
  }

  private cooldown(stats: DerivedStats): number {
    return this.spec.tap.cooldownMs / Math.max(0.1, stats.attackSpeed);
  }

  private tint(): number {
    return this.rarity && this.rarity !== 'common' ? RARITY_COLOR[this.rarity] : BASE_TINT[this.kind];
  }

  private facing(): Vec {
    const f = this.scene.player.facing;
    return { x: f.x, y: f.y };
  }

  // ---- taps ----

  private tap(stats: DerivedStats): void {
    const tap = this.spec.tap;
    const strikeOnce = () => {
      const p = this.scene.player;
      if (!p.active) return;
      p.swingWeapon(this.kind === 'spear' || this.kind === 'dagger' ? 'poke' : 'swing');
      const origin = { x: p.x, y: p.y };
      const f = this.facing();
      this.tapEffect(origin, f);
      sfx(TAP_SOUND[this.kind]);
      const targets = this.host.live().filter((m) => inShape(tap.shape, origin, f, m, bodyRadius(m)));
      this.strike(targets, tap.mult, stats, { critBonus: tap.critBonus, knockback: tap.knockback });
      if (this.kind === 'axe') for (const m of targets) this.scene.fx.chips(m.x, m.y);
    };
    strikeOnce();
    for (let i = 1; i < (tap.hits ?? 1); i++) this.scene.time.delayedCall((tap.gapMs ?? 100) * i, strikeOnce);
  }

  /**
   * Damage these monsters with the player's ATK × mult: each may crit, Frostbite slows,
   * and Tempest chains from the first one hit.
   */
  strike(targets: Monster[], mult: number, stats: DerivedStats, o: { critBonus?: number; knockback?: number } = {}): void {
    const slow = stats.slowOnHit > 0 ? { ms: 1500, factor: 1 - Math.min(0.6, stats.slowOnHit) } : undefined;
    if(!targets.some(m=>m.active))return;
    const finish=this.combo.connect(session().time)===3;
    const legendary=this.rarity==='legendary';
    const heavy=legendary && (this.kind==='axe'||this.kind==='spear');
    if(finish)mult*=heavy?2:1.4;
    const hit: Monster[] = [];
    let first: Point | null = null;
    for (const m of targets) {
      if (!m.active) continue;
      const crit = Math.random() < stats.critChance + (o.critBonus ?? 0);
      // The training dummy is practice only: no crit or weapon events, so it cannot grow tags.
      if (crit && !isDummy(m)) session().send({ type: 'CriticalHit' });
      first ??= { x: m.x, y: m.y };
      if (!isDummy(m)) hit.push(m);
      const drain=legendary && this.kind==='dagger' && crit;
      this.host.hit(m, damage(stats.attack * mult, 0, crit), { slow, crit, knockback: o.knockback },
        drain?{...stats,lifesteal:stats.lifesteal+0.15}:stats);
      if(drain)this.scene.fx.burst(this.scene.player.x,this.scene.player.y,0xff4168);
    }
    // One event per attack that hit, however many monsters it hit: it grows the weapon's tag.
    if (hit.length > 0 && this.kind !== 'none') session().send({ type: 'WeaponHit', weapon: this.kind });
    if(first && finish){
      const fire=legendary && this.kind==='sword';
      this.scene.fx.finisher(first.x,first.y,fire?0xff772d:this.tint());
      if(fire){
        impact(this.scene,first.x,first.y,39,0xff6722);
        for(const m of this.host.live()){
          if(inCircle(first,m,bodyRadius(m),39))this.host.hit(m,stats.attack,{knockback:3},stats);
        }
      }
    }
    const bolts=legendary && this.kind==='bow'?2:0;
    // Tempest (chainHit): each point also strikes one more nearby monster for half damage.
    for (let i = 0; i < stats.chainHit+bolts && first; i++) {
      const next = this.host.nearest(first, 60, hit);
      if (!next) break;
      if(i<bolts){
        const arc=this.scene.add.graphics().setDepth(7);
        const mx=(first.x+next.x)/2+4,my=(first.y+next.y)/2-6;
        for(const width of [3,1])arc.lineStyle(width,width===3?0x269cff:0xe8ffff)
          .lineBetween(first.x,first.y,mx,my).lineBetween(mx,my,next.x,next.y);
        this.scene.tweens.add({targets:arc,alpha:0,duration:190,onComplete:()=>arc.destroy()});
        first={x:next.x,y:next.y};
      }
      hit.push(next);
      this.host.hit(next, Math.max(1, Math.round((stats.attack * mult) / 2)), { slow }, stats);
    }
    if (hit.length > 0 && this.rarity === 'legendary' && first) this.goldMotes(first.x, first.y);
  }

  private tapEffect(o: Vec, f: Vec): void {
    const angle = Math.atan2(f.y, f.x);
    const tint = this.tint();
    const shape = this.spec.tap.shape;
    switch (this.kind) {
      case 'none':
        pierce(this.scene,o,angle,0xffd479,17,true);
        this.flash(this.scene.add.image(o.x + f.x * 12, o.y + f.y * 12, 'swing').setRotation(angle), 90);
        break;
      case 'sword':
      case 'axe': {
        cleave(this.scene,o,angle,tint,this.kind==='axe');
        break;
      }
      case 'dagger': {
        const side = { x: -f.y, y: f.x };
        const jitter = (Math.random() - 0.5) * 6;
        pierce(this.scene,{x:o.x+side.x*jitter,y:o.y+side.y*jitter},angle,tint,19,true);
        break;
      }
      case 'spear': {
        const reach = shape.kind === 'line' ? shape.reach : 36;
        this.thrustLine(o, f, reach, tint);
        break;
      }
      case 'hammer': {
        const ahead = shape.kind === 'circle' ? shape.ahead : 16;
        const radius = shape.kind === 'circle' ? shape.radius : 16;
        impact(this.scene,o.x + f.x * ahead, o.y + f.y * ahead, radius, tint);
        this.scene.fx.dust(o.x + f.x * ahead, o.y + f.y * ahead - 4);
        break;
      }
      case 'bow':
        break;
    }
  }

  // ---- charging and hold attacks ----

  /** The charge bar under the player: grey back, rarity-coloured fill, flashing white when full. */
  private drawBar(f: number, now: number): void {
    const p = this.scene.player;
    const color = f >= 1 && Math.floor(now / 100) % 2 === 0 ? 0xffffff : RARITY_COLOR[this.rarity ?? 'common'];
    this.bar.clear();
    this.bar.fillStyle(0x1a1e26, 0.85).fillRect(p.x - 8, p.y + 10, 16, 4);
    this.bar.fillStyle(color).fillRect(p.x - 7, p.y + 11, 14 * f, 2);
  }

  /** The input came up after `held` ms: a hold attack if charged enough. */
  private release(held: number, stats: DerivedStats, now: number): void {
    this.reticle.setVisible(false);
    if (this.spin) {
      this.endSpin();
      return;
    }
    if (this.kind === 'bow') {
      this.fireBow(held, stats, now);
      return;
    }
    const hold = this.spec.hold;
    if (!hold || held < HOLD_START_MS) return;
    const full = chargeFraction(held, hold.chargeMs) >= 1;
    switch (hold.kind) {
      case 'dash': if (full) this.startDash(now, hold, stats); break;
      case 'knives': if (full) this.throwKnives(hold, stats); break;
      case 'thrust': if (full) this.longThrust(hold, stats); break;
      case 'slam': if (hammerReady(held, hold)) this.slam(now, hold, chargeFraction(held, hold.chargeMs), stats); break;
      default: break;
    }
  }

  private startDash(now: number, spec: Extract<HoldSpec, { kind: 'dash' }>, stats: DerivedStats): void {
    const p = this.scene.player;
    p.swingWeapon('poke');
    p.lunge(now, spec.distance / (DASH_MS / 1000), DASH_MS);
    p.grantInvuln(now, DASH_MS + 40);
    this.dash = { from: { x: p.x, y: p.y }, until: now + DASH_MS, hit: new Set(), spec, stats };
    sfx('thrust');
  }

  /** While dashing, hit each monster near the path so far, once; leave streaks behind. */
  private updateDash(now: number): void {
    const d = this.dash;
    if (!d) return;
    const p = this.scene.player;
    const fresh = this.host.live().filter((m) => !d.hit.has(m)
      && distToSegment(m.x, m.y, d.from.x, d.from.y, p.x, p.y) <= d.spec.width + bodyRadius(m));
    for (const m of fresh) d.hit.add(m);
    if (fresh.length > 0) this.strike(fresh, d.spec.mult, d.stats);
    const f = p.facing;
    this.flash(this.scene.add.image(p.x - f.x * 6, p.y - f.y * 6, 'fx_streak').setRotation(Math.atan2(f.y, f.x)).setTint(this.tint()), 220);
    if (now >= d.until) {
      this.dash = null;
      p.stopLunge();
      p.setVelocity(0, 0);
    }
  }

  private throwKnives(spec: Extract<HoldSpec, { kind: 'knives' }>, stats: DerivedStats): void {
    const p = this.scene.player;
    p.swingWeapon('poke');
    for (const dir of fanDirections(this.facing(), spec.count, spec.spreadDeg)) {
      this.launch('fx_knife', p.x, p.y, dir, KNIFE_SPEED, spec.range, spec.mult, 1, stats, 'stab');
    }
    sfx('stab');
  }

  private longThrust(spec: Extract<HoldSpec, { kind: 'thrust' }>, stats: DerivedStats): void {
    const p = this.scene.player;
    const origin = { x: p.x, y: p.y };
    const f = this.facing();
    p.swingWeapon('poke');
    this.thrustLine(origin, f, spec.reach, this.tint());
    sfx('thrust');
    const targets = this.host.live().filter((m) => inLine(origin, f, m, bodyRadius(m), spec.reach, spec.width));
    this.strike(targets, spec.mult, stats, { knockback: spec.knockback });
  }

  /** Hop, then slam the ground at the player's feet: bigger and harder the longer it was charged. */
  private slam(now: number, spec: Extract<HoldSpec, { kind: 'slam' }>, f: number, stats: DerivedStats): void {
    const p = this.scene.player;
    p.swingWeapon('swing');
    this.hopUntil = now + HOP_MS;
    p.setVelocity(0, 0);
    const radius = lerpCharge(spec.radius, f);
    const mult = lerpCharge(spec.mult, f);
    const tint = this.tint();
    this.scene.tweens.add({
      targets: p, y: p.y - 6, duration: HOP_MS / 2, ease: 'Quad.easeOut', yoyo: true,
      onComplete: () => {
        if (!p.active) return;
        const feet = { x: p.x, y: p.y + 4 };
        const targets = this.host.live().filter((m) => inCircle(feet, m, bodyRadius(m), radius));
        this.strike(targets, mult, stats, { knockback: spec.knockback });
        const frost=this.rarity==='legendary';
        const stun=spec.stunMs+(frost?600:0);
        const until = session().time + stun;
        for (const m of targets) {
          if (!m.active) continue;
          if(frost){m.slow(until,0);this.scene.fx.burst(m.x,m.y,0x76efff);}
          stagger(m.brain, stun);
          m.staggerUntil = until;
        }
        impact(this.scene,feet.x,feet.y,radius,frost?0x96faff:tint);
        this.crack(feet.x, feet.y, radius);
        this.scene.fx.shake(true);
        this.scene.fx.dust(feet.x, feet.y - 6);
        sfx('slam');
      },
    });
  }

  /** Ground cracks that stay for 1.5 s, then fade. */
  private crack(x: number, y: number, radius: number): void {
    const img = this.scene.add.image(x, y, 'fx_crack').setDepth(1.6).setScale(Math.max(1, radius / 18));
    this.scene.tweens.add({ targets: img, alpha: 0, delay: 1500, duration: 300, onComplete: () => img.destroy() });
  }

  private startSpin(now: number, spec: Extract<HoldSpec, { kind: 'spin' }>): void {
    this.bar.clear();
    const p = this.scene.player;
    const img = this.scene.add.image(p.x, p.y, 'fx_whirl').setTint(this.tint()).setDepth(6);
    this.spin = { start: now, nextTick: now, img, spec };
  }

  /** A tornado spin: hits all around every tick, at reduced speed; too long and the player gets dizzy. */
  private updateSpin(now: number, stats: DerivedStats): WeaponFrame {
    const sp = this.spin!;
    const p = this.scene.player;
    if (now - sp.start >= sp.spec.maxMs) {
      this.endSpin();
      this.pressAt = null;
      this.dizzyUntil = now + sp.spec.dizzyMs;
      return { speed: 0, frozen: true };
    }
    sp.img.setPosition(p.x, p.y + 2).setRotation(now / 45);
    if (now >= sp.nextTick) {
      p.swingWeapon('swing');
      sp.nextTick = Math.max(sp.nextTick + sp.spec.tickMs, now);
      const targets = this.host.live().filter((m) => inCircle(p, m, bodyRadius(m), sp.spec.radius));
      this.strike(targets, sp.spec.mult, stats, { knockback: 1 });
      for (const m of targets) this.scene.fx.chips(m.x, m.y);
      sfx('whirl');
    }
    return { speed: sp.spec.speed, frozen: false };
  }

  private endSpin(): void {
    this.spin?.img.destroy();
    this.spin = null;
  }

  /** Stars circling the head while dizzy. */
  private drawStars(now: number): void {
    const dizzy = this.dizzy(now);
    if (!dizzy) {
      for (const s of this.stars) s.destroy();
      this.stars = [];
      return;
    }
    const p = this.scene.player;
    if (this.stars.length === 0) {
      this.stars = [0, 1, 2].map(() => this.scene.add.image(p.x, p.y, 'fx_spark').setTint(0xffe066).setDepth(7));
    }
    this.stars.forEach((s, i) => {
      const a = now / 120 + (i * Math.PI * 2) / 3;
      s.setPosition(p.x + Math.cos(a) * 6, p.y - 11 + Math.sin(a) * 2);
    });
  }

  // ---- bow ----

  /** The range and damage of a shot held for `held` ms: a quick shot under the hold time, else charged. */
  private shotFor(held: number): { range: number; mult: number; pierce: number } {
    const shot = this.spec.hold;
    const quick = { range: this.spec.ranged?.range ?? 140, mult: this.spec.tap.mult, pierce: 1 };
    if (shot?.kind !== 'shot' || held < HOLD_START_MS) return quick;
    const f = chargeFraction(held, shot.chargeMs);
    return { range: lerpCharge(shot.range, f), mult: lerpCharge(shot.mult, f), pierce: f >= 1 ? shot.pierceAtFull : 1 };
  }

  private aimTarget(range: number): Monster | null {
    const p = this.scene.player;
    // Aiming with the right stick overrides auto-aim: the shot flies where the stick points.
    if (p.aiming) return null;
    return autoAim(p, this.facing(), this.host.live(), range * this.aimReach(), this.spec.ranged?.coneDeg ?? 70);
  }

  /** Hunter: auto-aim and the bow's range reach further (1 for other paths). */
  private aimReach(): number {
    return session().core.callingBonus().aimRange;
  }

  /** Show the target marker on the monster the drawn shot would fly at. */
  private aimReticle(f: number, now: number): void {
    const shot = this.spec.hold;
    const range = shot?.kind === 'shot' ? lerpCharge(shot.range, f) : 140;
    const target = this.aimTarget(range);
    this.reticle.setVisible(target !== null);
    if (target) {
      this.reticle.setPosition(target.x, target.y).setTint(f >= 1 ? 0xffe066 : 0xffffff)
        .setScale(1 + 0.12 * Math.sin(now / 80));
    }
  }

  /** Loose an arrow: one arrow from the bag, aimed at the nearest monster ahead if any. */
  private fireBow(held: number, stats: DerivedStats, now: number): void {
    const p = this.scene.player;
    if (!p.attackReady(now)) return;
    const s = session();
    const spent = s.core.spendArrow();
    if (!spent.ok) {
      // Shown at most every 2 s, so holding the button does not flood the log.
      if (now - this.lastArrowNote >= 2000) {
        s.run(spent);
        this.lastArrowNote = now;
      }
      return;
    }
    p.tryAttack(now, this.cooldown(stats));
    const { range: base, mult, pierce } = this.shotFor(held);
    const target = this.aimTarget(base);
    const range = base * this.aimReach();
    let dir = this.facing();
    if (target) {
      const d = Math.hypot(target.x - p.x, target.y - p.y) || 1;
      dir = { x: (target.x - p.x) / d, y: (target.y - p.y) / d };
    }
    p.swingWeapon('shot',dir);
    this.launch('fx_arrow', p.x + dir.x * 6, p.y + dir.y * 6, dir, this.spec.ranged?.speed ?? 260, range, mult, pierce, stats, 'arrowHit');
    sfx('arrowShot');
  }

  // ---- projectiles ----

  /** Fire a projectile from (x, y) along a unit direction. Damage uses the stats at the moment of firing. */
  launch(texture: string, x: number, y: number, dir: Vec, speed: number, range: number, mult: number, pierce: number,
    stats: DerivedStats, hitSound: SfxId): void {
    const sprite = this.scene.add.image(x, y, texture).setRotation(Math.atan2(dir.y, dir.x)).setTint(this.tint()).setDepth(6);
    const trail=this.scene.add.graphics().setDepth(5.9).setRotation(sprite.rotation).setPosition(x,y);
    trail.fillStyle(this.tint(),.44).fillTriangle(-21,0,-2,-2,-2,2);
    trail.lineStyle(1,0xfff8dc,.85).lineBetween(-13,0,0,0);
    this.projectiles.push({ trail, sprite, vx: dir.x * speed, vy: dir.y * speed, left: range, pierce, mult, hitIds: new Set(), stats, hitSound });
  }

  private updateProjectiles(dtMs: number): void {
    if (this.projectiles.length === 0 || dtMs <= 0) return;
    const grid = this.scene.grid;
    for (const pr of [...this.projectiles]) {
      const step = Math.hypot(pr.vx, pr.vy) * (dtMs / 1000);
      pr.sprite.x += pr.vx * (dtMs / 1000);
      pr.sprite.y += pr.vy * (dtMs / 1000);
      pr.left -= step;
      const { x, y } = pr.sprite;
      pr.trail.setPosition(x,y);
      let done = pr.left <= 0 || isSolid(grid, Math.floor(x / TILE), Math.floor(y / TILE));
      if (!done) {
        for (const m of this.host.live()) {
          if (pr.hitIds.has(m) || Math.hypot(m.x - x, m.y - y) > bodyRadius(m) + 3) continue;
          pr.hitIds.add(m);
          this.strike([m], pr.mult, pr.stats);
          sfx(pr.hitSound);
          this.flash(this.scene.add.image(x, y, 'fx_spark').setTint(this.tint()).setScale(1.5), 120);
          pr.pierce -= 1;
          if (pr.pierce <= 0) {
            done = true;
            break;
          }
        }
      }
      if (done) {
        pr.trail.destroy();
        pr.sprite.destroy();
        this.projectiles.splice(this.projectiles.indexOf(pr), 1);
      }
    }
  }

  /** A long thin line from the player along the facing, then dust at its tip. */
  thrustLine(o: Vec, f: Vec, reach: number, tint: number): void {
    pierce(this.scene,o,Math.atan2(f.y,f.x),tint,reach);
    const img = this.scene.add.image(o.x + f.x * 4, o.y + f.y * 4, 'fx_streak')
      .setOrigin(0, 0.5).setRotation(Math.atan2(f.y, f.x)).setTint(tint).setScale(reach / 20, 1);
    this.flash(img, 150);
    this.scene.fx.dust(o.x + f.x * reach, o.y + f.y * reach - 6);
  }

  /** A ring that grows to `radius` and fades. */
  ring(x: number, y: number, radius: number, tint: number, ms: number): void {
    const img = this.scene.add.image(x, y, 'fx_ring').setTint(tint).setScale(0.3).setDepth(6);
    this.scene.tweens.add({ targets: img, scale: radius / 15, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => img.destroy() });
  }

  /** Show an effect above the characters, then fade it out. */
  flash(img: Phaser.GameObjects.Image, ms: number): void {
    img.setDepth(6);
    this.scene.tweens.add({ targets: img, alpha: 0, duration: ms, ease: 'Quad.easeIn', onComplete: () => img.destroy() });
  }

  private goldMotes(x: number, y: number): void {
    const motes = this.scene.fx.motes(x, y, RARITY_COLOR.legendary);
    this.scene.time.delayedCall(400, () => motes.destroy());
  }
}
