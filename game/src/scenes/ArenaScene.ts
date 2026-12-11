import Phaser from 'phaser';
import type { DerivedStats } from '../core/GameCore';
import { Monster } from '../entities/Monster';
import { Player } from '../entities/Player';
import { alert, damage, stepBrain } from '../game/combat';
import { session, setPlayScene, type HudState } from '../game/runtime';
import { castPlan, Cooldowns, distToSegment, skillShort, type CastPlan } from '../game/skillCast';
import {
  ATTACK_RADIUS, ATTACK_REACH, DODGE_SPEED, LOW_HP, MONSTER_AGGRO, MONSTER_REACH, MONSTER_SPEED,
  PERFECT_DODGE_MS, TILE,
} from '../game/tuning';
import { isSolid, SOLID_KINDS, TILE_KINDS, type Grid, type Point, type TileKind } from '../world/map';
import { Controls, type InputSnapshot } from './controls';

interface Aura { until: number; nextTick: number; plan: CastPlan }
interface Trap { x: number; y: number; until: number; plan: CastPlan; sprite: Phaser.GameObjects.Image }
interface HitOptions { slow?: { ms: number; factor: number }; knockback?: number; unawareBonus?: number }

const ELEMENT_COLOR: Record<string, number> = { Frost: 0x9ad0ff, Stone: 0xc8a070, Tide: 0x4aa0e0, Shadow: 0x9a70d0, none: 0xffffff };
const dist = (a: Point, b: Point) => Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);

/**
 * The shared play scene: tilemap, player, monsters, melee, dodge rolls, gear effects and skills.
 * WorldScene (home) and DungeonScene (inside a gate) extend it.
 */
export abstract class ArenaScene extends Phaser.Scene {
  grid!: Grid;
  player!: Player;
  layer!: Phaser.Tilemaps.TilemapLayer;
  controls!: Controls;
  monsters!: Phaser.Physics.Arcade.Group;
  prompt = '';
  /** True while a UI panel is open: the player and monsters stop. */
  uiOpen = false;
  /** False until setupArena has run, and after the scene starts leaving. */
  protected ready = false;
  protected cooldowns = new Cooldowns();
  private auras: Aura[] = [];
  private traps: Trap[] = [];
  private auraRing!: Phaser.GameObjects.Graphics;

  /** A monster died and the kill was reported. Destroy it, or schedule a respawn. */
  protected abstract onMonsterDied(m: Monster): void;
  /** The player's HP reached 0. */
  protected abstract onKnockedOut(): void;
  /** Scene-specific interactions (fishing, mining, gates, portals). Runs every frame. */
  protected abstract interact(input: InputSnapshot, delta: number, now: number): void;
  /** The boss to show in the HUD, if any. */
  protected bossForHud(): Monster | null {
    return null;
  }

