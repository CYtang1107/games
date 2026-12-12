import type Phaser from 'phaser';
import type { DungeonMap } from '../world/dungeonMap';
import { TILE } from '../game/tuning';

export const GEMS = [0x61e5d0, 0x77bcff, 0xff8b55, 0xd694ff, 0xffd16c];

export function paintStone(ctx: CanvasRenderingContext2D, key: string, x: number): void {
  const box = (dx:number,y:number,w:number,h:number,color:string) => {
    ctx.fillStyle=color;
    ctx.fillRect(x+dx,y,w,h);
  };
  if (key.startsWith('wall_top')) {
    box(0,0,16,16,'#161525');
    box(1,1,14,13,'#242337');
    box(0,3,16,9,'#242337');
    box(2,0,10,1,'#36334c');
    box(1,1,1,3,'#36334c');
    box(8,12,7,2,'#201d30');
    if (key.endsWith('rocky')) {
      box(4,4,6,2,'#353449');
      box(10,6,2,2,'#353449');
      box(3,9,2,2,'#131626');
    }
  }
  if (key.startsWith('wall_face')) {
    box(0,0,16,16,'#171529');
    for(let i=0;i<3;i++) {
      box(i*5+1,3,4,11,'#39374b');
      box(i*5+1,4,1,8,'#514c60');
    }
    box(0,1,16,2,'#766274');
    box(0,3,16,2,'#252337');
    box(0,13,16,2,'#564555');
    if(key.endsWith('bars')) box(2,5,11,6,'#191828');
  }
  if (['sand','sand_speck','ore','ore_spent'].includes(key)) {
    box(0,0,16,16,'#38384e');
    box(0,0,15,15,'#4a495f');
    box(1,1,13,1,'#535169');
    box(2,14,12,1,'#444459');
    if(key==='sand_speck') {
      box(9,0,1,4,'#32334a'); box(7,4,3,1,'#32334a'); box(6,5,2,2,'#32334a');
      box(3,10,4,2,'#5d596e'); box(9,11,2,1,'#676177');
    }
    if(key.startsWith('ore')) {
      box(1,10,14,4,'#242436');
      box(3,8,9,4,'#79738a');
      box(9,10,4,3,'#504562');
      if(key==='ore') for(const [i,y] of [[2,6],[6,2],[10,5]] as const) {
        box(i,y+1,4,6,'#a04c39'); box(i+1,y,2,6,'#f88c4e');
        box(i,y+1,2,2,'#ffdf91'); box(i+3,y+2,1,4,'#ce6843');
      }
    }
  }
}

type G = Phaser.GameObjects.Graphics;
function crystal(g:G,x:number,y:number,color:number) {
  for(const [dx,h] of [[-5,8],[0,15],[5,10]] as const) {
    g.fillStyle(0x201e38).fillRect(x+dx-3,y-h,6,h);
    g.fillStyle(color).fillRect(x+dx-2,y-h,4,h-2).fillRect(x+dx-1,y-h-2,2,3);
    g.fillStyle(0xffffff,0.65).fillRect(x+dx-1,y-h,1,h-5);
    g.fillStyle(0x201539,0.42).fillRect(x+dx,y-h+1,2,h-2);
  }
}

