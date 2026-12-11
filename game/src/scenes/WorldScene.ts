import Phaser from 'phaser';
import { Monster } from '../entities/Monster';
import { Player } from '../entities/Player';
import { alert, damage, stepBrain } from '../game/combat';
import { Fishing } from '../game/fishing';
import { Mining, OreField } from '../game/mining';
import { session } from '../game/runtime';
import {
  ATTACK_REACH, ATTACK_RADIUS, DODGE_SPEED, LOW_HP, MONSTER_AGGRO, MONSTER_REACH, MONSTER_RESPAWN_MS, MONSTER_SPEED,
  PERFECT_DODGE_MS, TILE,
} from '../game/tuning';
import { HOME_MAP } from '../world/homeMap';
import { parseMap, SOLID_KINDS, TILE_KINDS, tileAt, type WorldMap } from '../world/map';
import { Controls, type InputSnapshot } from './controls';

export interface HudState {
  hp: number;
  maxHp: number;
  prompt: string;
}

export class WorldScene extends Phaser.Scene {
  map!: WorldMap;
  player!: Player;
  layer!: Phaser.Tilemaps.TilemapLayer;
  controls!: Controls;
  prompt = '';
  /** True while a UI panel is open: the player stops and ignores game keys. */
  uiOpen = false;
  monsters!: Phaser.Physics.Arcade.Group;
  private fishing = new Fishing();
  private mining = new Mining();
  private ores = new OreField();
  private bobber?: Phaser.GameObjects.Image;
  private mineBar!: Phaser.GameObjects.Graphics;
  private depleted = new Map<string, Phaser.GameObjects.Image>();

  constructor() {
    super('world');
  }

