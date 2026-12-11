import Phaser from 'phaser';
import { Monster } from '../entities/Monster';
import { DUNGEON_DARKNESS } from '../game/daylight';
import { Mining } from '../game/mining';
import { session, type MapMarker } from '../game/runtime';
import type { GateRun } from '../game/session';
import { TILE } from '../game/tuning';
import { buildDungeonMap, type DungeonMap } from '../world/dungeonMap';
import { tileAt, type Point } from '../world/map';
import { revealed, roomAt } from '../world/mapView';
import { ArenaScene } from './ArenaScene';
import type { InputSnapshot } from './controls';
import type { Light } from './lighting';

type Exit = 'GateLeft' | 'GateCleared' | 'GateFailed';

/**
 * Inside a gate. The rooms come from the gate's seed; monsters do not respawn.
 * The blue portal at the entrance goes home with the loot; the bright portal that
 * opens when the boss falls clears the gate. Falling loses the gate's loot.
 */
export class DungeonScene extends ArenaScene {
  private gateId = '';
  private dmap!: DungeonMap;
  private boss: Monster | null = null;
  private homePortal: Point = { x: 0, y: 0 };
  private clearPortal: Point | null = null;
  private mining = new Mining();
  private mineBar!: Phaser.GameObjects.Graphics;
  private leaving = false;
  private run: GateRun | null = null;

  constructor() {
    super('dungeon');
  }

  init(data: { gateId: string }): void {
    this.gateId = data.gateId;
    this.ready = false;
    this.boss = null;
    this.clearPortal = null;
    this.mining = new Mining();
    this.leaving = false;
    this.run = null;
  }

