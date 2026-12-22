import { ELITE } from '../core/companions';
import { riftSpot, type RiftFoe } from '../core/rifts';
import { Rift } from './rift';
import { FINALE_TILE, finaleOpen, finaleWon } from '../core/finale';
import { missingLine, SealedGate } from './sealedGate';
import { outdoors } from './weather';
import { dressMine } from './stone';
import Phaser from 'phaser';
import { sfx } from '../audio/player';
import { Monster } from '../entities/Monster';
import { DUMMY_SWING_MS, DUMMY_WINDUP_MS, TrainingDummy } from '../entities/TrainingDummy';
import { activeQuest } from '../core/tutorial';
import { blockOutcome } from '../game/guard';
import { inReach, nearestSpot, tagSide, type Spot } from '../game/nearest';
import { dayFraction, nightDarkness } from '../game/daylight';
import { Mining, OreField } from '../game/mining';
import { session, type MapMarker, type MapView } from '../game/runtime';
import { MONSTER_RESPAWN_MS, TILE } from '../game/tuning';
import { monsterName, shrineName, t as tr, type MsgKey } from '../i18n';
import { HOME_MAP } from '../world/homeMap';
import { respawnTile, type Shrine } from '../world/shrines';
import { tileAt, type NamedPoint, type Point, type TileKind, type WorldMap } from '../world/map';
import { allGateSpawnIds, deathChoices, exitAt, inTown, townCentre, region, regionMap, regionOfShrine, roadOpen, shrineById, type Region, type RegionId } from '../world/regions';
import { animateWater, ART_TEXTURE } from './artTiles';
import { ArenaScene } from './ArenaScene';
import { rankInk } from '../core/progression';
import type { InputSnapshot } from './controls';
import type { Light } from './lighting';

const DRAW_TILE = { x: 2, y: 27 };
const DRAW_X = (DRAW_TILE.x+0.5)*TILE;
const DRAW_Y = (DRAW_TILE.y+0.5)*TILE;
/** The training dummy stands east of the house, clear of the paths to the draw, the shops and the gates. */
export const DUMMY_TILE = { x: 16, y: 24 };
/** It swings only at a player this close (and only during the guard and parry quests). */
const DUMMY_RANGE = 3 * TILE;

type GateOutcome = 'GateLeft' | 'GateCleared' | 'GateFailed' | 'FinaleLost' | 'FinaleWon';

export class WorldScene extends ArenaScene {
  map!: WorldMap;
  /** The region on screen (world.region), its map, shrines, signs and palette. */
  region!: Region;
  /** When the sealed-road line last showed, so leaning on the barrier does not flood the log. */
  private sealedAt = Number.NEGATIVE_INFINITY;
  private travelling = false;
  private barrier?: Phaser.GameObjects.Graphics;
  private barrierZone?: Phaser.GameObjects.Zone;
  /** The region the sealed road leads to (its rank and line). */
  private barrierTo: RegionId = 'ash';
  private mining = new Mining();
  /** The last quarter of the mining bar that made a tick sound. */
  private mineQuarter = 0;
  private ores = new OreField();
  private mineBar!: Phaser.GameObjects.Graphics;
  private depleted = new Map<string, Phaser.GameObjects.Image>();
  private gateSprites = new Map<string, Phaser.GameObjects.Container>();
  private gateMotes = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();
  private gateKey = '';
  private shrineSprites = new Map<string, { rune: Phaser.GameObjects.Image; motes?: Phaser.GameObjects.Particles.ParticleEmitter }>();
  private shrineKey = '';
  /** The training dummy (home only), or null. */
  dummy: TrainingDummy | null = null;
  /** Where the player stood last frame, and the part of a tile walked since the last whole one (the move quest). */
  private lastStep: { x: number; y: number } | null = null;
  private walked = 0;
  /** The First Gate's broken ring (home only), or null. */
  sealedGate: SealedGate | null = null;
  /** Today's rift in this region, or null. */
  rift: Rift | null = null;
  private riftKey = '';
  /** The day and region the log last named a rift, so it says so once. */
  private riftNoted = '';

  constructor() {
    super('world');
  }

  private signs:{ x:number;y:number;kind:'merchant'|'board';label:Phaser.GameObjects.Text }[]=[];
  private createTown():void {
    this.signs=[];
    const at=this.region.signs;
    for(const kind of ['board','merchant'] as const){
      const x=(at[kind].x+0.5)*TILE,y=(at[kind].y+0.5)*TILE;
      const g=this.add.graphics().setPosition(x,y).setDepth(3);
      const rect=(a:number,b:number,w:number,h:number,c:number)=>g.fillStyle(c).fillRect(a,b,w,h);
      rect(-14,3,28,4,0x325454);
      for(const dx of [-10,7])rect(dx,-16,3,21,0x643c37);
      if(kind==='board'){
        rect(-15,-20,30,19,0x442638);
        rect(-13,-18,26,15,0xac6947);
        rect(-16,-22,32,3,0x793748);
        rect(-14,-23,28,1,0xffc469);
        for(const i of [-11,-3,5]){
          rect(i,-16,7,11,0xffdf9b);
          rect(i+2,-16,2,2,0xc94b44);
          rect(i+1,-12,5,1,0xa6714b);
          rect(i+1,-10,3,1,0xa6714b);
        }
      }else{
        rect(-14,-21,28,19,0x41293a);
        this.add.image(x,y-9,'dungeon',88).setDepth(3.1);
        for(let i=0;i<7;i++){
          rect(i*5-17,-23,5,6,i%2?0xffdc8f:0x269789);
          rect(i*5-17,-17,4,2,i%2?0xe39450:0x166962);
        }
        rect(-16,-3,32,8,0x673843);
        rect(-17,-4,34,2,0xffbd62);
        rect(-13,0,26,3,0xc77f4c);
        this.add.image(x+10,y-5,'icon_copper').setScale(0.65).setDepth(3.2);
      }
      const label=this.add.text(x,y-25,tr(`v.${kind}`),{fontFamily:'monospace',fontSize:'8px',color:'#ffe394',backgroundColor:'#251c33',padding:{x:2,y:1}}).setOrigin(0.5,1).setDepth(4);
      this.signs.push({x,y,kind,label});
      const block=this.add.zone(x,y,25,9);
      this.physics.add.existing(block,true);
      this.physics.add.collider(this.player,block);
    }
  }

