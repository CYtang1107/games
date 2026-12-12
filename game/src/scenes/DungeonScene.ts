import { BOSS_NAMES, pattern, insideZone, type Zone } from '../game/patterns';
import type { DerivedStats } from '../core/GameCore';
import { FLOOR_COUNT } from '../core/types';
import { Rng } from '../core/rng';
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
  private specialClock=1200;
  private phaseTwo=false;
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
    if(!this.phaseTwo && m.hp<=m.def.hp/2){
      this.phaseTwo=true;
      this.fx.burst(m.x,m.y,GEMS[this.floor-1]!);
      m.def.name+='  II';
      this.specialClock=Math.min(this.specialClock,500);
      session().note(tr('v.phase')+' • '+m.def.name);
    }
    if(!this.zones.length && (!close || m.brain.state==='telegraph' || m.staggerUntil>now))return false;
    this.specialClock-=dt;
    if(!this.zones.length && this.specialClock>0)return false;
    const delay=this.phaseTwo?880:1100;
    if(!this.zones.length){
      this.zones=pattern(this.floor,m,p,this.phaseTwo,this.turn++);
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
    this.specialClock=this.phaseTwo?1750:2750;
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
    this.specialClock=1200; this.phaseTwo=false; this.turn=0; this.ice=0;
    this.zones=[]; this.shades=[];
    this.gateId = data.gateId;
    this.ready = false;
    this.boss = null;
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
        if (def.boss) this.boss = m;
      });
    }

    this.homePortal = { x: this.dmap.entrance.x, y: this.dmap.entrance.y - 3 };
    this.add.image((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE, 'portal_home').setDepth(2);
    this.fx.motes((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE + 4, 0x7fd0ff);
    if (this.floor === 1 && !bossDown) s.note(tr(gate.trial ? 'note.trialIntro' : 'note.gateIntro', { rank: gate.rank }));
    if (bossDown) this.openClearPortal();
    else s.note(tr('depth.start',{n:this.floor}));
  }

  private placeTreasure(seed:number):void {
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

  private descend():void {
    const s=session();
    if (this.leaving || !s.core.descend().ok) return;
    this.leaving = true;
    this.ready = false;
    const max=s.core.derivedStats().maxHp;
    s.gateRun(this.gateId).hp = Math.min(max,this.player.hp+Math.ceil(max*0.35));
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
    return [...super.lightSources(), ...this.chests.map(c=>at(c,43)), ...this.dmap.rooms.map(r=>at(r.center,85)), at(this.homePortal, 40), ...(this.clearPortal ? [at(this.clearPortal, 56)] : [])];
  }

  protected bossForHud(): Monster | null {
    return this.boss;
  }

  protected onMonsterDied(m: Monster): void {
    const wasBoss = m === this.boss;
    this.run?.killed.push(m.spawn.id);
    m.destroy();
    if (wasBoss) {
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
      if (input.interact) this.descend();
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