  /** Build the tilemap, player, camera and monster group. Call from create(); resets per-run state. */
  protected setupArena(grid: Grid, spawn: Point): void {
    this.grid = grid;
    this.prompt = '';
    this.uiOpen = false;
    this.cooldowns = new Cooldowns();
    this.auras = [];
    this.traps = [];
    const data = grid.tiles.map((row) => row.map((k) => TILE_KINDS.indexOf(k)));
    const tilemap = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = tilemap.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.layer = tilemap.createLayer(0, tileset, 0, 0)!;
    this.layer.setCollision([...SOLID_KINDS].map((k) => TILE_KINDS.indexOf(k)));

    const w = grid.width * TILE;
    const h = grid.height * TILE;
    this.physics.world.setBounds(0, 0, w, h);
    this.player = new Player(this, (spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE, session().core.derivedStats().maxHp);
    this.physics.add.collider(this.player, this.layer);
    this.cameras.main.setBounds(0, 0, w, h).startFollow(this.player, true, 0.15, 0.15);
    this.controls = new Controls(this);
    this.monsters = this.physics.add.group();
    this.physics.add.collider(this.monsters, this.layer);
    this.auraRing = this.add.graphics().setDepth(3);

    setPlayScene(this);
    this.events.off('wake', this.claimHud, this);
    this.events.on('wake', this.claimHud, this);
    this.ready = true;
  }

  private claimHud(): void {
    setPlayScene(this);
  }

  update(_time: number, delta: number): void {
    if (!this.ready) return;
    const s = session();
    s.update(delta);
    const now = s.time;
    const stats = s.core.derivedStats();
    this.player.hp = Math.min(this.player.hp, stats.maxHp);
    const input = this.controls.read();
    this.prompt = '';
    this.player.steer(input, stats, now, this.uiOpen);

    if (!this.uiOpen) {
      if (input.dodge) this.player.tryDodge(now, stats);
      if (input.attack && this.player.tryAttack(now, stats)) this.swing(stats);
      if (input.skill !== null) this.castSkill(input.skill, stats, now);
    }
    const dodge = this.player.finishedDodge(now);
    // Only a roll with a monster nearby counts, so rolling in an empty field does not farm Evasion.
    if (dodge && this.monsterNear(MONSTER_AGGRO)) s.send({ type: 'Dodge', perfect: dodge.perfect });

    this.interact(input, delta, now);
    if (!this.ready) return; // interact() may have started leaving the scene
    this.updateMonsters(delta, now, stats);
    this.updateEffects(now, stats);
    if (this.player.hp <= 0) this.onKnockedOut();
  }

  // ---- helpers for subclasses ----

  /** The tile the player stands on (feet). */
  playerTile(): Point {
    return { x: Math.floor(this.player.x / TILE), y: Math.floor((this.player.y + 4) / TILE) };
  }

  /** The tile in front of the player. */
  facingTile(): Point {
    const t = this.playerTile();
    const f = this.player.facing;
    const dx = Math.abs(f.x) >= Math.abs(f.y) ? Math.sign(f.x) : 0;
    const dy = dx === 0 ? Math.sign(f.y) : 0;
    return { x: t.x + dx, y: t.y + dy };
  }

  /** Change one tile in the grid and on screen (collision follows the new kind). */
  protected setTile(x: number, y: number, kind: TileKind): void {
    this.grid.tiles[y]![x] = kind;
    this.layer.putTileAt(TILE_KINDS.indexOf(kind), x, y);
  }

  protected liveMonsters(): Monster[] {
    return this.monsters.getChildren().filter((o) => o.active) as Monster[];
  }

  protected monsterNear(range: number): boolean {
    return this.liveMonsters().some((m) => dist(m, this.player) <= range);
  }

  hud(): HudState {
    const s = session();
    const now = s.time;
    const hotkeys = s.core.state.hotkeys.map((id, slot) => {
      const skill = id ? s.core.state.skills.find((k) => k.id === id) : undefined;
      if (!skill) return { slot, label: `${slot + 1}`, ready: 1, empty: true };
      const cd = castPlan(skill, 0).cooldownMs;
      return { slot, label: `${slot + 1} ${skillShort(skill.name)}`, ready: 1 - this.cooldowns.remaining(skill.id, now) / cd, empty: false };
    });
    const boss = this.bossForHud();
    return {
      hp: this.player.hp,
      maxHp: s.core.derivedStats().maxHp,
      prompt: this.prompt,
      hotkeys,
      boss: boss && boss.active ? { name: boss.def.name, hp: Math.max(0, boss.hp), maxHp: boss.def.hp } : null,
    };
  }

  // ---- combat ----

  private swing(stats: DerivedStats): void {
    const f = this.player.facing;
    const cx = this.player.x + f.x * ATTACK_REACH;
    const cy = this.player.y + f.y * ATTACK_REACH;
    const fx = this.add.image(cx, cy, 'swing').setDepth(6).setRotation(Math.atan2(f.y, f.x));
    this.time.delayedCall(90, () => fx.destroy());

    const hit: Monster[] = [];
    let first: Point | null = null;
    // Frostbite (slowOnHit) slows by its value, up to 60%.
    const slow = stats.slowOnHit > 0 ? { ms: 1500, factor: 1 - Math.min(0.6, stats.slowOnHit) } : undefined;
    for (const m of this.liveMonsters()) {
      if (Phaser.Math.Distance.Between(cx, cy, m.x, m.y) > ATTACK_RADIUS + 6 * m.size) continue;
      const crit = Math.random() < stats.critChance;
      if (crit) session().send({ type: 'CriticalHit' });
      first ??= { x: m.x, y: m.y };
      hit.push(m);
      this.hitMonster(m, damage(stats.attack, 0, crit), { slow }, stats);
    }
    // Tempest (chainHit): each point also strikes one more nearby monster for half damage.
    for (let i = 0; i < stats.chainHit && first; i++) {
      const next = this.nearestTo(first, 60, hit);
      if (!next) break;
      hit.push(next);
      this.hitMonster(next, Math.max(1, Math.round(stats.attack / 2)), { slow }, stats);
    }
  }

  /** Damage one monster: alert it, flash, shove, slow, heal from Vampiric, and report a kill. */
  protected hitMonster(m: Monster, amount: number, o: HitOptions, stats: DerivedStats): void {
    if (!m.active) return;
    const s = session();
    const unaware = alert(m.brain);
    if (m.firstHitUnaware === null) m.firstHitUnaware = unaware;
    const dealt = Math.max(1, Math.round(amount * (unaware ? (o.unawareBonus ?? 1) : 1)));
    m.hp -= dealt;
    m.hit(s.time, this.player.x, this.player.y, 2.5 + (o.knockback ?? 0));
    if (o.slow) m.slow(s.time + o.slow.ms, o.slow.factor);
    if (m.hp <= 0) {
      const lowHp = this.player.hp / stats.maxHp < LOW_HP;
      s.kill(m.def.id, m.firstHitUnaware === true, lowHp);
    }
    if (stats.lifesteal > 0) this.player.hp = Math.min(stats.maxHp, this.player.hp + Math.round(dealt * stats.lifesteal));
    if (m.hp <= 0) this.onMonsterDied(m);
  }

  private nearestTo(p: Point, range: number, exclude: Monster[]): Monster | null {
    let best: Monster | null = null;
    let bestD = range;
    for (const m of this.liveMonsters()) {
      if (exclude.includes(m)) continue;
      const d = dist(m, p);
      if (d <= bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  private updateMonsters(delta: number, now: number, stats: DerivedStats): void {
    if (this.uiOpen) {
      for (const m of this.liveMonsters()) m.setVelocity(0, 0);
      return;
    }
    // While rolling, the player moves away fast, so a strike is judged over the roll's reach too.
    const rollReach = this.player.dodging(now) ? (DODGE_SPEED * PERFECT_DODGE_MS) / 1000 : 0;
    for (const m of this.liveMonsters()) {
      const d = dist(m, this.player);
      const reach = MONSTER_REACH * m.size;
      const { strikes } = stepBrain(m.brain, d, delta, reach);
      if (m.brain.state === 'chase') this.physics.moveToObject(m, this.player, MONSTER_SPEED * m.speedFactor(now));
      else m.setVelocity(0, 0);
      m.showState(now);
      if (strikes && d <= reach + 6 + rollReach) {
        const taken = this.player.struck(now, damage(m.def.damage, stats.defense, false));
        if (taken > 0) session().send({ type: 'DamageTaken', amount: taken });
      }
    }
  }

  // ---- skills ----

  private castSkill(slot: number, stats: DerivedStats, now: number): void {
    const s = session();
    const id = s.core.state.hotkeys[slot];
    if (!id) {
      s.note(`Hotkey ${slot + 1} is empty. Set it in the System panel.`);
      return;
    }
    const skill = s.core.state.skills.find((k) => k.id === id);
    if (!skill || !this.cooldowns.ready(id, now)) return;
    const plan = castPlan(skill, stats.attack);
    this.cooldowns.start(id, now, plan.cooldownMs);
    s.send({ type: 'SkillUsed', skillId: id });

    const color = ELEMENT_COLOR[skill.element] ?? 0xffffff;
    const f = this.player.facing;
    const px = this.player.x;
    const py = this.player.y;
    const hits = (m: Monster, x: number, y: number, r: number) => Phaser.Math.Distance.Between(m.x, m.y, x, y) <= r + 6 * m.size;

    switch (plan.shape) {
      case 'arc': {
        const cx = px + f.x * plan.reach;
        const cy = py + f.y * plan.reach;
        this.flashShape((g) => g.fillStyle(color, 0.45).fillCircle(cx, cy, plan.radius));
        this.hitWhere((m) => hits(m, cx, cy, plan.radius), plan, stats);
        break;
      }
      case 'circle':
        this.flashShape((g) => g.lineStyle(3, color, 0.8).strokeCircle(px, py, plan.radius));
        this.hitWhere((m) => hits(m, px, py, plan.radius), plan, stats);
        break;
      case 'line': {
        let ex = px;
        let ey = py;
        for (let step = 4; step <= plan.reach; step += 4) {
          const nx = px + f.x * step;
          const ny = py + f.y * step;
          if (isSolid(this.grid, Math.floor(nx / TILE), Math.floor((ny + 4) / TILE))) break;
          ex = nx;
          ey = ny;
        }
        this.player.setPosition(ex, ey);
        this.player.grantInvuln(now, 300);
        this.flashShape((g) => g.lineStyle(plan.radius, color, 0.35).lineBetween(px, py, ex, ey));
        this.hitWhere((m) => distToSegment(m.x, m.y, px, py, ex, ey) <= plan.radius + 6 * m.size, plan, stats);
        break;
      }
      case 'aura':
        this.auras.push({ until: now + plan.durationMs, nextTick: now, plan });
        break;
      case 'trap': {
        const x = px + f.x * plan.reach;
        const y = py + f.y * plan.reach;
        const sprite = this.add.image(x, y, 'trap').setDepth(2).setTint(color);
        this.traps.push({ x, y, until: now + plan.durationMs, plan, sprite });
        break;
      }
    }
  }

  /** Hit every live monster that passes `test`; Chain adds one more nearby monster at half damage. */
  private hitWhere(test: (m: Monster) => boolean, plan: CastPlan, stats: DerivedStats): void {
    const targets = this.liveMonsters().filter(test);
    const opts: HitOptions = {
      knockback: plan.knockback,
      unawareBonus: plan.unawareBonus,
      slow: plan.slowMs > 0 ? { ms: plan.slowMs, factor: 0.5 } : undefined,
    };
    const first = targets[0] ? { x: targets[0].x, y: targets[0].y } : null;
    for (const m of targets) this.hitMonster(m, plan.damage, opts, stats);
    if (plan.chain && first) {
      const next = this.nearestTo(first, 60, targets);
      if (next) this.hitMonster(next, Math.max(1, Math.round(plan.damage / 2)), opts, stats);
    }
  }

  private flashShape(draw: (g: Phaser.GameObjects.Graphics) => void): void {
    const g = this.add.graphics().setDepth(6);
    draw(g);
    this.tweens.add({ targets: g, alpha: 0, duration: 250, onComplete: () => g.destroy() });
  }

  private updateEffects(now: number, stats: DerivedStats): void {
    this.auraRing.clear();
    if (this.uiOpen) return;
    this.auras = this.auras.filter((a) => a.until > now);
    for (const a of this.auras) {
      this.auraRing.lineStyle(1, 0x9ad0ff, 0.7).strokeCircle(this.player.x, this.player.y, a.plan.radius);
      if (now >= a.nextTick) {
        a.nextTick += 1000;
        this.hitWhere((m) => dist(m, this.player) <= a.plan.radius + 6 * m.size, a.plan, stats);
      }
    }
    for (const t of [...this.traps]) {
      const sprung = this.liveMonsters().some((m) => dist(m, t) <= t.plan.radius + 6 * m.size);
      if (!sprung && t.until > now) continue;
      this.traps.splice(this.traps.indexOf(t), 1);
      t.sprite.destroy();
      if (sprung) {
        this.flashShape((g) => g.lineStyle(2, 0xffffff, 0.8).strokeCircle(t.x, t.y, t.plan.radius * 2));
        this.hitWhere((m) => dist(m, t) <= t.plan.radius * 2 + 6 * m.size, t.plan, stats);
      }
    }
  }
}