  create(): void {
    const s = session();
    const gate = s.core.state.world.gates.find((g) => g.id === this.gateId);
    let built: ReturnType<typeof s.core.dungeonFor> | null = null;
    try {
      built = s.core.dungeonFor(this.gateId);
    } catch {
      // A hand-edited save can describe a gate that cannot be built.
    }
    if (!gate || !built) {
      s.note('That gate could not be opened.');
      this.leave('GateLeft');
      return;
    }
    if (!built.ok) {
      s.note('That gate has closed.');
      this.leave('GateLeft');
      return;
    }
    const d = built.value;
    this.dmap = buildDungeonMap(d);
    this.setupArena(this.dmap, this.dmap.entrance);
    this.mineBar = this.add.graphics().setDepth(7);

    // Progress made before a reload: what was killed and mined stays that way, and so does HP.
    this.run = s.gateRun(this.gateId);
    for (const key of this.run.mined) {
      const [x, y] = key.split(',').map(Number);
      if (x !== undefined && y !== undefined && tileAt(this.dmap, x, y) === 'ore') this.setTile(x, y, 'cave');
    }
    if (this.run.hp !== null) this.player.hp = Math.min(this.run.hp, s.core.derivedStats().maxHp);

    const bossDown = s.core.state.world.activeGate?.bossKilled === true;
    for (const room of this.dmap.rooms) {
      d.rooms[room.id]!.monsterIds.forEach((monsterId, i) => {
        const def = s.core.data.monsters.find((m) => m.id === monsterId);
        const spot = room.monsterSpots[i];
        const spawnId = `r${room.id}m${i}`;
        if (!def || !spot || (def.boss && bossDown) || this.run!.killed.includes(spawnId)) return;
        const m = new Monster(this, def, { id: spawnId, ...spot }, (spot.x + 0.5) * TILE, (spot.y + 0.5) * TILE, def.boss ? 2 : 1);
        this.monsters.add(m);
        if (def.boss) this.boss = m;
      });
    }

    this.homePortal = { x: this.dmap.entrance.x, y: this.dmap.entrance.y - 3 };
    this.add.image((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE, 'portal_home').setDepth(2);
    this.fx.motes((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE + 4, 0x7fd0ff);
    s.note(`${gate.trial ? 'Trial gate' : 'Gate'}, rank ${gate.rank}. Defeat the boss and step into its light to clear the gate. The blue portal takes you home with your loot.`);
    if (bossDown) this.openClearPortal();
  }

  /** Entering a room reveals it on the map; the run saves the list. */
  private revealRoom(): void {
    const t = this.playerTile();
    const room = roomAt(this.dmap, t.x, t.y);
    if (!this.run || room === null || this.run.visited.includes(room)) return;
    this.run.visited.push(room);
    this.mapVersion++;
  }

  protected isKnown(x: number, y: number): boolean {
    return revealed(this.dmap, this.run?.visited ?? [], x, y);
  }

  protected mapTitle(): string {
    const gate = session().core.state.world.gates.find((g) => g.id === this.gateId);
    return gate ? `${gate.trial ? 'Trial gate' : 'Gate'}, rank ${gate.rank}` : 'Gate';
  }

  protected mapMarkers(): MapMarker[] {
    const out: MapMarker[] = [{ ...this.homePortal, kind: 'portal' }];
    if (this.clearPortal) out.push({ ...this.clearPortal, kind: 'clear' });
    if (this.boss?.active) out.push({ ...this.dmap.boss, kind: 'boss' });
    for (const room of this.dmap.rooms) {
      for (const p of room.oreSpots) if (tileAt(this.dmap, p.x, p.y) === 'ore') out.push({ ...p, kind: 'ore' });
    }
    // Only what the player has seen.
    return out.filter((m) => this.isKnown(m.x, m.y));
  }

  protected darkness(): number {
    return DUNGEON_DARKNESS;
  }

  /** Portals light their surroundings. */
  protected lightSources(): Light[] {
    const at = (p: Point, radius: number): Light => ({ x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, radius });
    return [...super.lightSources(), at(this.homePortal, 40), ...(this.clearPortal ? [at(this.clearPortal, 56)] : [])];
  }

  protected bossForHud(): Monster | null {
    return this.boss;
  }

  protected onMonsterDied(m: Monster): void {
    const wasBoss = m === this.boss;
    this.run?.killed.push(m.spawn.id);
    m.destroy();
    if (wasBoss) {
      this.boss = null;
      this.openClearPortal();
      session().note('The boss falls. A bright portal opens where it stood.');
    }
  }

  protected onKnockedOut(): void {
    this.leave('GateFailed', this.lastHitBy);
  }

  private openClearPortal(): void {
    this.clearPortal = { ...this.dmap.boss };
    const img = this.add.image((this.clearPortal.x + 0.5) * TILE, (this.clearPortal.y + 0.5) * TILE, 'portal_clear').setDepth(2);
    this.tweens.add({ targets: img, alpha: 0.6, duration: 600, yoyo: true, repeat: -1 });
    this.fx.motes(img.x, img.y + 4, 0xffe08a);
  }

  protected interact(input: InputSnapshot, delta: number): void {
    this.mineBar.clear();
    if (this.run) this.run.hp = this.player.hp; // saved with the run, so a reload does not heal
    this.revealRoom();
    if (this.uiOpen) {
      this.mining.release();
      return;
    }
    const near = (p: Point) => Phaser.Math.Distance.Between(this.player.x, this.player.y, (p.x + 0.5) * TILE, (p.y + 0.5) * TILE) <= 18;
    if (this.clearPortal && near(this.clearPortal)) {
      this.prompt = 'E: Clear the gate';
      if (input.interact) this.leave('GateCleared');
      return;
    }
    if (near(this.homePortal)) {
      this.prompt = 'E: Go home (keep your loot)';
      if (input.interact) this.leave('GateLeft');
      return;
    }
    const t = this.facingTile();
    if (tileAt(this.dmap, t.x, t.y) !== 'ore') {
      this.mining.release();
      return;
    }
    this.prompt = 'Hold E: Mine';
    if (!input.interactHeld) {
      this.mining.release();
      return;
    }
    if (this.mining.hold(`${t.x},${t.y}`, delta)) {
      session().send({ type: 'OreMined' });
      this.setTile(t.x, t.y, 'cave');
      this.run?.mined.push(`${t.x},${t.y}`);
      this.fx.chips((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);
      return;
    }
    this.mineBar.fillStyle(0x000000, 0.6).fillRect(t.x * TILE, t.y * TILE - 5, TILE, 3);
    this.mineBar.fillStyle(0xd08a3c).fillRect(t.x * TILE, t.y * TILE - 5, TILE * this.mining.progress, 3);
  }

  /** Report how the gate ended, save, and return to the home region. */
  private leave(how: Exit, cause: string | null = null): void {
    if (this.leaving) return;
    this.leaving = true;
    this.ready = false;
    const s = session();
    if (s.core.state.world.activeGate) s.send({ type: how });
    // If the core refused that ending, still get the player out of the gate.
    if (s.core.state.world.activeGate) s.send({ type: 'GateLeft' });
    s.endGateRun();
    s.save();
    this.scene.stop();
    this.scene.wake('world', { outcome: how, cause });
  }
}
