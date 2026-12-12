import Phaser from 'phaser';
import { sfx } from '../audio/player';
import type { SfxId } from '../audio/sounds';
import type { DerivedStats } from '../core/GameCore';
import type { Skill, SkillAction } from '../core/types';
import type { Monster } from '../entities/Monster';
import { stagger } from '../game/combat';
import { session } from '../game/runtime';
import { behindPoint, circleDirections, distToSegment, impactFeel, pullStep, shotLook, type CastPlan } from '../game/skillCast';
import { TILE } from '../game/tuning';
import { fanDirections, type Vec } from '../game/weapons';
import { isSolid, type Point } from '../world/map';
import type { ArenaScene, HitOptions } from './ArenaScene';
import { bodyRadius } from './weaponAttacks';

export interface SkillHost {
  live(): Monster[];
  hit(m: Monster, amount: number, o: HitOptions, stats: DerivedStats): void;
  nearest(p: Point, range: number, exclude: Monster[]): Monster | null;
}

/** One cast, so a skill levels once however many hits its projectiles or ticks land. */
interface CastRecord { skillId: string; counted: boolean }

interface Shot {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  left: number;
  travelled: number;
  pierce: number;
  hit: Set<Monster>;
  plan: CastPlan;
  stats: DerivedStats;
  rec: CastRecord;
  /** Cleaver Throw: flies back to the player after its range. */
  returns: boolean;
  back: boolean;
  spin: boolean;
}

interface Field {
  kind: 'whirlwind' | 'rain';
  x: number;
  y: number;
  until: number;
  nextTick: number;
  plan: CastPlan;
  stats: DerivedStats;
  rec: CastRecord;
  art: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  color: number;
}

export const SKILL_SOUND: Partial<Record<SkillAction, SfxId>> = {
  'Dash Strike': 'skDashStrike', 'Blade Storm': 'skBladeStorm', 'Shadow Step': 'skShadowStep', 'Fan of Knives': 'skKnives',
  Whirlwind: 'skWhirlwind', 'Cleaver Throw': 'skCleaver', Lance: 'skLance', Impale: 'skImpale',
  Quake: 'skQuake', 'Meteor Leap': 'skLeap', Volley: 'skVolley', 'Rain of Arrows': 'skRain',
};

/** Magic bolts with no element glow arcane blue; weapon slashes with no element are gold. */
const ARCANE = 0xa8c8ff;
const GOLD = 0xffe08a;
const SHOT_SPEED = 230;

/**
 * The twelve signature weapon moves: shapes, effects and projectiles. Damage, element and modifier
 * numbers come from castPlan; this class only turns them into hits and pictures.
 */
export class WeaponSkills {
  private shots: Shot[] = [];
  private fields: Field[] = [];
  private lastNow = 0;

  constructor(private readonly scene: ArenaScene, private readonly host: SkillHost) {}

