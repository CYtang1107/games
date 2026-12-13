import { isSlider } from '../core/gates/slider';
import { solved } from '../core/gates/runeLock';
import { encounter, SOUL_NAMES, type Encounter } from '../core/awakening';
import { loc } from './awakeningPanel';
import { BOSS_NAMES, pattern, insideZone, type Zone } from '../game/patterns';
import type { DerivedStats } from '../core/GameCore';
import { FLOOR_COUNT, RECOVERY, type GatePath } from '../core/types';
import { Rng } from '../core/rng';
import { lastStand } from '../game/patterns';
import { dressRooms, GEMS } from './stone';
import Phaser from 'phaser';
import { sfx } from '../audio/player';
import { Monster } from '../entities/Monster';
import { DUNGEON_DARKNESS } from '../game/daylight';
import { Mining } from '../game/mining';
import { session, type MapMarker } from '../game/runtime';
import type { GateRun } from '../game/session';
import { TILE } from '../game/tuning';
import { t as tr } from '../i18n';
import { buildDungeonMap, type DungeonMap } from '../world/dungeonMap';
import { tileAt, type Point } from '../world/map';
import { revealed, roomAt } from '../world/mapView';
import { BossEntrance, arenaBounds } from './bossEntrance';
import { ArenaScene, type HitOptions } from './ArenaScene';
import type { InputSnapshot } from './controls';
import type { Light } from './lighting';

type Exit = 'GateLeft' | 'GateCleared' | 'GateFailed';

/**
 * Inside a gate. The rooms come from the gate's seed; monsters do not respawn.
 * The blue portal at the entrance goes home with the loot; the bright portal that
 * opens when the boss falls clears the gate. Falling loses the gate's loot.
 */
export class DungeonScene extends ArenaScene {
  private arena!: ReturnType<typeof arenaBounds>;
  private barrier: Phaser.GameObjects.Graphics | null = null;
  private intro: BossEntrance | null = null;
  get introducingBoss(): boolean { return !!this.intro; }

  private insideArena(p:Point):boolean {
    const a=this.arena;
    return p.x>=a.west+5 && p.x<=a.east-5 && p.y>=a.north+4 && p.y<=a.south-5;
  }

  private seal():void {
    if (!this.boss || !this.run || this.barrier) return;
    const c=GEMS[this.floor-1]!;
    const g=this.barrier=this.add.graphics().setDepth(6);
    for(const {x,y} of this.arena.doors) {
      this.setTile(x,y,'rock');
      const u=x*TILE,v=y*TILE;
      g.fillStyle(0x211733).fillRect(u,v,16,16);
      g.lineStyle(1,c,.55).strokeRect(u+1,v+1,14,14);
      g.lineStyle(2,c).lineBetween(u,v+8,u+16,v+8).lineBetween(u+8,v,u+8,v+16);
      g.fillStyle(0xfff1c8).fillRect(u+6,v+6,4,4);
    }
    this.tweens.add({targets:g, alpha:.68, duration:650, yoyo:true, repeat:-1});
    this.run.sealed=true;
    this.run.hp=this.player.hp;
    this.revealRoom();
    session().save();
    this.player.setVelocity(0,0);
    for (const m of super.liveMonsters()) m.setVelocity(0,0);
    this.physics.world.pause();
    this.time.paused=true;
    this.intro=new BossEntrance(this,this.boss,this.floor);
  }

  private unseal():void {
    if(!this.barrier)return;
    if(this.run)delete this.run.sealed;
    this.tweens.killTweensOf(this.barrier);
    this.barrier.destroy();
    this.barrier=null;
    for(const {x,y} of this.arena.doors) {
      this.setTile(x,y,'cave');
      this.fx.burst(x*TILE+8,y*TILE+8,GEMS[this.floor-1]!);
    }
  }

  protected liveMonsters():Monster[] {
    if(this.intro)return [];
    if(this.barrier && this.boss)return [this.boss];
    return super.liveMonsters().filter(m=>m!==this.boss);
  }

