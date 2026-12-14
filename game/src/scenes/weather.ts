import type Phaser from 'phaser';
import { VIEW_H,VIEW_W } from '../game/tuning';
import { reducedMotion } from './fx';

// A single screen-space layer. Scene time owns the timer and all particles are procedural.
// The Highlands (ash) skip the seasons: a warm haze, slow falling ash and a few rising embers.
export function outdoors(scene:Phaser.Scene,clock:()=>number,ash=false){
  const layer=scene.add.graphics().setScrollFactor(0).setDepth(21);

  scene.time.addEvent({delay:50,loop:true,callback:()=>{
    const calm=reducedMotion();
    const day=clock();
    const t=calm?0:scene.time.now/1000;
    const season=Math.floor(day*5)%5;
    const rain=season===2 || season===3;
    const storm=season===3;
    layer.clear();
    if(ash){
      // A warm-grey haze, so the Highlands read apart from home at a glance (kept even with reduced motion).
      layer.fillStyle(0x5a3e2c,0.15).fillRect(0,0,VIEW_W,VIEW_H);
      layer.fillStyle(0x6a2a10,0.07).fillRect(0,0,VIEW_W,VIEW_H);
      if(calm)return;
      // Falling ash: light grey flakes, 2 px, drifting slowly down and sideways.
      for(let i=0;i<90;i++){
        const x=(i*131+t*(4+i%5)+10*Math.sin(t*0.6+i))%(VIEW_W+8)-4;
        const y=(i*61+t*(9+i%4*3))%(VIEW_H+8)-4;
        layer.fillStyle(i%3?0xd6d0ca:0xa8a29c,i%3?0.8:0.65).fillRect(x,y,i%5?2:3,2);
      }
      for(let i=0;i<10;i++){
        const x=(i*211+t*5)%VIEW_W,y=VIEW_H-((i*97+t*(14+i*3))%(VIEW_H+10));
        layer.fillStyle(0xff8a3a,0.45+0.35*Math.sin(t*3+i)).fillRect(x,y,2,1);
      }
      return;
    }
    if(rain){
      layer.fillStyle(0x122f57,storm?0.18:0.10).fillRect(0,0,VIEW_W,VIEW_H);
      if(calm)return;
      layer.lineStyle(1,0xc0eaff,0.43);
      for(let i=0;i<(storm?95:50);i++){
        const x=(i*157+t*(storm?78:34))%(VIEW_W+8)-4;
        const y=(i*73+t*(131+i%4*19))%(VIEW_H+10)-5;
        layer.lineBetween(x,y,x+2,y+5);
        if(y%64<3)layer.strokeEllipse(x,y+5,5,2);
      }
      const pulse=t%12;
      if(storm && pulse<0.55)layer.fillStyle(0xdafaff,0.17*(1-pulse/0.55)).fillRect(0,0,VIEW_W,VIEW_H);
    }else if(season===0){
      for(let i=0;i<12;i++){
        const x=(i*123+t*9)%(VIEW_W+260)-130;
        layer.fillStyle(0xcfe9ef,0.055).fillEllipse(x,(i*83)%VIEW_H,248,24);
      }
    }else{
      for(let i=0;i<30;i++){
        const x=(i*97+t*8)%VIEW_W,y=(i*53+6*Math.sin(t+i))%VIEW_H;
        layer.fillStyle(season===4?0xa5ffac:0xffe8a0,0.55+0.35*Math.sin(t*2+i)).fillRect(x,y,2,1);
      }
    }
  }});
}
