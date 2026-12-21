import Phaser from 'phaser';
import { PERKS, SHADE_FOLLOW, SHADE_GUARD, shadeDamage, shadeKind, shadeSpeed } from '../core/companions';
import type { Companion } from '../core/types';
import type { MonsterDef } from '../data/monsters';
import { monsterFrame, type Monster } from '../entities/Monster';
import { distToSegment } from '../game/skillCast';
import { MONSTER_SPEED } from '../game/tuning';
import type { HitOptions } from './ArenaScene';
import { reducedMotion } from './fx';

/** Shades are dark purple, a little see-through. */
export const SHADE_TINT = 0x8458dc;
export const SHADE_GLOW = 0xa070ff;
const SPEED = MONSTER_SPEED * 2;
/** Further than this from the player (a dash, a teleport), a shade steps back to their side. */
const LEASH = 220;

interface Shade {
  c: Companion;
  def: MonsterDef;
  sprite: Phaser.GameObjects.Sprite;
  /** A soft purple light under it, so it reads on dark floors. */
  glow: Phaser.GameObjects.Image;
  /** Game time of the next attack. */
  next: number;
  trailAt: number;
  slot: number;
}

interface Burn { m: Monster; amount: number; ticks: number; next: number; shade: Shade }

export interface SquadHooks {
  player(): { x: number; y: number };
  live(): Monster[];
  hit(m: Monster, amount: number, o: HitOptions): void;
  /** Leech: heal the player by this share of max HP. */
  heal(share: number): void;
  burst(x: number, y: number, color: number): void;
  /** True where shades only follow and never attack (overworld towns). Absent: never calm. */
  calm?(x: number, y: number): boolean;
}

/**
 * The active shades in a gate, the tower or the overworld: they follow the player, go for monsters near
 * the player, and hit with their kind's perk. Monsters never target them and they take no damage.
 */
export class ShadeSquad {
  private shades: Shade[] = [];
  private burns: Burn[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly hooks: SquadHooks, private readonly defs: readonly MonsterDef[]) {}

  /** Where each shade is, for the e2e test. */
  get positions(): { id: string; monsterId: string; x: number; y: number }[] {
    return this.shades.map((s) => ({ id: s.c.id, monsterId: s.c.monsterId, x: s.sprite.x, y: s.sprite.y }));
  }

  /** Match the active roster: new shades rise beside the player, rested or released ones fade. */
  sync(active: readonly Companion[]): void {
    const ids = active.map((c) => c.id);
    for (const s of [...this.shades]) {
      if (ids.includes(s.c.id)) continue;
      this.shades.splice(this.shades.indexOf(s), 1);
      this.hooks.burst(s.sprite.x, s.sprite.y, SHADE_GLOW);
      s.sprite.destroy();
      s.glow.destroy();
    }
    active.forEach((c, slot) => {
      const have = this.shades.find((s) => s.c.id === c.id);
      if (have) {
        have.c = c;
        have.slot = slot;
        return;
      }
      const def = this.defs.find((d) => d.id === c.monsterId);
      if (!def) return;
      const p = this.spot(slot);
      const sprite = this.scene.add.sprite(p.x, p.y, 'dungeon', monsterFrame(c.monsterId))
        .setTint(SHADE_TINT).setAlpha(0.8).setDepth(3.95);
      const glow = this.scene.add.image(p.x, p.y + 4, 'light').setTint(SHADE_GLOW).setBlendMode(Phaser.BlendModes.ADD)
        .setDisplaySize(30, 18).setAlpha(0.4).setDepth(3.85);
      this.shades.push({ c, def, sprite, glow, next: 0, trailAt: 0, slot });
      this.hooks.burst(p.x, p.y, SHADE_GLOW);
    });
  }

  /** Remove every shade at once (the player fell, or came back from a gate); the next sync raises them again. */
  clear(): void {
    for (const s of this.shades) {
      s.sprite.destroy();
      s.glow.destroy();
    }
    this.shades = [];
    this.burns = [];
  }