  /** Cast a signature move. `elementColor` is null for element 'none'. */
  cast(skill: Skill, plan: CastPlan, stats: DerivedStats, elementColor: number | null, now: number): void {
    const p = this.scene.player;
    const f: Vec = { x: p.facing.x, y: p.facing.y };
    const color = elementColor ?? GOLD;
    const rec: CastRecord = { skillId: skill.id, counted: false };
    const sound = SKILL_SOUND[skill.action];
    if (sound) sfx(sound);
    const held = session().core.equippedWeaponKind();
    const look = shotLook(skill.action, held);
    const shotTint = look === 'fx_bolt' ? elementColor ?? ARCANE : elementColor ?? 0xffffff;
    if (plan.affinity) this.scene.fx.burst(p.x, p.y - 4, 0xffd75a);
    if (elementColor !== null && skill.element === 'Tide') this.wave(p.x, p.y, plan.radius + 24, color);

    switch (plan.shape) {
      case 'dashStrike': {
        const from = { x: p.x, y: p.y };
        const end = this.walk(from, f, plan.reach);
        p.setPosition(end.x, end.y);
        p.grantInvuln(now, 320);
        p.swingWeapon('swing');
        for (let d = 0; d <= plan.reach; d += 18) {
          const x = from.x + f.x * Math.min(d, Math.hypot(end.x - from.x, end.y - from.y));
          const y = from.y + f.y * Math.min(d, Math.hypot(end.x - from.x, end.y - from.y));
          this.flashImage('fx_streak', x, y, Math.atan2(f.y, f.x), color, 260, 1);
        }
        this.flashImage('fx_crescent', end.x + f.x * 8, end.y + f.y * 8, Math.atan2(f.y, f.x), color, 260, 1.4);
        this.hitTargets(rec, plan, stats, this.host.live().filter((m) =>
          distToSegment(m.x, m.y, from.x, from.y, end.x, end.y) <= plan.radius + bodyRadius(m)
          || Math.hypot(m.x - end.x - f.x * 8, m.y - end.y - f.y * 8) <= 16 + bodyRadius(m)));
        break;
      }
      case 'bladeStorm': {
        p.swingWeapon('swing');
        circleDirections(plan.count).forEach((d, i) => {
          this.scene.time.delayedCall(i * 28, () => {
            if (!p.active) return;
            this.flashImage('fx_crescent', p.x + d.x * 20, p.y + d.y * 20, Math.atan2(d.y, d.x), color, 220, 1.2);
          });
        });
        this.ringFlash(p.x, p.y, plan.radius, color);
        this.hitTargets(rec, plan, stats, this.inCircle(p, plan.radius));
        break;
      }
      case 'shadowStep': {
        const target = this.host.nearest(p, plan.reach, []);
        this.scene.fx.puff(p.x, p.y);
        if (!target) {
          const end = this.walk({ x: p.x, y: p.y }, f, plan.reach / 2);
          p.setPosition(end.x, end.y);
          break;
        }
        let spot = behindPoint(p, target, bodyRadius(target) + 8);
        if (this.solidAt(spot.x, spot.y)) spot = behindPoint(target, p, bodyRadius(target) + 8);
        p.setPosition(spot.x, spot.y);
        p.facing.set(target.x - spot.x, target.y - spot.y).normalize();
        p.grantInvuln(now, 300);
        p.swingWeapon('poke');
        this.scene.fx.puff(spot.x, spot.y);
        this.flashImage('fx_streak', target.x, target.y, Math.atan2(target.y - spot.y, target.x - spot.x), color, 200, 1.2);
        // A guaranteed critical stab: double damage, and it counts as a crit everywhere.
        session().send({ type: 'CriticalHit' });
        this.hitTargets(rec, { ...plan, damage: plan.damage * 2, chain: plan.chain }, stats, [target], { crit: true });
        break;
      }
      case 'knifeFan':
        p.swingWeapon('poke');
        for (const d of circleDirections(plan.count)) this.launch(look, p.x, p.y, d, plan, stats, rec, shotTint, false);
        this.ringFlash(p.x, p.y, 14, color);
        break;
      case 'volley': {
        const target = this.host.nearest(p, plan.reach, []);
        const aim = target ? norm({ x: target.x - p.x, y: target.y - p.y }) : f;
        p.swingWeapon('shot', aim);
        fanDirections(aim, plan.count, plan.spreadDeg).forEach((d, i) => {
          this.scene.time.delayedCall(i * 35, () => {
            if (p.active) this.launch(look, p.x + d.x * 6, p.y + d.y * 6, d, plan, stats, rec, shotTint, false);
          });
        });
        break;
      }
      case 'cleaver':
        p.swingWeapon('swing');
        this.launch(look, p.x + f.x * 6, p.y + f.y * 6, f, plan, stats, rec, shotTint, true);
        break;
      case 'lance': {
        const from = { x: p.x, y: p.y };
        const end = this.walk(from, f, plan.reach);
        p.swingWeapon('poke');
        const len = Math.hypot(end.x - from.x, end.y - from.y);
        this.flashImage('fx_streak', from.x + f.x * 4, from.y + f.y * 4, Math.atan2(f.y, f.x), color, 260, 2, len / 20, 0);
        this.scene.fx.dust(end.x, end.y - 6);
        this.hitTargets(rec, { ...plan, knockback: plan.knockback + 6 }, stats, this.host.live().filter((m) =>
          distToSegment(m.x, m.y, from.x, from.y, end.x, end.y) <= plan.radius + bodyRadius(m)));
        break;
      }
      case 'impale': {
        const from = { x: p.x, y: p.y };
        const end = this.walk(from, f, plan.reach);
        p.swingWeapon('poke');
        const along = (m: Monster) => (m.x - from.x) * f.x + (m.y - from.y) * f.y;
        const first = this.host.live()
          .filter((m) => along(m) > -4 && distToSegment(m.x, m.y, from.x, from.y, end.x, end.y) <= plan.radius + bodyRadius(m))
          .sort((a, b) => along(a) - along(b))[0];
        const tip = first ? { x: first.x, y: first.y } : end;
        const len = Math.hypot(tip.x - from.x, tip.y - from.y);
        this.flashImage('fx_streak', from.x + f.x * 4, from.y + f.y * 4, Math.atan2(f.y, f.x), color, 320, 1, len / 20, 0);
        if (first) {
          this.hitTargets(rec, plan, stats, [first]);
          this.stun([first], plan.stunMs);
          this.flashImage('fx_spark', first.x, first.y, 0, color, 400, 3);
        }
        break;
      }
      case 'quake': {
        p.swingWeapon('swing');
        const feet = { x: p.x, y: p.y + 4 };
        this.ringFlash(feet.x, feet.y, plan.radius, color);
        this.crack(feet.x, feet.y, plan.radius);
        this.scene.fx.dust(feet.x, feet.y - 6);
        const targets = this.inCircle(feet, plan.radius);
        this.hitTargets(rec, plan, stats, targets);
        this.stun(targets, plan.stunMs);
        this.scene.fx.shake(true);
        break;
      }
      case 'leap': {
        const from = { x: p.x, y: p.y };
        const land = this.walk(from, f, plan.reach);
        p.setVelocity(0, 0);
        p.grantInvuln(now, 420);
        p.swingWeapon('swing');
        // The landing spot is shown first, so the slam can be aimed.
        const mark = this.scene.add.graphics().setDepth(2.9);
        mark.lineStyle(1, color, 0.9).strokeCircle(land.x, land.y + 4, plan.radius).fillStyle(color, 0.15).fillCircle(land.x, land.y + 4, plan.radius);
        // One tween drives both: along the ground to the landing spot, with an 18 px arc on top.
        const jump = { t: 0 };
        this.scene.tweens.add({
          targets: jump, t: 1, duration: 340, ease: 'Sine.easeInOut',
          onUpdate: () => {
            if (p.active) p.setPosition(from.x + (land.x - from.x) * jump.t, from.y + (land.y - from.y) * jump.t - Math.sin(jump.t * Math.PI) * 18);
          },
          onComplete: () => {
            mark.destroy();
            if (!p.active) return;
            p.setPosition(land.x, land.y);
            const feet = { x: land.x, y: land.y + 4 };
            this.ringFlash(feet.x, feet.y, plan.radius, color);
            this.crack(feet.x, feet.y, plan.radius);
            this.scene.fx.dust(feet.x, feet.y - 6);
            this.scene.fx.shake(true);
            const targets = this.inCircle(feet, plan.radius);
            this.hitTargets(rec, plan, stats, targets);
            this.stun(targets, plan.stunMs);
          },
        });
        break;
      }
      case 'whirlwind': {
        const art = this.scene.add.image(p.x, p.y, 'fx_whirl').setTint(color).setDepth(6).setScale(plan.radius / 16);
        this.fields.push({ kind: 'whirlwind', x: p.x, y: p.y, until: now + plan.durationMs, nextTick: now, plan, stats, rec, art, color });
        break;
      }
      case 'rain': {
        const target = this.host.nearest(p, plan.reach, []);
        const x = target ? target.x : p.x + f.x * 60;
        const y = target ? target.y : p.y + f.y * 60;
        const art = this.scene.add.graphics().setDepth(2.9);
        art.lineStyle(1, color, 0.9).strokeCircle(x, y, plan.radius).fillStyle(color, 0.12).fillCircle(x, y, plan.radius);
        this.fields.push({ kind: 'rain', x, y, until: now + plan.durationMs, nextTick: now + 150, plan, stats, rec, art, color: shotTint });
        break;
      }
      default:
        break;
    }
  }

