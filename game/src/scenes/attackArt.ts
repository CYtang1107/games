import Phaser from 'phaser';
import { reducedMotion } from './fx';
import type { Vec } from '../game/weapons';

// Draw in attack-local coordinates so the leading edge follows the attack direction.
function trace(scene:Phaser.Scene,o:Vec,angle:number,ms:number,
  draw:(g:Phaser.GameObjects.Graphics,t:number)=>void):void {
  const g=scene.add.graphics().setDepth(6.2).setPosition(o.x,o.y).setRotation(angle);
  const calm=reducedMotion();
  draw(g,calm ? .6 : 0);
  scene.tweens.addCounter({from:0,to:1,duration:ms,
    onUpdate:tw=>{
      const t=tw.getValue()??0;
      if(!calm)draw(g.clear(),t);
      g.setAlpha(Math.min(1,3*(1-t)));
    },onComplete:()=>g.destroy()});
}

export function cleave(scene:Phaser.Scene,o:Vec,a:number,c:number,heavy:boolean):void {
  trace(scene,o,a,heavy?245:175,(g,t)=>{
    const span=heavy?2.62:1.92;
    const head=Math.min(1,.12+t*1.42);
    const tail=Math.max(0,t*1.35-.42);
    for(let i=0;i<26;i++){
      const k=i/26;
      const angle=span*((tail+(head-tail)*k)-.5);
      const next=angle+span*(head-tail)/26;
      const r=26+Math.sin(k*Math.PI)*2;
      const band=(color:number,width:number,alpha:number,radius:number)=>
        g.lineStyle(width,color,alpha).lineBetween(radius*Math.cos(angle),radius*Math.sin(angle),
          radius*Math.cos(next),radius*Math.sin(next));
      band(c,heavy?10:7,k*.38,r-2);
      band(c,1+Math.sin(Math.PI*k)*(heavy?5:3),.95,r);
      band(0xfffbe4,1.3,Math.min(1,k+.15),r+1);
      if(heavy || i%3!==0)band(c,1,k*.8,r-6);
    }
    for(let i=0;i<7;i++){
      const angle=(i/7-.5)*span, r=23+t*(7+i%3*5);
      if(i/7<head)g.fillStyle(i%2?c:0xfff1b3).fillRect(r*Math.cos(angle),r*Math.sin(angle),2,2);
    }
  });
}

export function pierce(scene:Phaser.Scene,o:Vec,a:number,c:number,length:number,knife=false):void {
  trace(scene,o,a,knife?105:185,(g,t)=>{
    const x=length*Math.min(1,.45+t*1.8), start=length*t*.85;
    g.fillStyle(c,.42).fillTriangle(start,-5,start,5,x+3,0);
    g.fillStyle(0xfffbe3).fillTriangle(start,-1,start,1,x,0);
    for (const side of [-1,1]) {
      g.lineStyle(1,c).lineBetween(x-7,side*5,x+1,0);
      g.lineBetween(start,side*4,start+(x-start)*.5,side*3);
    }
  });
}

export function impact(scene:Phaser.Scene,x:number,y:number,r:number,c:number):void {
  trace(scene,{x,y},0,275,(g,t)=>{
    const radius=r*(1-(1-t)**3);
    g.lineStyle(3,c,.5).strokeCircle(0,0,radius);
    g.lineStyle(1,0xfff5d0).strokeCircle(0,0,radius*.91);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,u=radius*Math.cos(a),v=radius*Math.sin(a);
      const h=(i%3+1)*4*Math.sin(t*Math.PI);
      g.fillStyle(i%2?c:0xffde92).fillRect(u,v-h,2,3);
      g.fillStyle(0x3c2436,.45).fillRect(u-1,v,4,1);
    }
  });
}