  update(dt: number, now: number): void {
    const player = this.hooks.player();
    const calm = this.hooks.calm;
    // In town the shades only follow: no monster is a target.
    const live = calm?.(player.x, player.y) ? [] : this.hooks.live().filter((m) => !calm?.(m.x, m.y));
    const still = reducedMotion();
    for (const s of this.shades) {
      const sp = s.sprite;
      if (Phaser.Math.Distance.Between(sp.x, sp.y, player.x, player.y) > LEASH) {
        const p = this.spot(s.slot);
        sp.setPosition(p.x, p.y);
      }
      // The nearest monster that is close to the player.
      let target: Monster | null = null;
      let best = Infinity;
      for (const m of live) {
        if (Phaser.Math.Distance.Between(m.x, m.y, player.x, player.y) > SHADE_GUARD) continue;
        const d = Phaser.Math.Distance.Between(m.x, m.y, sp.x, sp.y);
        if (d < best) { best = d; target = m; }
      }
      const step = SPEED * shadeSpeed(s.c.monsterId) * dt / 1000;
      if (target) {
        const reach = 10 + 6 * target.size;
        if (best > reach) this.moveTo(sp, target.x, target.y, step);
        else if (now >= s.next) this.attack(s, target, now);
      } else {
        const home = this.spot(s.slot);
        if (Phaser.Math.Distance.Between(sp.x, sp.y, player.x, player.y) > SHADE_FOLLOW - 12
          || Phaser.Math.Distance.Between(sp.x, sp.y, home.x, home.y) > 6) this.moveTo(sp, home.x, home.y, step * 0.8);
      }
      // A faint trail and a slow bob (neither with reduce motion on).
      sp.setAlpha(still ? 0.76 : 0.72 + 0.08 * Math.sin(now / 260 + s.slot));
      s.glow.setPosition(sp.x, sp.y + 4);
      if (!still && now >= s.trailAt) {
        s.trailAt = now + 110;
        const ghost = this.scene.add.image(sp.x, sp.y, sp.texture.key, sp.frame.name)
          .setTint(SHADE_TINT).setAlpha(0.22).setDepth(3.9).setFlipX(sp.flipX);
        this.scene.tweens.add({ targets: ghost, alpha: 0, scale: 0.8, duration: 380, onComplete: () => ghost.destroy() });
      }
    }
    for (const b of [...this.burns]) {
      if (now < b.next) continue;
      if (!b.m.active || b.ticks <= 0) {
        this.burns.splice(this.burns.indexOf(b), 1);
        continue;
      }
      b.ticks--;
      b.next = now + PERKS.burn.ms / 4;
      this.hooks.burst(b.m.x, b.m.y - 4, 0xff8040);
      this.hooks.hit(b.m, b.amount, { knockback: -2.5, shade: { id: b.shade.c.id, x: b.m.x, y: b.m.y } });
    }
  }

  /** Where a shade waits: beside and a little behind the player. */
  private spot(slot: number): { x: number; y: number } {
    const p = this.hooks.player();
    const a = Math.PI * (0.75 + 0.5 * slot);
    return { x: p.x + Math.cos(a) * 22, y: p.y + Math.sin(a) * 14 + 4 };
  }

  private moveTo(sp: Phaser.GameObjects.Sprite, x: number, y: number, step: number): void {
    const d = Phaser.Math.Distance.Between(sp.x, sp.y, x, y);
    if (d < 1) return;
    const k = Math.min(1, step / d);
    if (Math.abs(x - sp.x) > 1) sp.setFlipX(x < sp.x);
    sp.setPosition(sp.x + (x - sp.x) * k, sp.y + (y - sp.y) * k);
  }

  private attack(s: Shade, target: Monster, now: number): void {
    const kind = shadeKind(s.c.monsterId);
    s.next = now + kind.intervalMs;
    const sp = s.sprite;
    const damage = shadeDamage(s.def.damage, s.c.level, s.c.monsterId);
    const o: HitOptions = { shade: { id: s.c.id, x: sp.x, y: sp.y } };
    if (kind.perk === 'slow') o.slow = { ms: PERKS.slow.ms, factor: PERKS.slow.factor };
    if (kind.perk === 'knockback') o.knockback = PERKS.knockback;
    // A short lunge and a purple slash.
    sp.setFlipX(target.x < sp.x);
    this.scene.tweens.add({ targets: sp, x: sp.x + (target.x - sp.x) * 0.35, y: sp.y + (target.y - sp.y) * 0.35, duration: 70, yoyo: true });
    const slash = this.scene.add.graphics().setDepth(6);
    slash.lineStyle(2, SHADE_GLOW, 0.9).lineBetween(sp.x, sp.y, target.x, target.y);
    this.scene.tweens.add({ targets: slash, alpha: 0, duration: 160, onComplete: () => slash.destroy() });
    let targets = [target];
    if (kind.perk === 'pierce') {
      const len = Math.max(1, Phaser.Math.Distance.Between(sp.x, sp.y, target.x, target.y));
      const ex = sp.x + (target.x - sp.x) / len * PERKS.pierce.length, ey = sp.y + (target.y - sp.y) / len * PERKS.pierce.length;
      targets = [target, ...this.hooks.live().filter((m) => m !== target && !this.hooks.calm?.(m.x, m.y)
        && distToSegment(m.x, m.y, sp.x, sp.y, ex, ey) <= PERKS.pierce.width + 6 * m.size)];
      slash.lineStyle(3, SHADE_GLOW, 0.5).lineBetween(sp.x, sp.y, ex, ey);
    }
    for (const m of targets) {
      if (!m.active) continue;
      const alive = m;
      this.hooks.hit(m, damage, o);
      if (kind.perk === 'burn' && alive.active) {
        this.burns.push({ m: alive, amount: Math.max(1, Math.round(damage * PERKS.burn.share / 4)), ticks: 4, next: now + PERKS.burn.ms / 4, shade: s });
      }
    }
    if (kind.perk === 'leech') this.hooks.heal(PERKS.leech);
  }
}