  private drawLabel?: Phaser.GameObjects.Text;

  private towerDoor = { x: 0, y: 0 };
  private towerLabel?: Phaser.GameObjects.Text;

  /** The Ascension Tower door, a gold portal beside the house. */
  private drawTowerDoor(): void {
    const sp = this.map.playerSpawn;
    const x = (sp.x + 3.5) * TILE, y = (sp.y + 0.5) * TILE;
    this.towerDoor = { x, y };
    this.add.image(x, y, 'gate').setTint(0xffd257).setDepth(2);
    // The name goes above the door, or beside it when a sign stands over it (the Merchant stall, one tile up).
    // Below the door it sat just over the skill hotbar at the default camera.
    const signs = Object.values(this.region.signs).map((s) => ({ x: (s.x + 0.5) * TILE, y: (s.y + 0.5) * TILE }));
    const above = tagSide(x, y, signs, 2 * TILE) === 'above';
    this.towerLabel = this.add.text(above ? x : x + 10, above ? y - 10 : y + 2, tr('tower.door'), {
      fontFamily:'monospace',fontSize:'8px',color:'#ffe394',backgroundColor:'#251c33',padding:{x:2,y:1},
    }).setOrigin(above ? 0.5 : 0, above ? 1 : 0.5).setDepth(4).setVisible(false);
  }

  /** A fresh climb from floor 1. */
  enterTower(): void {
    const s = session();
    const r = s.core.enterTower();
    if (!r.ok) return void s.run(r);
    this.enterGate(r.value, true);
  }

  /** This week's seeded climb from floor 1: the same floors and modifiers for every player. */
  enterWeekly(): void {
    const s = session();
    const r = s.core.enterWeekly();
    if (!r.ok) return void s.run(r);
    this.enterGate(r.value, true);
  }

  private drawLuckyStand(): void {
    const g = this.add.graphics().setPosition(DRAW_X,DRAW_Y).setDepth(3);
    const rect = (x: number,y: number,w: number,h: number,c: number) => g.fillStyle(c).fillRect(x,y,w,h);
    g.fillStyle(0x183846,0.45).fillEllipse(0,6,38,8);
    rect(-15,-23,30,31,0x342039);
    rect(-13,-20,26,20,0x272448);
    rect(-12,0,24,7,0x673d82);
    for (const x of [-14,11]) {
      rect(x,-20,3,27,0x945038);
      rect(x,-17,1,20,0xe6a556);
      rect(x-1,-6,5,2,0xffd378);
    }
    for (let i=0;i<4;i++) {
      const width = 10+i*3;
      rect(-width,-31+i*3,width*2,4,0x342039);
      rect(1-width,-30+i*3,width*2-2,2,i%2 ? 0x9255b6 : 0xba74cf);
    }
    rect(-19,-20,38,2,0xffd583);
    rect(-17,-2,34,2,0xffd583);
    rect(-16,6,32,2,0x512941);
    for (const x of [-17,14]) {
      rect(x,-18,3,4,0x622d41);
      rect(x-1,-15,5,6,0xee6849);
      rect(x,-14,3,4,0xffea93);
      rect(x+1,-9,1,3,0xffc05a);
    }
    const gem = this.add.graphics().setPosition(DRAW_X,DRAW_Y-10).setDepth(3.1);
    for (let i=-6;i<=6;i++) {
      const width=6-Math.abs(i);
      gem.fillStyle(0xffd066).fillRect(-width,i,width*2+1,1);
      if (width>1) gem.fillStyle(i<0 ? 0xfff8ce : 0xff9441).fillRect(1-width,i,width*2-1,1);
    }
    this.tweens.add({targets:gem,y:DRAW_Y-13,duration:850,yoyo:true,repeat:-1,ease:'Sine.inOut'});
    const label = this.add.text(DRAW_X,DRAW_Y-33,tr('shop.pray'),{
      fontFamily:'monospace',fontSize:'8px',color:'#ffe594',backgroundColor:'#30203e',padding:{x:2,y:1},
    }).setOrigin(0.5,1).setDepth(4);
    this.drawLabel = label;
    const block = this.add.zone(DRAW_X,DRAW_Y+2,30,11);
    this.physics.add.existing(block,true);
    this.physics.add.collider(this.player,block);
  }

