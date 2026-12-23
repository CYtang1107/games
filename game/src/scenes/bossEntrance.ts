import Phaser from 'phaser';
import { getLang } from '../i18n';
import { TILE } from '../game/tuning';
import { CELL_H, CELL_W, type DungeonMap } from '../world/dungeonMap';
import { tileAt, type Point } from '../world/map';
import { reducedMotion } from './fx';
import { GEMS } from './stone';
import type { Monster } from '../entities/Monster';
import type { ArenaScene } from './ArenaScene';
import { sfx } from '../audio/player';

// Use the actual carved openings, including rooms with multiple entrances.
export function arenaBounds(map: DungeonMap) {
  const left = map.boss.x - CELL_W/2, top = map.boss.y - CELL_H/2;
  const right = left + CELL_W - 1, bottom = top + CELL_H - 1;
  const doors: Point[] = [];
  for (let y=top; y<=bottom; y++) for (let x=left; x<=right; x++) {
    if ((x===left || x===right || y===top || y===bottom) && tileAt(map,x,y)==='cave') doors.push({x,y});
  }
  return {doors, west:(left+1)*TILE, east:right*TILE, north:(top+1)*TILE, south:bottom*TILE};
}

export interface EntranceLines { color: number; top: string; bottom: string }

/** The banner of a guardian behind a sealed arena; `rank` is shown for a rank-gate boss (B1). */
export function sealedLines(floor:number, rank?:string):EntranceLines {
  const lang=getLang();
  return { color:GEMS[floor-1]!,
    top:'B'+floor+(rank?'   /   '+({en:'RANK '+rank,zh:rank+' 级',ja:rank+' ランク'})[lang]:'')+'   /   '+({en:'ARENA SEALED',zh:'竞技场已封锁',ja:'闘技場封鎖'})[lang],
    bottom:({en:'Defeat the guardian to break the seal',zh:'击败守卫，解除封印',ja:'守護者を倒して封印を解け'})[lang] };
}

export class BossEntrance {
  private readonly calm = reducedMotion();
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly banner: Phaser.GameObjects.Container;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly avatar: Phaser.GameObjects.Image;
  private readonly zoom: number;
  private readonly color: number;
  private elapsed = 0;
  private landed = false;
  private readonly rest: number | null;

  constructor(private scene:ArenaScene, private boss:Monster, lines:EntranceLines) {
    const {x,y} = boss;
    this.color = lines.color;
    this.zoom = scene.cameras.main.zoom;
    scene.cameras.main.stopFollow();
    this.ring = scene.add.graphics().setDepth(3);
    this.glow = scene.add.image(x,y,'light').setTint(this.color).setDepth(3.1).setBlendMode(Phaser.BlendModes.ADD);
    this.avatar = scene.add.image(x,y,boss.texture.key,boss.frame.name).setDepth(5);
    this.rest = boss.restingTint;
    const ui = scene.scene.get('ui');
    const frame = ui.add.graphics();
    frame.fillStyle(0x090b1b,1).fillRect(0,0,480,40).fillRect(0,204,480,66);
    frame.lineStyle(1,this.color).lineBetween(0,40,480,40).lineBetween(0,204,480,204);
    for (const sign of [-1,1]) for (let i=0;i<3;i++) {
      const cx=240+sign*(113+10*i);
      frame.fillStyle(this.color,1-i*.26).fillRect(cx-2,226,5,5);
    }
    const ink='#'+this.color.toString(16);
    const title=(cy:number,text:string,size:number,color:string)=>ui.add.text(240,cy,text,{
      fontFamily:'monospace',fontStyle:'bold',fontSize:size+'px',color,resolution:2
    }).setOrigin(.5);
    this.banner=ui.add.container(0,0,[frame,
      title(20,lines.top,11,ink),
      title(227,boss.def.name.toUpperCase(),17,'#fff4d6'),
      title(250,lines.bottom,10,ink)
    ]).setDepth(1000);
    scene.events.once('shutdown',this.dispose,this);
    sfx('portal');
    this.advance(0);
  }

  advance(delta:number):boolean {
    this.elapsed+=delta;
    const p=Math.min(1,this.elapsed/(this.calm?900:1900));
    const {x,y}=this.boss, c=this.color, cam=this.scene.cameras.main;
    const focus=this.calm ? 0 : Math.min(1,p*4,(1-p)*5);
    const blend=focus*focus*(3-2*focus);
    const player=this.scene.player;
    cam.setZoom(this.zoom+(2.18-this.zoom)*blend).centerOn(
      player.x+(x-player.x)*blend,player.y+(y+5-player.y)*blend);
    const t=this.calm ? 1 : Math.min(1,p/.57);
    const impact=Math.max(0,(p-.57)/.43);
    const lift=1-t*t;
    this.avatar.setScale(2+lift*.7).setY(y-36*lift).setAlpha(Math.min(1,t*3));
    if(t<.88) this.avatar.setTintFill(c);
    else if(this.rest!==null) this.avatar.setTint(this.rest);
    else this.avatar.clearTint();
    this.glow.setDisplaySize(100,100).setAlpha(.55*(1-impact));
    const g=this.ring.clear();
    const radius=31+(this.calm?0:impact*39);
    g.lineStyle(2,c,1-impact).strokeCircle(x,y,radius);
    g.lineStyle(1,0xfff1c3,.75*(1-impact)).strokeCircle(x,y,radius-4);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6+(this.calm?0:p*1.4);
      const dx=Math.cos(a),dy=Math.sin(a);
      const u=x+radius*dx,v=y+radius*dy;
      g.fillStyle(c,1-impact).fillTriangle(u-3*dy,v+3*dx,u+3*dy,v-3*dx,u+dx*8,v+dy*8);
      if(!this.calm) g.fillStyle(0xffefbe,1-impact).fillRect(u,v-(i%4+1)*9*(1-t),2,2);
    }
    if(t===1 && !this.landed) {
      this.landed=true;
      sfx('slam');
      if(!this.calm) { this.scene.fx.shake(true); this.scene.fx.burst(x,y,c); }
    }
    if(p<1)return false;
    this.scene.events.off('shutdown',this.dispose,this);
    this.dispose();
    cam.setZoom(this.zoom).startFollow(player,true,.15,.15);
    return true;
  }

  private dispose():void {
    this.banner.destroy();
    this.avatar.destroy();
    this.ring.destroy();
    this.glow.destroy();
  }
}