  /** Move projectiles and tick whirlwinds and arrow rain. Call once per frame. */
  update(now: number, paused: boolean): void {
    const dt = Math.max(0, Math.min(100, now - this.lastNow));
    this.lastNow = now;
    if (paused) return;
    this.updateShots(dt);
    const p = this.scene.player;
    for (const fd of [...this.fields]) {
      if (fd.kind === 'whirlwind') {
        fd.x = p.x;
        fd.y = p.y;
        (fd.art as Phaser.GameObjects.Image).setPosition(p.x, p.y + 2).setRotation(now / 40);
      }
      if (now >= fd.nextTick && now < fd.until) {
        fd.nextTick = Math.max(fd.nextTick + fd.plan.tickMs, now);
        if (fd.kind === 'whirlwind') {
          p.swingWeapon('swing');
          sfx('whirl');
          for (const m of this.inCircle(fd, fd.plan.radius * 1.8)) {
            const to = pullStep(m, fd, fd.plan.pull, 10);
            if (!this.solidAt(to.x, to.y)) m.setPosition(to.x, to.y);
          }
          this.hitTargets(fd.rec, fd.plan, fd.stats, this.inCircle(fd, fd.plan.radius), { quiet: true });
        } else {
          for (let i = 0; i < 3; i++) this.fallingArrow(fd);
          sfx('arrowHit');
          this.hitTargets(fd.rec, fd.plan, fd.stats, this.inCircle(fd, fd.plan.radius), { quiet: true });
        }
      }
      if (now >= fd.until) {
        fd.art.destroy();
        this.fields.splice(this.fields.indexOf(fd), 1);
      }
    }
  }