  private decorateForge(): void {
    // Follow the shop footprint in the home map. All decoration sits below actors.
    const g = this.add.graphics().setDepth(0.6);
    const box = (x: number, y: number, w: number, h: number, color: number) => g.fillStyle(color).fillRect(x, y, w, h);
    const top = HOME_MAP.findIndex(row => row.includes('H'));
    const left = HOME_MAP[top]!.indexOf('H') * TILE;
    const right = HOME_MAP[top]!.lastIndexOf('H') * TILE;
    const front = HOME_MAP.findIndex(row => row.includes('H_H')) * TILE;
    const door = HOME_MAP[front / TILE]!.indexOf('H_H') * TILE + TILE;
    const back = top * TILE;
    // Forge hearth, ingots and a woven carpet leading to the street.
    box(door - 8, back + 17, 32, 14, 0x48293a);
    box(door - 6, back + 19, 28, 10, 0x955151);
    box(door - 2, back + 20, 20, 8, 0x301f32);
    for (let i = 0; i < 8; i++) {
      const h = 2 + (i * 5 + i * i) % 7;
      box(door + i * 2, back + 28 - h, 2, h, 0xe6512e);
      box(door + i * 2, back + 27, 2, 2, 0xffce62);
    }
    this.add.image(door + 8,back + 26,'light').setTint(0xff872d).setAlpha(0.42).setDepth(0.8).setBlendMode(Phaser.BlendModes.ADD);
    box(door - 6,front - 49,28,48,0x672e41);
    box(door - 5,front - 48,26,46,0xa84143);
    for (const x of [door - 3, door + 18]) box(x,front - 47,1,44,0xf5b960);
    for (const y of [front - 40,front - 25,front - 10]) {
      for (let j=-4;j<=4;j++) box(door+8+j,y+Math.abs(j)-2,1,2,0xffc365);
    }
    for (const x of [left+7, right+7]) {
      for (let y=back+16;y<front;y+=32) {
        box(x-3,y,8,11,0x482635);
        box(x-2,y+2,6,6,0xff963a);
        box(x,y+2,2,6,0xffefa3);
        box(x,y+10,2,3,0xc74036);
      }
    }
    for (const x of [door-9, door+17]) {
      box(x-1,front-2,10,19,0x492837);
      box(x+1,front,6,15,0x256775);
      box(x+2,front+3,4,5,0xffcf66);
      box(x+3,front+2,2,7,0xffcf66);
      box(x,front+14,8,1,0xffcf66);
    }
    for (let i=0;i<6;i++) box(door+2+(i%2)*7,front+15+i*2,6,2,0xc5ad80);
  }