export function dressRooms(scene:Phaser.Scene,map:DungeonMap,floor:number):void {
  const color=GEMS[floor-1]!;
  const g=scene.add.graphics().setDepth(0.5);
  for(const room of map.rooms) {
    const x=(room.center.x+0.5)*TILE, y=(room.center.y+0.5)*TILE;
    const boss=room.kind==='boss';
    const accent=boss ? 0xffba6b : color;
    g.fillStyle(color,0.13).fillRect(x-120,y-88,224,160);
    // Inlaid carpet, corner stones and banners leave the central exits unobstructed.
    g.fillStyle(boss ? 0x702942 : 0x222740,0.88).fillRect(x-22,y-88,44,160);
    for(const sign of [-1,1]) {
      g.fillStyle(accent,0.65).fillRect(x+sign*19,y-88,1,160);
      for(const v of [-1,1]) {
        const px=x+sign*82, py=y+v*54-7;
        g.fillStyle(0x26263b).fillRect(px-11,py-9,22,19);
        g.fillStyle(0x66627a).fillRect(px-9,py-8,18,14);
        g.fillStyle(0x34304d).fillRect(px-7,py-6,14,11);
        crystal(g,px,py+3,color);
      }
      const bx=x+sign*53;
      g.fillStyle(0x19162c).fillRect(bx-8,y-91,16,31);
      g.fillStyle(accent,0.7).fillRect(bx-6,y-88,12,25).fillTriangle(bx-6,y-63,bx+6,y-63,bx,y-57);
      g.fillStyle(0x362743).fillRect(bx-4,y-85,8,20);
      g.fillStyle(accent).fillRect(bx-1,y-82,2,13).fillRect(bx-3,y-78,6,4);
    }
    // Floor motifs sit flush with the paving, outside the three-tile doorways.
    for (const sign of [-1,1]) {
      const sx = x+sign*52;
      for (let j=0;j<5;j++) {
        const sy = y-40+20*j;
        if (floor === 1) {
          g.fillStyle(color,0.3).fillRect(sx,sy,2,8).fillRect(sx+2,sy+4,4,2);
        } else if (floor === 2) {
          g.lineStyle(1,color,0.52).lineBetween(sx-5,sy-4,sx+5,sy+4).lineBetween(sx-5,sy+4,sx+5,sy-4).lineBetween(sx,sy-6,sx,sy+6);
        } else if (floor === 3) {
          g.fillStyle(0x3a1f2a).fillRect(sx-4,sy-8,9,16);
          g.fillStyle(color).fillRect(sx-2,sy-7,5,14);
          g.fillStyle(0xffde81).fillRect(sx,sy-3,2,6);
        } else if (floor === 4) {
          g.lineStyle(1,color,0.68).strokeCircle(sx,sy,6);
          g.fillStyle(color,0.6).fillCircle(sx+2,sy,3);
        } else {
          g.fillStyle(color,0.8).fillRect(sx-1,sy-8,2,16).fillRect(sx-5,sy-1,10,2);
          g.fillStyle(0xffefc2).fillRect(sx-2,sy-2,4,4);
        }
      }
    }
    g.fillStyle(0x252039,0.9).fillCircle(x,y,33);
    g.lineStyle(1,accent,0.8).strokeCircle(x,y,32).strokeCircle(x,y,27);
    const n = boss ? 8 : 4;
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n, b=a+Math.PI/2;
      g.lineStyle(1,accent,0.6).lineBetween(x+26*Math.cos(a),y+26*Math.sin(a),x+26*Math.cos(b),y+26*Math.sin(b));
      g.fillStyle(accent).fillRect(x+Math.round(30*Math.cos(a))-1,y+Math.round(30*Math.sin(a))-1,3,3);
    }
    scene.add.image(x,y,'light').setTint(accent).setDisplaySize(110,110).setAlpha(0.13).setDepth(0.7);
  }
}

export function dressMine(scene:Phaser.Scene):void {
  const g=scene.add.graphics().setDepth(0.5);
  // Home mine: the tracks pass through the mouth between columns 40 and 41.
  const x=41*TILE;
  for(let y=52;y<212;y+=8) {
    g.fillStyle(0x332335).fillRect(x-11,y,22,5);
    g.fillStyle(0xa46c4c).fillRect(x-10,y,20,3);
  }
  for(const dx of [-7,6]) {
    g.fillStyle(0x312c42).fillRect(x+dx-1,50,4,164);
    g.fillStyle(0xa8a1a6).fillRect(x+dx,50,2,164);
  }
  for(const y of [32,100,192]) for(const sign of [-1,1]) {
    const px=x+sign*(y===192 ? 22 : 72);
    g.fillStyle(0x342030).fillRect(px-5,y-8,10,24);
    g.fillStyle(0x9d5e44).fillRect(px-3,y-7,6,21);
    g.fillStyle(0xe89859).fillRect(px-3,y-7,2,21);
    g.fillStyle(0x402636).fillRect(px-6,y-8,12,5).fillRect(px-6,y+10,12,4);
    g.fillStyle(0xff9645).fillRect(px-3,y,6,8);
    g.fillStyle(0xffef92).fillRect(px-1,y,2,7);
    scene.add.image(px,y+4,'light').setTint(0xff9132).setAlpha(0.28).setDepth(1);
  }
  for(const [tx,ty] of [[36,5],[45,3],[45,9],[37,11],[42,2]] as const)
    crystal(g,tx*TILE+8,ty*TILE+12,0x6de2e3);
  g.fillStyle(0x27243a).fillRect(x-12,62,24,15);
  g.fillStyle(0x928998).fillRect(x-10,63,20,10);
  g.fillStyle(0x4d4761).fillRect(x-9,65,18,6);
  g.fillStyle(0x242036).fillCircle(x-7,77,3).fillCircle(x+7,77,3);
  g.fillStyle(0xffb758).fillRect(x-8,60,6,4).fillRect(x,58,7,6);
}