  protected hitMonster(m:Monster, amount:number, o:HitOptions, stats:DerivedStats):void {
    if(this.intro || (m===this.boss && !this.barrier))return;
    super.hitMonster(m,amount,o,stats);
  }

  update(time:number,delta:number):void {
    if(!this.ready || this.dead || !this.boss) return super.update(time,delta);
    if(!this.barrier && !this.uiOpen && this.insideArena(this.player)) this.seal();
    if(this.intro) {
      this.controls.read();
      if(this.intro.advance(delta)) {
        this.intro=null;
        this.boss.setVisible(true);
        this.time.paused=false;
        this.physics.world.resume();
        this.player.grantInvuln(session().time,650);
      }
      this.updateLighting();
      return;
    }
    super.update(time,delta);
    // Keep dash, knockback and teleport displacement inside the sealed tiles.
    if(this.barrier && this.boss) {
      const a=this.arena;
      for(const actor of [this.player,this.boss]) {
        const pad=actor===this.boss?13:6;
        actor.setPosition(Phaser.Math.Clamp(actor.x,a.west+pad,a.east-pad),
          Phaser.Math.Clamp(actor.y,a.north+pad,a.south-pad-4));
      }
    }
  }

  private specialClock=1200;
  private phaseTwo=false;
  private finalPhase=false;
  private turn=0;
  private zones:Zone[]=[];
  private ice=0;
  private shades:Phaser.GameObjects.Image[]=[];
  private warning!:Phaser.GameObjects.Graphics;

  protected movementFactor():number { return this.ice>0 ? 0.65 : 1; }

  protected specialAttack(m:Monster,dt:number,now:number,stats:DerivedStats):boolean {
    if(m!==this.boss)return false;
    const p=this.player;
    const close=Phaser.Math.Distance.Between(m.x,m.y,p.x,p.y)<97;
    // Never shorten a warning already on screen.
    if(!this.zones.length && !this.finalPhase && m.hp<=m.def.hp/4){
      this.finalPhase=this.phaseTwo=true;
      this.turn=0;
      m.def.name=BOSS_NAMES[this.floor-1]+'  III';
      session().note(loc('Phase III','第三阶段','第3形態')+' • '+BOSS_NAMES[this.floor-1]);
      this.fx.burst(m.x,m.y,0xff8652);
      this.fx.hitStop(110);
      this.specialClock=450;
    }
    if(!this.zones.length && !this.phaseTwo && m.hp<=m.def.hp/2){
      this.phaseTwo=true;
      this.fx.burst(m.x,m.y,GEMS[this.floor-1]!);
      m.def.name+='  II';
      this.specialClock=Math.min(this.specialClock,500);
      session().note(tr('v.phase')+' • '+BOSS_NAMES[this.floor-1]);
    }
    if(!this.zones.length && (!close || m.brain.state==='telegraph' || m.staggerUntil>now))return false;
    this.specialClock-=dt;
    if(!this.zones.length && this.specialClock>0)return false;
    const delay=this.phaseTwo?880:1100;
    if(!this.zones.length){
      this.zones=this.finalPhase && this.turn%2===0
        ? lastStand(p,this.turn)
        : pattern(this.floor,m,p,this.phaseTwo,this.finalPhase?Math.floor(this.turn/2):this.turn);
      this.turn++;
      this.specialClock=delay;
      if(this.floor===4)for(const z of this.zones.slice(1)){
        this.shades.push(this.add.image(z.x,z.y,'warden4').setScale(1.5).setAlpha(0.47).setDepth(3.8));
      }
    }
    const progress=1-Math.max(0,this.specialClock)/delay;
    m.setVelocity(0,0);
    m.setAngle(Math.sin(progress*Math.PI)*-14);
    m.setTint(progress>0.8?0xff9474:0xffdb9b);
    const g=this.warning.clear();
    for(const z of this.zones){
      if(z.inner){
        const mid=(z.inner+z.radius)/2;
        g.lineStyle(z.radius-z.inner,0xff452c,0.32).strokeCircle(z.x,z.y,mid);
        g.lineStyle(1,0xffbe6e).strokeCircle(z.x,z.y,z.inner);
      }else{
        g.fillStyle(0xff372c,this.floor===5?0.10:0.25).fillCircle(z.x,z.y,z.radius);
      }
      g.lineStyle(1,0xff8460,this.floor===5?0.52:1).strokeCircle(z.x,z.y,z.radius);
      g.lineStyle(1,0xffdf93).strokeCircle(z.x,z.y,z.radius-(z.radius-(z.inner??0))*progress);
    }
    g.fillStyle(0x240e24).fillRect(m.x-16,m.y-24,32,4);
    g.fillStyle(0xffb05e).fillRect(m.x-15,m.y-23,30*progress,2);
    if(this.specialClock>0)return true;

    const color=GEMS[this.floor-1]!;
    const flash=this.add.graphics().setDepth(3.5);
    for(const [i,z] of this.zones.entries()){
      if(this.floor===1 || this.floor===2){
        flash.fillStyle(color,0.96).fillTriangle(z.x-9,z.y+5,z.x+8,z.y+5,z.x+2,z.y-24);
        flash.fillStyle(0xe7ffff).fillTriangle(z.x-6,z.y+3,z.x,z.y+1,z.x+2,z.y-24);
      }else if(this.floor===5){
        flash.fillStyle(i%2?0xff8132:0xffce45,0.65).fillCircle(z.x,z.y,z.radius);
        flash.fillStyle(0xffefb2).fillCircle(z.x,z.y,4);
      }else{
        flash.lineStyle(5,color).strokeCircle(z.x,z.y,z.radius);
        if(z.inner)flash.lineStyle(3,0xffcc71).strokeCircle(z.x,z.y,z.inner);
      }
      if(i%5===0)this.fx.burst(z.x,z.y,color);
    }
    this.tweens.add({targets:flash,alpha:0,duration:340,onComplete:()=>flash.destroy()});
    if(this.floor===4){
      const spot=this.zones.slice(1).find(z=>[-12,12].every(dx=>[-10,15].every(dy=>
        tileAt(this.dmap,Math.floor((z.x+dx)/TILE),Math.floor((z.y+dy)/TILE))==='cave')));
      if(spot)m.setPosition(spot.x,spot.y);
    }
    sfx('slam');
    m.brain.state='recover';
    m.brain.timer=550;
    if(this.zones.some(z=>insideZone(p,z))){
      const hp=p.hp;
      this.monsterHit(m,now,stats,1.25);
      if(this.floor===2 && p.hp<hp)this.ice=1250;
    }
    this.clearSpecial();
    this.specialClock=this.finalPhase?1350:this.phaseTwo?1750:2750;
    return true;
  }

