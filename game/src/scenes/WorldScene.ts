import Phaser from 'phaser';
import type { Gate } from '../core/types';
import { Monster } from '../entities/Monster';
import { dayFraction, nightDarkness } from '../game/daylight';
import { Fishing } from '../game/fishing';
import { Mining, OreField } from '../game/mining';
import { session, type MapMarker } from '../game/runtime';
import { MONSTER_RESPAWN_MS, TILE } from '../game/tuning';
import { HOME_MAP } from '../world/homeMap';
import { HOME_SHRINES, type Shrine } from '../world/shrines';
import { parseMap, tileAt, type NamedPoint, type WorldMap } from '../world/map';
import { animateWater, ART_TEXTURE } from './artTiles';
import { ArenaScene } from './ArenaScene';
import type { InputSnapshot } from './controls';
import type { Light } from './lighting';

type GateOutcome = 'GateLeft' | 'GateCleared' | 'GateFailed';

export class WorldScene extends ArenaScene {
  map!: WorldMap;
  private fishing = new Fishing();
  private mining = new Mining();
  private ores = new OreField();
  private bobber?: Phaser.GameObjects.Image;
  private mineBar!: Phaser.GameObjects.Graphics;
  private depleted = new Map<string, Phaser.GameObjects.Image>();
  private gateSprites = new Map<string, Phaser.GameObjects.Container>();
  private gateMotes = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();
  private gateKey = '';
  private shrineSprites = new Map<string, { rune: Phaser.GameObjects.Image; motes?: Phaser.GameObjects.Particles.ParticleEmitter }>();
  private shrineKey = '';

  constructor() {
    super('world');
  }

  create(): void {
    this.map = parseMap(HOME_MAP);
    this.fishing = new Fishing();
    this.mining = new Mining();
    this.ores = new OreField();
    this.bobber = undefined;
    this.depleted = new Map();
    this.gateSprites = new Map();
    this.gateMotes = new Map();
    this.gateKey = '';
    this.setupArena(this.map, this.map.playerSpawn);
    let phase = 0;
    this.time.addEvent({ delay: 450, loop: true, callback: () => animateWater(this, (phase = (phase + 1) % 3)) });
    this.map.monsterSpawns.forEach((sp, i) => this.spawnMonster(sp, i % 2 === 0 ? 'slime' : 'wolf'));
    this.mineBar = this.add.graphics().setDepth(7);
    this.shrineSprites = new Map();
    this.shrineKey = '';
    for (const sh of HOME_SHRINES) {
      const x = (sh.x + 0.5) * TILE;
      const base = (sh.y + 1) * TILE;
      this.add.image(x, base - 2, 'shadow').setDepth(1.5);
      this.add.image(x, base, 'shrine').setOrigin(0.5, 1).setDepth(4);
      const rune = this.add.image(x, base, 'shrine_rune').setOrigin(0.5, 1).setDepth(4.1);
      // The stone blocks movement at its base; the respawn tile below stays clear.
      const block = this.add.zone(x, base - 3, 10, 6);
      this.physics.add.existing(block, true);
      this.physics.add.collider(this.player, block);
      this.shrineSprites.set(sh.id, { rune });
    }
    this.refreshShrines();
    this.events.off('wake', this.onReturn, this);
    this.events.on('wake', this.onReturn, this);

    const s = session();
    s.setGateSpawns(this.map.gateSpawns.map((g) => g.id));
    s.note(this.sys.game.device.input.touch
      ? 'Move with the stick. ATK attacks, ROLL dodges, E interacts.'
      : 'Click the game, then move with WASD or the arrow keys. Mouse wheel or + / - zooms.');
    const active = s.core.state.world.activeGate;
    if (active) {
      s.note('You are back inside the gate you were exploring.');
      this.time.delayedCall(1, () => this.enterGate(active.gateId, true));
    }
  }

  private spawnMonster(sp: NamedPoint, monsterId: string): void {
    const def = session().core.data.monsters.find((m) => m.id === monsterId);
    if (!def) return;
    this.monsters.add(new Monster(this, def, sp, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE));
  }

  protected onMonsterDied(m: Monster): void {
    const { spawn, def } = m;
    m.destroy();
    this.time.delayedCall(MONSTER_RESPAWN_MS, () => this.spawnMonster(spawn, def.id));
  }

  protected onKnockedOut(): void {
    const s = session();
    this.stopActivities();
    this.goHome();
    s.note('You were knocked out and woke up at home.');
  }