  /** Drop everything on screen (the scene is leaving). */
  clear(): void {
    for (const s of this.shots) s.sprite.destroy();
    for (const fd of this.fields) fd.art.destroy();
    this.shots = [];
    this.fields = [];
  }

  // ---- hits ----

  /** Hit these monsters with the plan (element, Chain), count the cast once, and make it feel as hard as it was. */
  private hitTargets(rec: CastRecord, plan: CastPlan, stats: DerivedStats, targets: Monster[], o: { crit?: boolean; quiet?: boolean } = {}): void {
    const live = targets.filter((m) => m.active);
    if (live.length === 0) return;
    const opts: HitOptions = {
      knockback: plan.knockback,
      unawareBonus: plan.unawareBonus,
      slow: plan.slowMs > 0 ? { ms: plan.slowMs, factor: 0.5 } : undefined,
      crit: o.crit,
    };
    const first = { x: live[0]!.x, y: live[0]!.y };
    for (const m of live) this.host.hit(m, plan.damage, opts, stats);
    if (plan.chain) {
      const next = this.host.nearest(first, 60, live);
      if (next) this.host.hit(next, Math.max(1, Math.round(plan.damage / 2)), opts, stats);
    }
    if (!rec.counted) {
      rec.counted = true;
      session().send({ type: 'SkillUsed', skillId: rec.skillId });
    }
    if (o.quiet) return;
    const feel = impactFeel(plan.damage);
    this.scene.fx.hitStop(feel.hitStopMs);
    if (feel.shake !== 'none') this.scene.fx.shake(feel.shake === 'strong');
  }

  private stun(targets: Monster[], ms: number): void {
    if (ms <= 0) return;
    const until = session().time + ms;
    for (const m of targets) {
      if (!m.active) continue;
      stagger(m.brain, ms);
      m.staggerUntil = until;
    }
  }

  private inCircle(c: Point, r: number): Monster[] {
    return this.host.live().filter((m) => Math.hypot(m.x - c.x, m.y - c.y) <= r + bodyRadius(m));
  }

  // ---- projectiles ----

  private launch(texture: string, x: number, y: number, dir: Vec, plan: CastPlan, stats: DerivedStats, rec: CastRecord, tint: number, returns: boolean): void {
    const sprite = this.scene.add.image(x, y, texture).setRotation(Math.atan2(dir.y, dir.x)).setTint(tint).setDepth(6);
    if (texture === 'fx_bolt') sprite.setBlendMode(Phaser.BlendModes.ADD);
    const speed = returns ? 180 : SHOT_SPEED;
    this.shots.push({
      sprite, vx: dir.x * speed, vy: dir.y * speed, left: plan.reach, travelled: 0,
      // Piercing widens the hit radius (4 → 5) in castPlan; those shots also pass through three monsters.
      pierce: returns ? Infinity : plan.radius > 4 ? 3 : 1, hit: new Set(), plan, stats, rec, returns, back: false, spin: returns,
    });
  }