  private clearSpecial():void {
    this.zones=[];
    this.warning.clear();
    this.shades.forEach(img=>img.destroy());
    this.shades=[];
  }

  private floor = 1;
  private nextPortal: Point | null = null;
  private chests: (Point & {kind:'cache'|'vault'; image:Phaser.GameObjects.Image})[] = [];
  private gateId = '';
  private dmap!: DungeonMap;
  private boss: Monster | null = null;
  private homePortal: Point = { x: 0, y: 0 };
  private clearPortal: Point | null = null;
  private mining = new Mining();
  /** The last quarter of the mining bar that made a tick sound. */
  private mineQuarter = 0;
  private mineBar!: Phaser.GameObjects.Graphics;
  private leaving = false;
  private run: GateRun | null = null;

  constructor() {
    super('dungeon');
  }

  init(data: { gateId: string }): void {
    this.specialClock=1200; this.phaseTwo=false; this.finalPhase=false; this.turn=0; this.ice=0;
    this.zones=[]; this.shades=[];
    this.gateId = data.gateId;
    this.ready = false;
    this.boss = null;
    this.intro=null; this.barrier=null; this.time.paused=false;
    this.clearPortal = null;
    this.nextPortal = null;
    this.chests = [];
    this.mining = new Mining();
    this.mineQuarter = 0;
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
      s.note(tr('note.gateFailed'));
      this.leave('GateLeft');
      return;
    }
    if (!built.ok) {
      s.note(tr('note.gateClosed'));
      this.leave('GateLeft');
      return;
    }
    const d = built.value;
    this.floor = s.core.state.world.activeGate?.floor ?? 1;
    this.dmap = buildDungeonMap(d);
    this.arena=arenaBounds(this.dmap);
    this.setupArena(this.dmap, this.dmap.entrance);
    this.mapVersion = this.floor*10000;
    dressRooms(this,this.dmap,this.floor);
    this.placeTreasure(d.seed);
    this.warning=this.add.graphics().setDepth(2.9);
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
        const scale = 1 + (this.floor - 1) * 0.12;
        const enemy = {...def, name:def.boss?BOSS_NAMES[this.floor-1]!:def.name, hp:Math.round(def.hp*scale), damage:Math.round(def.damage*scale)};
        const m = new Monster(this, enemy, { id: spawnId, ...spot }, (spot.x + 0.5) * TILE, (spot.y + 0.5) * TILE, def.boss ? 2 : 1,def.boss?'warden'+this.floor:undefined);
        this.monsters.add(m);
        if (def.boss) this.boss = m.setVisible(false);
      });
    }

    if (this.boss && this.run.sealed) {
      this.player.setPosition(this.boss.x,this.boss.y+48);
    }
    this.homePortal = { x: this.dmap.entrance.x, y: this.dmap.entrance.y - 3 };
    this.add.image((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE, 'portal_home').setDepth(2);
    this.fx.motes((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE + 4, 0x7fd0ff);
    if (this.floor === 1 && !bossDown) s.note(tr(gate.trial ? 'note.trialIntro' : 'note.gateIntro', { rank: gate.rank }));
    if (bossDown) this.openClearPortal();
    else s.note(tr('depth.start',{n:this.floor}));
  }

  private discovery?: {x:number;y:number;kind:Encounter;art:Phaser.GameObjects.Container};

  private placeDiscovery(seed:number):void {
    this.discovery=undefined;
    if(session().core.state.world.activeGate?.eventUsed)return;
    const room=new Rng(seed^0x2ca32).pick(this.dmap.rooms.filter(r=>r.kind==='normal'));
    const kind=encounter(seed);
    const c={spring:0x70f6ea,altar:0xff6b91,vein:0xffd066}[kind];
    const x=room.center.x+2,y=room.center.y-2;
    const art=this.add.container(x*TILE+8,y*TILE+8).setDepth(2.3);
    const base=this.add.graphics();
    base.fillStyle(0x221b35).fillEllipse(0,4,30,13).lineStyle(1,c).strokeEllipse(0,4,30,13);
    base.fillStyle(0x564566).fillRect(-9,-2,18,8).fillStyle(c).fillRect(-9,-2,18,2);
    const icon=this.add.graphics();
    icon.fillStyle(c);
    if(kind==='spring')icon.fillRect(-2,-16,4,12).fillRect(-6,-12,12,4);
    else if(kind==='altar')icon.fillTriangle(-7,-13,7,-13,0,-4).fillTriangle(-7,-13,7,-13,0,-19);
    else for(const dx of [-6,0,6])icon.fillTriangle(dx-4,-4,dx+4,-4,dx,dx===0?-20:-13);
    icon.fillStyle(0xfffbd3).fillRect(-1,-13,2,4);
    art.add([this.add.image(0,-6,'light').setTint(c).setAlpha(.5),base,icon]);
    this.tweens.add({targets:icon,y:-4,duration:760,yoyo:true,repeat:-1});
    this.discovery={x,y,kind,art};
  }

  private runeChest!: Point & { sprite:Phaser.GameObjects.Image; seal:Phaser.GameObjects.Container };

  private placeRuneChest(seed:number):void {
    const room=new Rng(seed^0x83472).pick(this.dmap.rooms.filter(r=>r.kind==='normal'));
    const x=room.center.x-2,y=room.center.y+2;
    const px=x*TILE+8,py=y*TILE+8,c=GEMS[this.floor-1]!;
    const opened=solved(session().core.state.world.activeGate!);
    const sprite=this.add.image(px,py,opened?'chest_open':'chest_locked').setDepth(2);
    const seal=this.add.container(px,py-16).setDepth(3).setVisible(!opened);
    const runes=this.add.graphics();
    runes.fillStyle(0x11182f).fillRect(-7,-7,14,14).lineStyle(1,c).strokeRect(-7,-7,14,14);
    for(let i=0;i<9;i++)runes.fillStyle(i===4?0xffffff:c).fillRect((i%3-1)*4-1,(Math.floor(i/3)-1)*4-1,2,2);
    seal.add([this.add.image(0,0,'light').setTint(c).setAlpha(.45),runes]);
    if(!opened)this.tweens.add({targets:seal,y:py-19,duration:800,yoyo:true,repeat:-1});
    this.runeChest={x,y,sprite,seal};
  }

  private placeTreasure(seed:number):void {
    this.placeRuneChest(seed);
    this.placeDiscovery(seed);
    const rng = new Rng(seed ^ 0x62a31);
    const room = rng.pick(this.dmap.rooms.filter(r => r.kind==='normal'));
    const cache = { x:room.center.x + rng.pick([-4,4]), y:room.center.y };
    this.chests = [
      { ...cache, kind:'cache', image:this.add.image(0,0,'chest_cache') },
      { x:this.dmap.boss.x-4, y:this.dmap.boss.y, kind:'vault', image:this.add.image(0,0,'chest_locked') },
    ];
    for(const c of this.chests) c.image.setPosition((c.x+0.5)*TILE,(c.y+0.5)*TILE).setDepth(2);
    this.refreshChests();
  }

  private refreshChests():void {
    const active = session().core.state.world.activeGate!;
    for(const c of this.chests) {
      const opened = active.opened?.includes(c.kind);
      const locked = c.kind==='vault' && !active.bossKilled;
      c.image.setTexture(opened ? 'chest_open' : locked ? 'chest_locked' : 'chest_'+c.kind);
    }
  }

  private descend(path:GatePath):void {
    const s=session();
    if (this.leaving || !s.core.descend(path).ok) return;
    this.leaving = true;
    this.ready = false;
    const max=s.core.derivedStats().maxHp;
    s.gateRun(this.gateId).hp = Math.min(max,this.player.hp+Math.ceil(max*RECOVERY[path]));
    s.save();
    sfx('portal');
    this.scene.restart({gateId:this.gateId});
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
    return 'B'+this.floor+'/'+FLOOR_COUNT+'  '+(gate ? tr(gate.trial ? 'map.titleTrial' : 'map.titleGate', { rank: gate.rank }) : tr('map.titleGateUnknown'));
  }

  protected mapMarkers(): MapMarker[] {
    const out: MapMarker[] = [{ ...this.homePortal, kind: 'portal' }];
    const opened = session().core.state.world.activeGate?.opened;
    for (const c of this.chests) if (!opened?.includes(c.kind)) out.push({x:c.x,y:c.y,kind:'chest'});
    if(this.runeChest && this.runeChest.seal.visible)out.push({x:this.runeChest.x,y:this.runeChest.y,kind:'chest'});
    if(this.discovery)out.push({x:this.discovery.x,y:this.discovery.y,kind:'shrine'});
    if (this.nextPortal) out.push({...this.nextPortal,kind:'deeper'});
    if (this.clearPortal) out.push({ ...this.clearPortal, kind: 'clear' });
    if (this.boss?.active) out.push({ ...this.dmap.boss, kind: 'boss' });
    for (const room of this.dmap.rooms) {
      for (const p of room.oreSpots) if (tileAt(this.dmap, p.x, p.y) === 'ore') out.push({ ...p, kind: 'ore' });
    }
    // Only what the player has seen.
    return out.filter((m) => this.isKnown(m.x, m.y));
  }

  protected darkness(): number {
    return DUNGEON_DARKNESS * 0.82;
  }

  /** Portals light their surroundings. */
  protected lightSources(): Light[] {
    const at = (p: Point, radius: number): Light => ({ x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, radius });
    return [...super.lightSources(), ...(this.barrier?[at(this.dmap.boss,158)]:[]), ...this.chests.map(c=>at(c,43)), ...this.dmap.rooms.map(r=>at(r.center,85)), at(this.homePortal, 40), ...(this.clearPortal ? [at(this.clearPortal, 56)] : [])];
  }

  protected bossForHud(): Monster | null {
    return this.barrier ? this.boss : null;
  }

  protected onMonsterDied(m: Monster): void {
    const wasBoss = m === this.boss;
    this.run?.killed.push(m.spawn.id);
    m.destroy();
    if (wasBoss) {
      this.unseal();
      const soul=SOUL_NAMES[this.floor-1]!;
      session().note(soul+loc(' • Tab > Souls • R to cast',' • Tab > 灵魂 • R 释放',' • Tab > 魂 • Rで発動'));
      this.fx.burst(m.x,m.y,GEMS[this.floor-1]!);
      this.clearSpecial();
      this.boss = null;
      this.openClearPortal();
      this.refreshChests();
      const s=session();
      s.note(tr(this.floor===FLOOR_COUNT ? 'depth.end' : 'depth.down'));
      if (this.run) this.run.hp=this.player.hp;
      s.save();
    }
  }

  protected onKnockedOut(): void {
    this.leave('GateFailed', this.lastHitBy);
  }

  private openClearPortal(): void {
    // Silent: on a boss kill the boss-death sound covers it, and re-entering a cleared gate should be quiet.
    if (this.floor < FLOOR_COUNT) {
      this.nextPortal = { x:this.dmap.boss.x+4,y:this.dmap.boss.y };
      const p = this.add.image((this.nextPortal.x+0.5)*TILE,(this.nextPortal.y+0.5)*TILE,'gate').setDepth(2);
      this.fx.motes(p.x,p.y,0xc184ff);
    }
    this.clearPortal = { ...this.dmap.boss };
    const labels = this.add.container(0,0).setDepth(3);
    const label = (point:Point, key:'depth.exit'|'depth.next',color:string) => {
      const tag = this.add.text((point.x+0.5)*TILE,(point.y+0.5)*TILE-12,tr(key),{
        fontFamily:'monospace',fontSize:'8px',color,backgroundColor:'#17132b',padding:{x:2,y:1},
      }).setOrigin(0.5,1);
      labels.add(tag);
      const translate = () => { if (tag.text !== tr(key)) tag.setText(tr(key)); };
      this.events.on('update',translate);
      tag.once('destroy',()=>this.events.off('update',translate));
    };
    label(this.clearPortal,'depth.exit','#ffdf81');
    if (this.nextPortal) label(this.nextPortal,'depth.next','#daa2ff');
    const img = this.add.image((this.clearPortal.x + 0.5) * TILE, (this.clearPortal.y + 0.5) * TILE, 'portal_clear').setDepth(2);
    this.tweens.add({ targets: img, alpha: 0.6, duration: 600, yoyo: true, repeat: -1 });
    this.fx.motes(img.x, img.y + 4, 0xffe08a);
  }

  protected interact(input: InputSnapshot, delta: number): void {
    if(!this.uiOpen)this.ice=Math.max(0,this.ice-delta);
    this.mineBar.clear();
    if (this.mining.progress === 0) this.mineQuarter = 0;
    if (this.run) this.run.hp = this.player.hp; // saved with the run, so a reload does not heal
    this.revealRoom();
    if (this.uiOpen) {
      this.mining.release();
      return;
    }
    const near = (p: Point) => Phaser.Math.Distance.Between(this.player.x, this.player.y, (p.x + 0.5) * TILE, (p.y + 0.5) * TILE) <= 18;
    const s = session();
    const active = s.core.state.world.activeGate;
    if (!active) return;
    const chest=this.runeChest;
    if(chest.seal.visible && solved(active)){
      this.tweens.killTweensOf(chest.seal);
      chest.seal.setVisible(false);
      chest.sprite.setTexture('chest_open');
      this.fx.burst(chest.sprite.x,chest.sprite.y,GEMS[this.floor-1]!);
      this.mapVersion++;
    }
    if(!solved(active) && near(chest)){
      this.mining.release();
      this.prompt=isSlider(active)?loc('[E] Sliding chest • order the tiles','[E] 滑块宝箱 • 按数字排序','[E] スライド宝箱 • 数字を並べよう'):loc('[E] Rune chest • light every gem','[E] 符文宝箱 • 点亮全部宝石','[E] ルーン宝箱 • 全ての石を灯そう');
      if(input.interact)this.game.events.emit('openRunes');
      return;
    }
    const event=this.discovery;
    if(event && near(event)){
      this.mining.release();
      this.prompt='[E] '+{
        spring:loc('Spring • Restore 50% HP','泉水 • 恢复50%生命','泉 • HP50%回復'),
        altar:loc('Blood altar • Pay 20% max HP for a tier II tome','血祭坛 • 消耗20%最大生命换取二阶书','血の祭壇 • 最大HP20%で書 II'),
        vein:loc('Rich vein • Silver +','富矿 • 银 +','鉱脈 • 銀 +')+(2+this.floor)
      }[event.kind];
      if(input.interact && this.run){
        const result=s.core.explore(this.player.hp);
        if(!result.ok){
          s.run(result);
          return;
        }
        s.run(result);
        const diff=result.value.hp-this.player.hp;
        this.run.hp=this.player.hp=result.value.hp;
        if(diff>0)this.fx.heal(this.player.x,this.player.y,diff);
        if(diff<0)this.fx.number(this.player.x,this.player.y,-diff,'taken');
        this.fx.burst(event.art.x,event.art.y,0xffdd90);
        this.tweens.killTweensOf(event.art.list);
        event.art.destroy();this.discovery=undefined;this.mapVersion++;
        this.prompt='';sfx('attune');s.save();
      }
      return;
    }
    for (const c of this.chests) {
      if (!near(c) || active.opened?.includes(c.kind)) continue;
      this.mining.release();
      const locked = c.kind==='vault' && !active.bossKilled;
      this.prompt = tr(locked ? 'depth.lock' : c.kind==='cache' ? 'depth.hidden' : 'depth.open');
      if (!locked && input.interact && s.run(s.core.openChest(c.kind)).ok) {
        this.refreshChests();
        this.fx.burst(c.image.x,c.image.y,c.kind==='vault' ? 0xffd257 : GEMS[this.floor-1]!);
        s.save();
      }
      return;
    }
    if (this.nextPortal && near(this.nextPortal)) {
      this.prompt = tr('depth.descend',{n:this.floor+1});
      if (input.interact)this.game.events.emit('choosePath',(path:GatePath)=>this.descend(path));
      return;
    }
    if (this.clearPortal && near(this.clearPortal)) {
      this.prompt = tr('prompt.clear');
      if (input.interact) this.leave('GateCleared');
      return;
    }
    if (near(this.homePortal)) {
      this.prompt = tr('prompt.home');
      if (input.interact) this.leave('GateLeft');
      return;
    }
    const t = this.facingTile();
    if (tileAt(this.dmap, t.x, t.y) !== 'ore') {
      this.mining.release();
      return;
    }
    this.prompt = tr('prompt.mine');
    if (!input.interactHeld) {
      this.mining.release();
      return;
    }
    if (this.mining.hold(`${t.x},${t.y}`, delta)) {
      session().send({ type: 'OreMined' });
      this.setTile(t.x, t.y, 'cave');
      this.run?.mined.push(`${t.x},${t.y}`);
      this.fx.chips((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);
      sfx('oreBreak');
      return;
    }
    const quarter = Math.floor(this.mining.progress * 4);
    if (quarter > this.mineQuarter) sfx('mineTick');
    this.mineQuarter = quarter;
    this.mineBar.fillStyle(0x000000, 0.6).fillRect(t.x * TILE, t.y * TILE - 5, TILE, 3);
    this.mineBar.fillStyle(0xd08a3c).fillRect(t.x * TILE, t.y * TILE - 5, TILE * this.mining.progress, 3);
  }

  /** Report how the gate ended, save, and return to the home region. */
  private leave(how: Exit, cause: string | null = null): void {
    if (this.leaving) return;
    this.leaving = true;
    this.ready = false;
    if (how !== 'GateFailed') sfx('portal');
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