  create(data?: { arrive?: Point; wake?: string }): void {
    const here = session().core.state.world.region;
    this.region = region(here);
    this.map = regionMap(here);
    this.travelling = false;
    this.barrier = undefined;
    this.barrierZone = undefined;
    this.drawLabel = undefined;
    this.towerLabel = undefined;
    this.dummy = null;
    this.sealedGate = null;
    this.lastStep = null;
    this.walked = 0;
    this.rift = null;
    this.riftKey = '';
    const wake = data?.wake ? shrineById(data.wake) : undefined;
    const start = wake ? respawnTile(wake) : data?.arrive ?? this.map.playerSpawn;
    this.mining = new Mining();
    this.ores = new OreField();
    this.depleted = new Map();
    this.gateSprites = new Map();
    this.gateMotes = new Map();
    this.gateKey = '';
    this.setupArena(this.map, start);
    this.paintRegion();
    outdoors(this,()=>session().core.state.world.day+dayFraction(session().nextDayInMs),here);
    if (here === 'home') {
      this.decorateForge();
      dressMine(this);
      this.drawLuckyStand();
      this.drawTowerDoor();
      this.placeDummy();
      this.sealedGate = new SealedGate(this, this.fx);
    }
    this.drawRoad();
    this.createTown();
    let phase = 0;
    this.time.addEvent({ delay: 450, loop: true, callback: () => animateWater(this, (phase = (phase + 1) % 3)) });
    this.map.monsterSpawns.forEach((sp, i) => this.spawnMonster(sp, this.region.monsters[i % this.region.monsters.length]!));
    // Active shades walk the fields too (in town they only follow).
    this.raiseSquad();
    this.mineBar = this.add.graphics().setDepth(7);
    this.shrineSprites = new Map();
    this.shrineKey = '';
    for (const sh of this.region.shrines) {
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
    s.setGateSpawns(allGateSpawnIds());
    if (wake) {
      s.note(tr('note.wake', { name: shrineName(wake.id, wake.name) }));
      this.cameras.main.fadeIn(400, 4, 3, 8);
      sfx('wake');
    } else if (data?.arrive) {
      // Into the Highlands from home (west edge) or back up from the coast (east edge).
      const fromCoast = here === 'ash' && data.arrive.x > this.map.width / 2;
      s.note(tr(here === 'coast' ? 'note.arriveCoast' : fromCoast ? 'note.arriveAshBack' : here === 'ash' ? 'note.arriveAsh' : 'note.arriveHome'));
      this.cameras.main.fadeIn(250, 0, 0, 0);
    } else if(this.sys.game.device.input.touch)s.note(tr('note.welcomeTouch'));
    const active = s.core.state.world.activeGate;
    if (active) {
      s.note(tr('note.backInGate'));
      this.time.delayedCall(1, () => this.enterGate(active.gateId, true));
    }
  }

  /** In town (the house, Emberfall) shades follow and idle; they never attack. */
  protected shadesCalm(x: number, y: number): boolean {
    return inTown(this.region.id, x / TILE - 0.5, y / TILE - 0.5);
  }

  private placeDummy(): void {
    const x = (DUMMY_TILE.x + 0.5) * TILE, y = (DUMMY_TILE.y + 0.5) * TILE;
    this.dummy = new TrainingDummy(this, x, y, tr('v.dummy'));
    this.physics.add.collider(this.player, this.dummy);
  }

  protected weaponTargets(): Monster[] {
    const live = super.weaponTargets();
    return this.dummy?.active ? [...live, this.dummy] : live;
  }

  /** The move quest: whole tiles walked (a jump such as a respawn or a test teleport does not count). */
  private trackWalk(): void {
    const { x, y } = this.player;
    const last = this.lastStep;
    this.lastStep = { x, y };
    if (!last || activeQuest(session().core.state) !== 'move') return;
    const d = Math.hypot(x - last.x, y - last.y);
    if (d <= 0 || d > TILE) return;
    this.walked += d;
    if (this.walked < TILE) return;
    const tiles = Math.floor(this.walked / TILE);
    this.walked -= tiles * TILE;
    session().quest({ type: 'walked', tiles });
  }

  /**
   * During the guard and parry quests the dummy winds up (a red tell) and swings at a near player every few seconds.
   * The swing deals no damage; guarding or parrying it uses the same guard rules as a monster's strike.
   */
  private updateDummy(now: number): void {
    const d = this.dummy;
    if (!d?.active) return;
    if (d.label.text !== tr('v.dummy')) d.label.setText(tr('v.dummy'));
    const q = activeQuest(session().core.state);
    const near = inReach(this.player.x, this.player.y, d.x, d.y, DUMMY_RANGE);
    // The name shows only close by: from the house it sat under the minimap and clock at the screen's right edge.
    d.label.setVisible(near);
    if ((q !== 'guard' && q !== 'parry') || !near || this.uiOpen || this.dead) {
      d.windupAt = null;
      d.nextSwingAt = Math.max(d.nextSwingAt, now + 600);
    } else if (d.windupAt === null && now >= d.nextSwingAt) {
      d.windupAt = now;
      d.setFlipX(this.player.x < d.x);
    } else if (d.windupAt !== null && now - d.windupAt >= DUMMY_WINDUP_MS) {
      d.windupAt = null;
      d.nextSwingAt = now + DUMMY_SWING_MS - DUMMY_WINDUP_MS;
      d.swing(this.player.x);
      this.dummySwing(now);
    }
    d.showTell(now);
    d.showTint(now);
  }

  private dummySwing(now: number): void {
    const g = blockOutcome(0, this.player.guardSince, now);
    if (g.blocked && this.player.exposed(now)) {
      sfx(g.parry ? 'parry' : 'block');
      this.fx.hit(this.player.x + this.player.facing.x * 6, this.player.y + this.player.facing.y * 4, g.parry);
      if (g.parry) this.fx.hitStop(60);
      // Not a Block event: the dummy must not grow the guard tag or the parry count.
      session().quest({ type: 'block', parry: g.parry });
    } else {
      sfx('swing');
      this.fx.number(this.player.x, this.player.y - 10, 0, 'taken');
    }
  }

  private spawnMonster(sp: NamedPoint, monsterId: string): void {
    const def = session().core.data.monsters.find((m) => m.id === monsterId);
    if (!def) return;
    // A copy with the name in the player's language (the death screen and HUD show it).
    this.monsters.add(new Monster(this, { ...def, name: monsterName(def.id, def.name) }, sp, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE));
  }

  protected onMonsterDied(m: Monster): void {
    const { spawn, def } = m;
    m.destroy();
    if (this.rift?.owns(spawn.id)) {
      this.rift.fell(spawn.id);
      return;
    }
    this.time.delayedCall(MONSTER_RESPAWN_MS, () => this.spawnMonster(spawn, def.id));
  }

  protected onKnockedOut(): void {
    this.rift?.reset();
    this.stopActivities();
    this.showDeath(this.lastHitBy, false);
  }

  private stopActivities(): void {
    this.mining.release();
    this.mineQuarter = 0;
  }

  /** Back from a gate: rest to full HP. After falling in it, the death screen opens here. */
  private onReturn(_sys: unknown, data?: { outcome?: GateOutcome; cause?: string | null; essence?: number }): void {
    this.player.setVelocity(0, 0);
    // The gate had its own shades: these rise again beside the player, not at the gate mouth.
    this.squad?.clear();
    if (data?.outcome === 'GateFailed') this.showDeath(data.cause ?? null, true);
    else this.player.hp = session().core.derivedStats().maxHp;
    if (data?.outcome !== 'FinaleLost' && data?.outcome !== 'FinaleWon') return;
    this.pauseForChoice(false); // the key that ended the scene before does nothing here
    this.cameras.main.fadeIn(400, 4, 3, 8);
    const s = session();
    if (data.outcome === 'FinaleLost') return s.note(tr('finale.letGo'));
    if (data.essence) s.note(tr('finale.paid', { n: data.essence }));
    s.note(tr('finale.returned'));
  }

  /** E at the ring: name what is missing, or step through to the First Climber. */
  private useSealedGate(): void {
    const s = session();
    if (!finaleOpen(s.core.state)) return s.note(missingLine(s.core.state));
    this.stopActivities();
    this.rift?.reset();
    this.player.setVelocity(0, 0);
    sfx('portal');
    s.save();
    this.scene.launch('finale');
    this.scene.sleep();
  }

  private enterGate(gateId: string, resume: boolean): void {
    const s = session();
    if (!resume) {
      s.send({ type: 'GateEntered', gateId });
      if (s.core.state.world.activeGate?.gateId !== gateId) return;
    }
    this.stopActivities();
    this.rift?.reset();
    this.player.setVelocity(0, 0);
    sfx('portal');
    s.save();
    this.scene.launch('dungeon', { gateId });
    this.scene.sleep();
  }

  private healingMs = 0;

  private healAtSpawn(delta: number): void {
    const core = session().core;
    const {x, y, hp} = this.player;
    const near = (p: {x:number; y:number}) =>
      Math.hypot(x - (p.x + 0.5)*TILE, y - (p.y + 0.5)*TILE) <= 3*TILE;
    const active = (this.region.id === 'home' && near(this.map.playerSpawn)) ||
      this.region.shrines.some(sh => core.state.world.shrines.includes(sh.id) && near(sh));
    const max = core.derivedStats().maxHp;
    if (!active || hp <= 0 || hp >= max) {
      this.healingMs = 0;
      return;
    }
    this.healingMs += delta;
    if (this.healingMs < 1000) return;
    this.healingMs %= 1000;
    const amount = Math.min(max - hp, Math.ceil(max / 10));
    this.player.hp += amount;
    this.fx.heal(x,y,amount);
  }

  protected interact(input: InputSnapshot, delta: number, now: number): void {
    const s = session();
    this.healAtSpawn(delta);
    this.trackWalk();
    this.updateDummy(now);
    // Like the dummy's, the tower's name shows only within 3 tiles of its door.
    this.towerLabel?.setVisible(inReach(this.player.x, this.player.y, this.towerDoor.x, this.towerDoor.y, 3 * TILE));
    this.sealedGate?.update(s.core.state, this.player);
    this.mineBar.clear();
    if (this.mining.progress === 0) this.mineQuarter = 0;
    this.refreshOres(now);
    this.refreshGates();
    this.refreshShrines();
    this.refreshRift();
    this.rift?.update(now);
    if (this.walkRoad(now)) return;

    if (this.uiOpen) return;
    for(const sign of this.signs){
      const title=tr(`v.${sign.kind}`);
      if(sign.label.text!==title)sign.label.setText(title);
    }
    if (this.drawLabel && this.drawLabel.text !== tr('shop.pray')) this.drawLabel.setText(tr('shop.pray'));
    if (this.towerLabel && this.towerLabel.text !== tr('tower.door')) this.towerLabel.setText(tr('tower.door'));
    // The nearest thing in reach takes E, so the Merchant sign above the tower door no longer hides it.
    const use = this.nearestUse();
    if (use) {
      this.prompt = use.prompt;
      if (input.interact) use.run();
      return;
    }

    const t = this.facingTile();
    const kind = tileAt(this.map, t.x, t.y);
    if (kind === 'water') {
      if (!this.region.fishing) return; // lava
      this.prompt = tr('prompt.fish');
      if (input.interact) {
        this.stopActivities();
        this.player.setVelocity(0,0);
        this.uiOpen=true;
        this.scene.pause('ui');
        this.scene.setVisible(false,'ui');
        this.scene.launch('fishing');
        this.pauseForChoice(true);
      }
    } else if (kind === 'ore') {
      const node = this.map.oreNodes.find((o) => o.x === t.x && o.y === t.y);
      if (!node) return;
      if (!this.ores.available(node.id, now)) {
        this.prompt = tr('prompt.spent');
        this.mining.release();
        return;
      }
      this.prompt = tr('prompt.mine');
      if (input.interactHeld) {
        if (this.mining.hold(node.id, delta)) {
          s.send({ type: 'OreMined' });
          this.ores.deplete(node.id, now);
          this.fx.chips((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);
          sfx('oreBreak');
        }
        const p = this.mining.progress;
        const quarter = Math.floor(p * 4);
        if (quarter > this.mineQuarter) sfx('mineTick');
        this.mineQuarter = quarter;
        this.mineBar.fillStyle(0x000000, 0.6).fillRect(t.x * TILE, t.y * TILE - 5, TILE, 3);
        this.mineBar.fillStyle(0xd08a3c).fillRect(t.x * TILE, t.y * TILE - 5, TILE * p, 3);
      } else {
        this.mining.release();
        this.mineQuarter = 0;
      }
    } else if (kind === 'anvil') {
      this.prompt = tr('prompt.anvil');
      if (input.interact) this.game.events.emit('openAnvil');
    } else {
      this.mining.release();
    }
  }

  protected shrines(): readonly Shrine[] {
    return this.region.shrines;
  }

  /** Away from home the house shrine is always offered too: the way home. */
  protected deathChoices(): Shrine[] {
    return deathChoices(this.region.id, session().core.state.world.shrines, this.playerTile());
  }

  /** Waking at a shrine in another region walks the player there first. */
  respawn(shrineId: string): void {
    const target = regionOfShrine(shrineId);
    if (!this.dead || !target || target === this.region.id) return super.respawn(shrineId);
    const s = session();
    if (!s.run(s.core.travel(target)).ok) return super.respawn(shrineId);
    s.save();
    this.scene.restart({ wake: shrineId });
  }

  /**
   * A region's palette: the shared tile art, tinted per tile kind. A tint cannot turn the blue water art
   * orange or teal, so the water gets a wash drawn over it instead: molten and glowing in the Highlands,
   * a light teal with foam glints on the coast.
   */
  private paintRegion(): void {
    const tint: Partial<Record<TileKind, number>> = { ...this.region.tint, water: undefined };
    const wash = this.region.waterWash;
    this.artLayer.forEachTile((t) => {
      const c = tint[this.map.tiles[t.y]![t.x]!];
      if (c !== undefined) t.tint = c;
    });
    // Tints only darken, so green grass stays green under them: a grade drains the colour from the art.
    const grade = this.region.grade;
    if (grade && this.renderer.type === Phaser.WEBGL) {
      const fx = this.artLayer.postFX?.addColorMatrix();
      fx?.saturate(((grade.saturation - 1) * 3) / 2);
      fx?.brightness(grade.brightness, true);
    }
    if (!wash) return;
    const base = this.add.graphics().setDepth(0.2);
    const glow = this.add.graphics().setDepth(0.25).setBlendMode(Phaser.BlendModes.ADD);
    for (let y = 0; y < this.map.height; y++) for (let x = 0; x < this.map.width; x++) {
      if (this.map.tiles[y]![x] !== 'water') continue;
      base.fillStyle(wash.base, wash.alpha).fillRect(x * TILE, y * TILE, TILE, TILE);
      // Lava glows everywhere; the sea shows a foam glint on about one tile in three.
      if (!wash.lava && (x * 5 + y * 3) % 3 !== 0) continue;
      glow.fillStyle(wash.glint, wash.lava ? 0.55 : 0.3).fillRect(x * TILE + 2, y * TILE + ((x * 7 + y * 5) % 12), 6 + ((x + y) % 3) * 3, wash.lava ? 2 : 1);
      glow.fillStyle(wash.spark, wash.lava ? 0.35 : 0.25).fillRect(x * TILE + ((y * 3) % 10), y * TILE + 8, 3, 1);
    }
    this.tweens.add({ targets: glow, alpha: 0.45, duration: wash.lava ? 1400 : 2200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  /** The line shown when a road is sealed: the road east below C, the road to the coast below A. */
  private sealedLine(): string {
    return tr(this.barrierTo === 'coast' ? 'road.sealedCoast' : 'road.sealed');
  }

  /** A signpost at each road out, naming where it goes, and a faint barrier across a road while it is sealed. */
  private drawRoad(): void {
    for (const exit of this.region.exits) {
      const mid = exit.tiles[Math.floor(exit.tiles.length / 2)]!;
      const toEast = mid.x > this.map.width / 2;
      // Below the road, not above it: up there the label sat under the minimap and clock at the map's edge.
      const sx = (mid.x + (toEast ? -1.5 : 2.5)) * TILE, sy = (mid.y + 2.5) * TILE;
      const g = this.add.graphics().setPosition(sx, sy).setDepth(3);
      g.fillStyle(0x3a2420).fillRect(-1, -6, 3, 16);
      g.fillStyle(0x9a6a44).fillRect(-9, -10, 18, 7);
      g.fillStyle(0xe0b070).fillRect(toEast ? 5 : -9, -9, 4, 5);
      this.add.text(sx, sy - 11, tr(`region.${exit.to}` as MsgKey), {
        fontFamily: 'monospace', fontSize: '8px', color: '#ffe394', backgroundColor: '#251c33', padding: { x: 2, y: 1 },
      }).setOrigin(0.5, 1).setDepth(4);
      if (!roadOpen(session().core.state.player.rank, exit.to)) {
        this.barrierTo = exit.to;
        const top = Math.min(...exit.tiles.map((t) => t.y)), rows = exit.tiles.length;
        const b = this.add.graphics().setDepth(2.5).setBlendMode(Phaser.BlendModes.ADD);
        b.fillStyle(0xff9a50, 0.16).fillRect(mid.x * TILE, top * TILE, TILE, rows * TILE);
        b.fillStyle(0xffd090, 0.5).fillRect(mid.x * TILE + 3, top * TILE, 2, rows * TILE);
        this.tweens.add({ targets: b, alpha: 0.35, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.barrier = b;
        // The barrier is solid: the player stops at the edge of the gap.
        const zone = this.add.zone((mid.x + 0.5) * TILE, (top + rows / 2) * TILE, TILE, rows * TILE);
        this.physics.add.existing(zone, true);
        this.physics.add.collider(this.player, zone);
        this.barrierZone = zone;
      }
    }
  }

  /**
   * Standing in a road's gap: below rank C the road east turns the player back with one log line;
   * otherwise the screen fades and the scene restarts in the next region. True while that happens.
   */
  private walkRoad(now: number): boolean {
    if (this.travelling) return true;
    const s = session();
    if (this.barrier && roadOpen(s.core.state.player.rank, this.barrierTo)) {
      this.tweens.killTweensOf(this.barrier);
      this.barrier.destroy();
      this.barrier = undefined;
      this.barrierZone?.destroy();
      this.barrierZone = undefined;
    }
    if (this.dead || this.uiOpen) return false;
    const t = this.playerTile();
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (this.barrierZone && (body.touching.right || body.touching.left) && Math.abs(this.barrierZone.x - this.player.x) < TILE * 1.5) {
      if (now - this.sealedAt > 2500) {
        this.sealedAt = now;
        s.note(this.sealedLine());
      }
    }
    const exit = exitAt(this.region.id, t.x, t.y);
    if (!exit) return false;
    if (!roadOpen(s.core.state.player.rank, exit.to)) {
      const back = exit.tiles[0]!.x > this.map.width / 2 ? -1 : 1;
      this.player.setPosition((t.x + back + 0.5) * TILE, this.player.y);
      this.player.setVelocity(0, 0);
      if (now - this.sealedAt > 2500) {
        this.sealedAt = now;
        s.note(tr(exit.to === 'coast' ? 'road.sealedCoast' : 'road.sealed'));
      }
      return true;
    }
    this.travelling = true;
    this.stopActivities();
    this.player.setVelocity(0, 0);
    s.save();
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const r = s.run(s.core.travel(exit.to));
      if (!r.ok) {
        this.travelling = false;
        this.cameras.main.fadeIn(150, 0, 0, 0);
        return;
      }
      s.save();
      this.scene.restart({ arrive: exit.arrive });
    });
    return true;
  }

  /** The sign, draw stand, shrine, tower door or gate nearest the player and in its reach, with its prompt and action. */
  private nearestUse(): { prompt: string; run: () => void } | undefined {
    const s = session();
    type Use = { prompt: string; run: () => void };
    const spots: Spot<Use>[] = [];
    for (const sign of this.signs) {
      const title = tr(`v.${sign.kind}`);
      // Used from below or beside, never from behind the stall.
      spots.push({ x: sign.x, y: sign.y, range: 24, usable: this.player.y > sign.y - 8,
        item: { prompt: '{key}: ' + title, run: () => this.game.events.emit('openTown', sign.kind) } });
    }
    if (this.drawLabel) spots.push({ x: DRAW_X, y: DRAW_Y, range: 26, usable: this.player.x < 4 * TILE,
      item: { prompt: tr('prompt.draw'), run: () => this.game.events.emit('openDraw') } });
    for (const sh of this.region.shrines) spots.push({ x: (sh.x + 0.5) * TILE, y: (sh.y + 0.5) * TILE, range: 20,
      usable: !s.core.state.world.shrines.includes(sh.id),
      item: { prompt: tr('prompt.attune', { name: shrineName(sh.id, sh.name) }), run: () => this.attune(sh) } });
    // The door asks which climb: Endless or this week's Weekly Climb (see UIScene and climbPanel.ts).
    if (this.towerLabel) spots.push({ x: this.towerDoor.x, y: this.towerDoor.y, range: 20,
      item: { prompt: tr('prompt.tower', { n: s.core.state.towerBest ?? 0 }), run: () => this.game.events.emit('openTower') } });
    for (const g of s.core.state.world.gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (sp) spots.push({ x: (sp.x + 0.5) * TILE, y: (sp.y + 0.5) * TILE, range: 18,
        item: { prompt: tr(g.trial ? 'prompt.trialGate' : 'prompt.gate', { rank: g.rank }), run: () => this.enterGate(g.id, false) } });
    }
    const ring = this.sealedGate;
    if (ring) spots.push({ x: ring.x, y: ring.y, range: 26,
      item: { prompt: tr(!finaleOpen(s.core.state) ? 'prompt.finaleSealed' : finaleWon(s.core.state) ? 'prompt.finaleAgain' : 'prompt.finale'), run: () => this.useSealedGate() } });
    const rift = this.rift;
    if (rift) spots.push({ x: rift.x, y: rift.y, range: 20, usable: rift.wave === 0, item: { prompt: tr('prompt.rift'), run: () => rift.begin() } });
    return nearestSpot(this.player.x, this.player.y, spots);
  }

  private attune(sh: Shrine): void {
    const s = session();
    if (!s.run(s.core.attuneShrine(sh.id)).ok) return;
    sfx('attune');
    s.note(tr('note.attuned', { name: shrineName(sh.id, sh.name) }));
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
    for (const sh of this.region.shrines) {
      const v = this.shrineSprites.get(sh.id);
      if (!v) continue;
      const on = attuned.includes(sh.id);
      this.tweens.killTweensOf(v.rune);
      v.rune.setTint(on ? 0x7fe8ff : 0x505868).setAlpha(1);
      if (on) this.tweens.add({ targets: v.rune, alpha: 0.55, duration: 900, yoyo: true, repeat: -1 });
      if (on && !v.motes) v.motes = this.fx.motes((sh.x + 0.5) * TILE, sh.y * TILE + 6, 0x7fe8ff);
    }
  }

  protected mapTitle(): string {
    const key = this.region.id === 'ash' ? 'map.titleAsh' : this.region.id === 'coast' ? 'map.titleCoast' : 'map.titleHome';
    return tr(key, { day: session().core.state.world.day });
  }

  mapView(): MapView {
    return { ...super.mapView(), colors: this.region.mapColors };
  }

  protected mapMarkers(): MapMarker[] {
    const s = session();
    const out: MapMarker[] = [{ x: this.map.anvil.x, y: this.map.anvil.y, kind: 'anvil' }];
    if (this.region.id === 'home') out.push({ ...DRAW_TILE, kind: 'draw' }, { ...FINALE_TILE, kind: 'finale' });
    if (this.rift) out.push({ ...this.rift.at, kind: 'rift' });
    for (const e of this.region.exits) out.push({ ...e.tiles[Math.floor(e.tiles.length / 2)]!, kind: 'road', to: e.to });
    for (const o of this.map.oreNodes) out.push({ x: o.x, y: o.y, kind: this.ores.available(o.id, s.time) ? 'ore' : 'spent' });
    for (const g of s.core.state.world.gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (sp) out.push({ x: sp.x, y: sp.y, kind: g.trial ? 'trial' : 'gate' });
    }
    const attuned = s.core.state.world.shrines;
    for (const sh of this.region.shrines) out.push({ x: sh.x, y: sh.y, kind: attuned.includes(sh.id) ? 'shrine' : 'shrine_off' });
    return out;
  }

  protected darkness(): number {
    return nightDarkness(dayFraction(session().nextDayInMs));
  }

  protected darkColor(): number {
    return this.region.id === 'ash' ? 0x1c0c0a : this.region.id === 'coast' ? 0x061624 : 0x0a1030;
  }

  /** Open gates glow at night too. */
  protected lightSources(): Light[] {
    const gates = session().core.state.world.gates.flatMap((g) => {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      return sp ? [{ x: (sp.x + 0.5) * TILE, y: (sp.y + 0.5) * TILE, radius: 40 }] : [];
    });
    const attuned = session().core.state.world.shrines;
    const shrines = this.region.shrines.filter((sh) => attuned.includes(sh.id))
      .map((sh) => ({ x: (sh.x + 0.5) * TILE, y: sh.y * TILE + 8, radius: 36 }));
    const stand = this.region.id === 'home' ? [{ x: DRAW_X, y: DRAW_Y-10, radius: 43 }] : [];
    return [...super.lightSources(), ...gates, ...shrines, ...stand, ...(this.sealedGate?.light(session().core.state) ?? [])];
  }

  /** Draw a portal for each open gate; redraw when the list of gates changes. */
  /** Open today's rift, or take it away once it is closed (never in the middle of its waves). */
  private refreshRift(): void {
    if (this.rift && this.rift.wave > 0) return;
    const s = session();
    const here = this.region.id;
    const open = s.core.riftOpen(here);
    const key = open ? `${here}:${s.core.state.world.day}` : '';
    if (key === this.riftKey) return;
    this.riftKey = key;
    this.rift?.destroy();
    this.rift = null;
    if (!open) return;
    const avoid = [...this.map.gateSpawns, ...this.region.shrines, ...this.region.exits.flatMap((e) => e.tiles), this.map.playerSpawn, this.map.anvil, ...(here === 'home' ? [FINALE_TILE] : [])];
    const at = riftSpot(this.map, s.core.state.world.day, here, townCentre(here), avoid);
    if (!at) return;
    this.rift = new Rift(this, at, {
      fx: this.fx, player: this.player, kinds: this.region.monsters, note: (text) => s.note(text),
      spawn: (id, foe, x, y) => this.spawnRiftFoe(id, foe, x, y),
      clear: (ids) => { for (const m of this.liveMonsters()) if (ids.has(m.spawn.id)) m.destroy(); },
      closed: () => {
        const r = s.run(s.core.closeRift());
        if (!r.ok) return;
        s.note(tr('note.riftClosed', { n: r.value.essence }));
        sfx('lootRare');
        s.save();
      },
    });
    if (this.riftNoted !== key) s.note(tr('note.riftOpen'));
    this.riftNoted = key;
  }

  private spawnRiftFoe(id: string, foe: RiftFoe, x: number, y: number): void {
    const base = session().core.data.monsters.find((m) => m.id === foe.monsterId)!;
    const def = { ...base, name: monsterName(base.id, base.name), hp: Math.round(base.hp * (foe.elite ? ELITE.hp : 1)), damage: Math.round(base.damage * (foe.elite ? ELITE.damage : 1)) };
    const m = new Monster(this, def, { id, x: Math.floor(x / TILE), y: Math.floor(y / TILE) }, x, y, foe.elite ? ELITE.size : 1);
    if (foe.elite) m.makeElite(tr('shade.elite'));
    this.monsters.add(m);
  }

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
      // Trials are gold; other gates wear their rank's colour.
      const label = this.add.text(0, -14, g.rank, { fontFamily: 'monospace', fontSize: '8px', color: g.trial ? '#ffe08a' : rankInk(g.rank), resolution: 2 }).setOrigin(0.5);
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