  private updateShots(dt: number): void {
    const p = this.scene.player;
    for (const s of [...this.shots]) {
      if (s.back) {
        // Fly home to wherever the player is now.
        const d = Math.hypot(p.x - s.sprite.x, p.y - s.sprite.y) || 1;
        const speed = Math.hypot(s.vx, s.vy);
        s.vx = ((p.x - s.sprite.x) / d) * speed;
        s.vy = ((p.y - s.sprite.y) / d) * speed;
      }
      const step = Math.hypot(s.vx, s.vy) * (dt / 1000);
      s.sprite.x += s.vx * (dt / 1000);
      s.sprite.y += s.vy * (dt / 1000);
      s.travelled += step;
      if (s.spin) s.sprite.setRotation(s.sprite.rotation + dt / 40);
      else s.sprite.setRotation(Math.atan2(s.vy, s.vx));
      const { x, y } = s.sprite;
      let done = false;
      const wall = this.solidAt(x, y);
      if (!s.back && (s.travelled >= s.left || wall)) {
        if (s.returns) {
          s.back = true;
          s.hit.clear(); // the return trip hits again
        } else done = true;
      }
      if (s.back && (Math.hypot(p.x - x, p.y - y) < 8 || s.travelled > s.left * 3)) done = true;
      if (!done) {
        for (const m of this.host.live()) {
          if (s.hit.has(m) || Math.hypot(m.x - x, m.y - y) > bodyRadius(m) + 3) continue;
          s.hit.add(m);
          this.hitTargets(s.rec, s.plan, s.stats, [m], { quiet: true });
          sfx('arrowHit');
          this.flashImage('fx_spark', x, y, 0, s.sprite.tintTopLeft, 120, 1.5);
          s.pierce -= 1;
          if (s.pierce <= 0) {
            done = true;
            break;
          }
        }
      }
      if (done) {
        s.sprite.destroy();
        this.shots.splice(this.shots.indexOf(s), 1);
      }
    }
  }

  // ---- pictures ----

  private fallingArrow(fd: Field): void {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * fd.plan.radius;
    const x = fd.x + Math.cos(a) * r;
    const y = fd.y + Math.sin(a) * r;
    const texture = shotLook('Rain of Arrows', session().core.equippedWeaponKind());
    const img = this.scene.add.image(x, y - 46, texture).setRotation(Math.PI / 2).setTint(fd.color).setDepth(6);
    this.scene.tweens.add({ targets: img, y, duration: 160, onComplete: () => {
      img.destroy();
      this.flashImage('fx_spark', x, y, 0, fd.color, 120, 1.5);
    } });
  }

  private flashImage(texture: string, x: number, y: number, rotation: number, tint: number, ms: number, scale: number, sx = scale, originX = 0.5): void {
    const img = this.scene.add.image(x, y, texture).setOrigin(originX, 0.5).setRotation(rotation).setTint(tint).setScale(sx, scale).setDepth(6);
    this.scene.tweens.add({ targets: img, alpha: 0, duration: ms, onComplete: () => img.destroy() });
  }

  private ringFlash(x: number, y: number, radius: number, color: number): void {
    const g = this.scene.add.graphics().setDepth(6);
    g.fillStyle(color, 0.22).fillCircle(x, y, radius).lineStyle(2, color, 0.9).strokeCircle(x, y, radius);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
  }

  /** Tide: a wave ring that rolls outward. */
  private wave(x: number, y: number, radius: number, color: number): void {
    const img = this.scene.add.image(x, y, 'fx_ring').setTint(color).setDepth(6).setScale(0.3);
    this.scene.tweens.add({ targets: img, scale: radius / 16, alpha: 0, duration: 380, onComplete: () => img.destroy() });
  }

  private crack(x: number, y: number, radius: number): void {
    const img = this.scene.add.image(x, y, 'fx_crack').setDepth(1.6).setScale(Math.max(1, radius / 18));
    this.scene.tweens.add({ targets: img, alpha: 0, delay: 1500, duration: 300, onComplete: () => img.destroy() });
  }

  private solidAt(x: number, y: number): boolean {
    return isSolid(this.scene.grid, Math.floor(x / TILE), Math.floor((y + 4) / TILE));
  }

  /** Walk up to `reach` px along `dir` and stop before a wall (feet and both sides checked). */
  private walk(from: Point, dir: Vec, reach: number): Point {
    let end = { x: from.x, y: from.y };
    for (let step = 4; step <= reach; step += 4) {
      const nx = from.x + dir.x * step;
      const ny = from.y + dir.y * step;
      const blocked = [[0, 4], [-5, 4], [5, 4], [0, 1], [0, 7]].some(([ox, oy]) =>
        isSolid(this.scene.grid, Math.floor((nx + ox!) / TILE), Math.floor((ny + oy!) / TILE)));
      if (blocked) break;
      end = { x: nx, y: ny };
    }
    return end;
  }
}

function norm(v: Vec): Vec {
  const d = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / d, y: v.y / d };
}