  create(): void {
    this.map = parseMap(HOME_MAP);
    const data = this.map.tiles.map((row) => row.map((k) => TILE_KINDS.indexOf(k)));
    const tilemap = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = tilemap.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.layer = tilemap.createLayer(0, tileset, 0, 0)!;
    this.layer.setCollision([...SOLID_KINDS].map((k) => TILE_KINDS.indexOf(k)));

    const w = this.map.width * TILE;
    const h = this.map.height * TILE;
    this.physics.world.setBounds(0, 0, w, h);
    const spawn = this.map.playerSpawn;
    this.player = new Player(this, (spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE, session().core.derivedStats().maxHp);
    this.physics.add.collider(this.player, this.layer);
    this.cameras.main.setBounds(0, 0, w, h).startFollow(this.player, true, 0.15, 0.15);

    this.controls = new Controls(this);
    this.monsters = this.physics.add.group();
    this.physics.add.collider(this.monsters, this.layer);
    this.map.monsterSpawns.forEach((sp, i) => this.spawnMonster(sp, i % 2 === 0 ? 'slime' : 'wolf'));
    this.mineBar = this.add.graphics().setDepth(7);
    session().note(this.sys.game.device.input.touch
      ? 'Move with the stick. ATK attacks, ROLL dodges, E interacts.'
      : 'Click the game, then move with WASD or the arrow keys.');
  }

  update(_time: number, delta: number): void {
    const s = session();
    s.update(delta);
    const now = s.time;
    const stats = s.core.derivedStats();
    this.player.hp = Math.min(this.player.hp, stats.maxHp);
    const input: InputSnapshot = this.controls.read();
    this.prompt = '';
    this.player.steer(input, stats, now, this.uiOpen);

    if (!this.uiOpen) {
      if (input.dodge && this.player.tryDodge(now, stats)) { /* roll started */ }
      if (input.attack && this.player.tryAttack(now, stats)) this.swing(stats);
    }
    const dodge = this.player.finishedDodge(now);
    // Only a roll with a monster nearby counts, so rolling in an empty field does not farm Evasion.
    if (dodge && this.monsterNear(MONSTER_AGGRO)) s.send({ type: 'Dodge', perfect: dodge.perfect });

    this.updateActivities(input, delta, now);
    this.updateMonsters(delta, now, stats.defense);
    if (this.player.hp <= 0) this.knockedOut();
  }

  /** The tile the player stands on (feet). */
  playerTile(): { x: number; y: number } {
    return { x: Math.floor(this.player.x / TILE), y: Math.floor((this.player.y + 4) / TILE) };
  }

  /** The tile in front of the player. */
  facingTile(): { x: number; y: number } {
    const t = this.playerTile();
    const f = this.player.facing;
    const dx = Math.abs(f.x) >= Math.abs(f.y) ? Math.sign(f.x) : 0;
    const dy = dx === 0 ? Math.sign(f.y) : 0;
    return { x: t.x + dx, y: t.y + dy };
  }

  private spawnMonster(sp: { id: string; x: number; y: number }, monsterId: string): void {
    const def = session().core.data.monsters.find((m) => m.id === monsterId);
    if (!def) return;
    const m = new Monster(this, def, sp, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE);
    this.monsters.add(m);
  }

  private swing(stats: import('../core/GameCore').DerivedStats): void {
    const s = session();
    const f = this.player.facing;
    const cx = this.player.x + f.x * ATTACK_REACH;
    const cy = this.player.y + f.y * ATTACK_REACH;
    const fx = this.add.image(cx, cy, 'swing').setDepth(6).setRotation(Math.atan2(f.y, f.x));
    this.time.delayedCall(90, () => fx.destroy());

    for (const obj of [...this.monsters.getChildren()]) {
      const m = obj as Monster;
      if (!m.active || Phaser.Math.Distance.Between(cx, cy, m.x, m.y) > ATTACK_RADIUS + 6) continue;
      const crit = Math.random() < stats.critChance;
      if (crit) s.send({ type: 'CriticalHit' });
      const unaware = alert(m.brain);
      if (m.firstHitUnaware === null) m.firstHitUnaware = unaware;
      m.hp -= damage(stats.attack, 0, crit);
      m.hit(s.time, this.player.x, this.player.y, 2.5);
      if (m.hp <= 0) this.monsterDied(m, stats.maxHp);
    }
  }

  private monsterDied(m: Monster, maxHp: number): void {
    const lowHp = this.player.hp / maxHp < LOW_HP;
    session().kill(m.def.id, m.firstHitUnaware === true, lowHp);
    const { spawn, def } = m;
    m.destroy();
    this.time.delayedCall(MONSTER_RESPAWN_MS, () => this.spawnMonster(spawn, def.id));
  }

  /** Is any live monster within `range` px of the player? */
  private monsterNear(range: number): boolean {
    return this.monsters.getChildren().some((o) => {
      const m = o as Monster;
      return m.active && Phaser.Math.Distance.Between(m.x, m.y, this.player.x, this.player.y) <= range;
    });
  }

  private updateMonsters(delta: number, now: number, defense: number): void {
    if (this.uiOpen) {
      for (const obj of this.monsters.getChildren()) (obj as Monster).setVelocity(0, 0);
      return;
    }
    // While rolling, the player moves away fast, so a strike is judged over the roll's reach too.
    const reach = MONSTER_REACH + 6 + (this.player.dodging(now) ? (DODGE_SPEED * PERFECT_DODGE_MS) / 1000 : 0);
    for (const obj of this.monsters.getChildren()) {
      const m = obj as Monster;
      if (!m.active) continue;
      const dist = Phaser.Math.Distance.Between(m.x, m.y, this.player.x, this.player.y);
      const { strikes } = stepBrain(m.brain, dist, delta);
      if (m.brain.state === 'chase') this.physics.moveToObject(m, this.player, MONSTER_SPEED);
      else m.setVelocity(0, 0);
      m.showState(now);
      if (strikes && dist <= reach) {
        const taken = this.player.struck(now, damage(m.def.damage, defense, false));
        if (taken > 0) session().send({ type: 'DamageTaken', amount: taken });
      }
    }
  }

  private knockedOut(): void {
    const s = session();
    this.fishing.cancel();
    this.bobber?.destroy();
    this.mining.release();
    const spawn = this.map.playerSpawn;
    this.player.setPosition((spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE);
    this.player.hp = s.core.derivedStats().maxHp;
    s.note('You were knocked out and woke up at home.');
  }

  private updateActivities(input: InputSnapshot, delta: number, now: number): void {
    const s = session();
    this.mineBar.clear();
    this.refreshOres(now);

    // Fishing continues until caught, missed or the player moves.
    if (this.fishing.phase !== 'idle') {
      const moving = input.moveX !== 0 || input.moveY !== 0;
      if (moving || this.uiOpen || this.player.dodging(now)) {
        this.fishing.cancel();
        this.bobber?.destroy();
        return;
      }
      const out = input.interact ? this.fishing.reel(now) : this.fishing.update(now);
      if (out.kind === 'bite') this.bobber?.setY(this.bobber.y + 2);
      if (out.kind === 'caught') s.send({ type: 'FishCaught', waitMs: out.waitMs });
      if (out.kind === 'missed') {
        s.send({ type: 'BiteMissed' });
        s.note('It got away.');
      }
      if (out.kind === 'caught' || out.kind === 'missed') this.bobber?.destroy();
      this.prompt = this.fishing.phase === 'bite' ? 'Bite! Press E!' : 'Waiting for a bite...';
      return;
    }

    if (this.uiOpen) return;
    const t = this.facingTile();
    const kind = tileAt(this.map, t.x, t.y);

    if (kind === 'water') {
      this.prompt = 'E: Fish';
      if (input.interact) {
        this.fishing.cast(now);
        this.bobber = this.add.image((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, 'bobber').setDepth(3);
      }
    } else if (kind === 'ore') {
      const node = this.map.oreNodes.find((o) => o.x === t.x && o.y === t.y);
      if (!node) return;
      if (!this.ores.available(node.id, now)) {
        this.prompt = 'This vein is spent. It will return.';
        this.mining.release();
        return;
      }
      this.prompt = 'Hold E: Mine';
      if (input.interactHeld) {
        if (this.mining.hold(node.id, delta)) {
          s.send({ type: 'OreMined' });
          this.ores.deplete(node.id, now);
        }
        const p = this.mining.progress;
        this.mineBar.fillStyle(0x000000, 0.6).fillRect(t.x * TILE, t.y * TILE - 5, TILE, 3);
        this.mineBar.fillStyle(0xd08a3c).fillRect(t.x * TILE, t.y * TILE - 5, TILE * p, 3);
      } else {
        this.mining.release();
      }
    } else if (kind === 'anvil') {
      this.prompt = 'E: Use the anvil';
      if (input.interact) this.events.emit('openAnvil');
    } else {
      this.mining.release();
    }
  }

  /** Cover spent ore nodes, and uncover them when they return. */
  private refreshOres(now: number): void {
    for (const node of this.map.oreNodes) {
      const spent = !this.ores.available(node.id, now);
      const cover = this.depleted.get(node.id);
      if (spent && !cover) {
        this.depleted.set(node.id, this.add.image((node.x + 0.5) * TILE, (node.y + 0.5) * TILE, 'depleted').setDepth(1));
      } else if (!spent && cover) {
        cover.destroy();
        this.depleted.delete(node.id);
      }
    }
  }

  hud(): HudState {
    return { hp: this.player.hp, maxHp: session().core.derivedStats().maxHp, prompt: this.prompt };
  }
}
