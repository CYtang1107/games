import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { session } from '../game/runtime';
import { TILE } from '../game/tuning';
import { HOME_MAP } from '../world/homeMap';
import { parseMap, SOLID_KINDS, TILE_KINDS, type WorldMap } from '../world/map';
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
    session().note('Click the game, then move with WASD or the arrow keys.');
  }

  update(_time: number, delta: number): void {
    const s = session();
    s.update(delta);
    const now = s.time;
    const stats = s.core.derivedStats();
    const input: InputSnapshot = this.controls.read();
    this.player.steer(input, stats, now, this.uiOpen);
    this.prompt = '';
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

  hud(): HudState {
    return { hp: this.player.hp, maxHp: session().core.derivedStats().maxHp, prompt: this.prompt };
  }
}