  private goHome(): void {
    const spawn = this.map.playerSpawn;
    this.player.setPosition((spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE);
    this.player.setVelocity(0, 0);
    this.player.hp = session().core.derivedStats().maxHp;
  }

  private stopActivities(): void {
    this.fishing.cancel();
    this.bobber?.destroy();
    this.bobber = undefined;
    this.mining.release();
  }

  /** Back from a gate: rest to full HP; after falling, wake up at home. */
  private onReturn(_sys: unknown, data?: { outcome?: GateOutcome }): void {
    this.player.setVelocity(0, 0);
    if (data?.outcome === 'GateFailed') this.goHome();
    else this.player.hp = session().core.derivedStats().maxHp;
  }

  private enterGate(gateId: string, resume: boolean): void {
    const s = session();
    if (!resume) {
      s.send({ type: 'GateEntered', gateId });
      if (s.core.state.world.activeGate?.gateId !== gateId) return;
    }
    this.stopActivities();
    this.player.setVelocity(0, 0);
    s.save();
    this.scene.launch('dungeon', { gateId });
    this.scene.sleep();
  }

  protected interact(input: InputSnapshot, delta: number, now: number): void {
    const s = session();
    this.mineBar.clear();
    this.refreshOres(now);
    this.refreshGates();
    this.refreshShrines();

    // Fishing continues until caught, missed or the player moves.
    if (this.fishing.phase !== 'idle') {
      const moving = input.moveX !== 0 || input.moveY !== 0;
      if (moving || this.uiOpen || this.player.dodging(now)) {
        this.stopActivities();
        return;
      }
      const out = input.interact ? this.fishing.reel(now) : this.fishing.update(now);
      if (out.kind === 'bite' && this.bobber) {
        this.bobber.setY(this.bobber.y + 2);
        this.fx.splash(this.bobber.x, this.bobber.y, 4);
      }
      if (out.kind === 'caught') s.send({ type: 'FishCaught', waitMs: out.waitMs });
      if (out.kind === 'missed') {
        s.send({ type: 'BiteMissed' });
        s.note('It got away.');
      }
      if (out.kind === 'caught' && this.bobber) this.fx.splash(this.bobber.x, this.bobber.y, 12);
      if (out.kind === 'caught' || out.kind === 'missed') this.bobber?.destroy();
      this.prompt = this.fishing.phase === 'bite' ? 'Bite! Press E!' : 'Waiting for a bite...';
      return;
    }

    if (this.uiOpen) return;
    const shrine = this.nearbyShrine();
    if (shrine && !s.core.state.world.shrines.includes(shrine.id)) {
      this.prompt = `E: Attune to the ${shrine.name} shrine`;
      if (input.interact) this.attune(shrine);
      return;
    }
    const gate = this.nearbyGate();
    if (gate) {
      this.prompt = `E: Enter the rank ${gate.rank}${gate.trial ? ' trial' : ''} gate`;
      if (input.interact) this.enterGate(gate.id, false);
      return;
    }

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
          this.fx.chips((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);
        }
        const p = this.mining.progress;
        this.mineBar.fillStyle(0x000000, 0.6).fillRect(t.x * TILE, t.y * TILE - 5, TILE, 3);
        this.mineBar.fillStyle(0xd08a3c).fillRect(t.x * TILE, t.y * TILE - 5, TILE * p, 3);
      } else {
        this.mining.release();
      }
    } else if (kind === 'anvil') {
      this.prompt = 'E: Use the anvil';
      if (input.interact) this.game.events.emit('openAnvil');
    } else {
      this.mining.release();
    }
  }

  protected shrines(): readonly Shrine[] {
    return HOME_SHRINES;
  }

  private nearbyShrine(): Shrine | null {
    for (const sh of HOME_SHRINES) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, (sh.x + 0.5) * TILE, (sh.y + 0.5) * TILE) <= 20) return sh;
    }
    return null;
  }

  private attune(sh: Shrine): void {
    const s = session();
    if (!s.run(s.core.attuneShrine(sh.id)).ok) return;
    s.note(`Attuned to the ${sh.name} shrine. You can wake here after falling.`);
    s.save();
    this.fx.burst((sh.x + 0.5) * TILE, sh.y * TILE + 4, 0x7fe8ff);
    this.refreshShrines();
  }

  /** Light the rune of each attuned shrine; redraw only when the attuned list changes. */
  private refreshShrines(): void {
    const attuned = session().core.state.world.shrines;
    const key = attuned.join(',');
    if (key === this.shrineKey) return;
    this.shrineKey = key;
    for (const sh of HOME_SHRINES) {
      const v = this.shrineSprites.get(sh.id);
      if (!v) continue;
      const on = attuned.includes(sh.id);
      this.tweens.killTweensOf(v.rune);
      v.rune.setTint(on ? 0x7fe8ff : 0x505868).setAlpha(1);
      if (on) this.tweens.add({ targets: v.rune, alpha: 0.55, duration: 900, yoyo: true, repeat: -1 });
      if (on && !v.motes) v.motes = this.fx.motes((sh.x + 0.5) * TILE, sh.y * TILE + 6, 0x7fe8ff);
    }
  }

  private nearbyGate(): Gate | null {
    for (const g of session().core.state.world.gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (sp && Phaser.Math.Distance.Between(this.player.x, this.player.y, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE) <= 18) return g;
    }
    return null;
  }

  protected mapTitle(): string {
    return `Home region, day ${session().core.state.world.day}`;
  }

  protected mapMarkers(): MapMarker[] {
    const s = session();
    const out: MapMarker[] = [{ x: this.map.anvil.x, y: this.map.anvil.y, kind: 'anvil' }];
    for (const o of this.map.oreNodes) out.push({ x: o.x, y: o.y, kind: this.ores.available(o.id, s.time) ? 'ore' : 'spent' });
    for (const g of s.core.state.world.gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (sp) out.push({ x: sp.x, y: sp.y, kind: g.trial ? 'trial' : 'gate' });
    }
    const attuned = s.core.state.world.shrines;
    for (const sh of HOME_SHRINES) out.push({ x: sh.x, y: sh.y, kind: attuned.includes(sh.id) ? 'shrine' : 'shrine_off' });
    return out;
  }

  protected darkness(): number {
    return nightDarkness(dayFraction(session().nextDayInMs));
  }

  protected darkColor(): number {
    return 0x0a1030;
  }

  /** Open gates glow at night too. */
  protected lightSources(): Light[] {
    const gates = session().core.state.world.gates.flatMap((g) => {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      return sp ? [{ x: (sp.x + 0.5) * TILE, y: (sp.y + 0.5) * TILE, radius: 40 }] : [];
    });
    const attuned = session().core.state.world.shrines;
    const shrines = HOME_SHRINES.filter((sh) => attuned.includes(sh.id))
      .map((sh) => ({ x: (sh.x + 0.5) * TILE, y: sh.y * TILE + 8, radius: 36 }));
    return [...super.lightSources(), ...gates, ...shrines];
  }

  /** Draw a portal for each open gate; redraw when the list of gates changes. */
  private refreshGates(): void {
    const gates = session().core.state.world.gates;
    const key = gates.map((g) => g.id).join(',');
    if (key === this.gateKey) return;
    this.gateKey = key;
    for (const c of this.gateSprites.values()) {
      this.tweens.killTweensOf(c.list); // the pulse tween targets the portal image inside
      c.destroy();
    }
    this.gateSprites.clear();
    for (const e of this.gateMotes.values()) e.destroy();
    this.gateMotes.clear();
    for (const g of gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (!sp) continue;
      const img = this.add.image(0, 0, g.trial ? 'gate_trial' : 'gate');
      const label = this.add.text(0, -14, g.rank, { fontFamily: 'monospace', fontSize: '8px', color: g.trial ? '#ffe08a' : '#e0c0ff', resolution: 2 }).setOrigin(0.5);
      const c = this.add.container((sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE, [img, label]).setDepth(2);
      this.tweens.add({ targets: img, alpha: 0.6, duration: 800, yoyo: true, repeat: -1 });
      this.gateSprites.set(g.id, c);
      this.gateMotes.set(g.id, this.fx.motes(c.x, c.y + 4, g.trial ? 0xffe08a : 0xc080ff));
    }
  }

  /** Cover spent ore nodes, and uncover them when they return. */
  private refreshOres(now: number): void {
    for (const node of this.map.oreNodes) {
      const spent = !this.ores.available(node.id, now);
      const cover = this.depleted.get(node.id);
      if (spent && !cover) {
        this.depleted.set(node.id, this.add.image((node.x + 0.5) * TILE, (node.y + 0.5) * TILE, ART_TEXTURE, 'ore_spent').setDepth(1));
      } else if (!spent && cover) {
        cover.destroy();
        this.depleted.delete(node.id);
      }
    }
  }
}
