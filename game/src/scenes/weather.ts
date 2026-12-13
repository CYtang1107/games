import type Phaser from 'phaser';
import { VIEW_H,VIEW_W } from '../game/tuning';
import { reducedMotion } from './fx';

// A single screen-space layer. Scene time owns the timer and all particles are procedural.
export function outdoors(scene:Phaser.Scene,clock:()=>number){
  const layer=scene.add.graphics().setScrollFactor(0).setDepth(21);

  scene.time.addEvent({delay:50,loop:true,callback:()=>{
    const calm=reducedMotion();
    const day=clock();
    const t=calm?0:scene.time.now/1000;
    const season=Math.floor(day*5)%5;
    const rain=season===2 || season===3;
    const storm=season===3;
    layer.clear();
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
