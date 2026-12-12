import { Rng } from '../core/rng';
import type { Angling } from '../game/angling';

type C=CanvasRenderingContext2D;
const box=(c:C,color:string,x:number,y:number,w:number,h:number)=>{
  c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
};
function oval(c:C,color:string,x:number,y:number,w:number,h:number){
  for(let i=-h;i<=h;i++){
    const span=Math.round(w*Math.sqrt(1-(i/(h+.2))**2));
    box(c,color,x-span,y+i,2*span+1,1);
  }
}

// Cache the far bank. Mirror narrow strips below the horizon for moving reflections.
export function landscape(night:boolean){
  const canvas=document.createElement('canvas');
  canvas.width=480;canvas.height=270;
  const c=canvas.getContext('2d')!,rng=new Rng(617);
  const rect=box.bind(null,c);
  const sky=night?['#151937','#252552','#383e76','#686196','#ae7eaa']:['#689fc0','#89c1ce','#ffcca4','#ffb488','#ff976a'];
  sky.forEach((col,i)=>rect(col,0,i*20,480,22));
  for(let i=0;i<45;i++){
    const x=rng.int(0,480),y=rng.int(1,62);
    if(night)rect('#ffe9b5',x,y,1,1);
    else {
      const w=rng.int(8,48);
      rect('#ffe2bd',x,y,w,2);rect('#ffe2bd',x+w*.4,y-3,w*.4,3);
      rect('#fff1ce',x+3,y+2,w*.65,1);
    }
  }
  oval(c,night?'#f0f9ff':'#fff5be',180,49,17,17);
  if(night)oval(c,sky[1]!,186,43,14,14);
  for(let layer=0;layer<3;layer++){
    const col=(night?['#484b7e','#2b3762','#132847']:['#b68b98','#617c93','#35616d'])[layer]!;
    for(let x=0;x<480;x+=2){
      const y=64+layer*12-19*Math.abs(Math.cos(x/49+layer)) +5*Math.sin(x/13+layer)+rng.int(-1,1)+16*Math.exp(-((x-181)**2)/1400);
      rect(col,x,y,2,102-y);
    }
  }
  function pine(x:number,y:number,h:number,shade:string,lit:string){
    rect(shade,x-1,y-h,3,h);
    for(let i=0;i<6;i++){
      const w=(.07+i*.024)*h;
      for(let j=0;j<5;j++){
        const r=Math.round(w*(j+1)/5);
        rect(shade,x-r,y-h+i*h*.115+j*h*.045,2*r+1,Math.ceil(h*.045));
        rect(lit,x-r,y-h+i*h*.115+j*h*.045,Math.ceil(r*.5),Math.ceil(h*.035));
      }
    }
  }
  for(let i=0;i<105;i++){
    const x=rng.int(0,479);
    pine(x,99,rng.int(10,26),night?'#142543':'#255463',night?'#233658':'#477879');
  }
  rect('#142941',0,98,480,4);
  for(const side of [0,1]){
    for(let i=0;i<34;i++){
      const d=rng.int(0,125);
      pine(side?480-d:d,105,Math.round((145-d)*rng.int(32,81)/100),'#102b39',night?'#243957':'#245253');
    }
    for(let j=0;j<9;j++){
      const w=130-j*11;
      rect(j%2?'#183745':'#254652',side?480-w:0,99+j,w,2);
    }
  }
  // A lit boathouse and a short jetty on the far shore.
  rect('#512f38',295,82,34,17);rect('#ed9661',296,85,30,2);
  for(let j=0;j<12;j++)rect(j<2?'#ffb26b':'#402939',293+j*1.6,84-j,40-j*3.2,1);
  rect('#36263a',319,72,4,8);
  for(const x of [299,315]){rect('#ffbc62',x,89,8,7);rect('#fff2a2',x+2,90,3,5);rect('#934951',x+4,89,1,7);}
  rect('#754449',273,99,69,3);
  for(let x=276;x<=340;x+=12)rect('#362439',x,97,3,9);
  const water=night?['#615c8d','#3c4d79','#253b65','#192d50','#11243e']:['#9dcac1','#63adb5','#3d91a5','#276e89','#1e516a'];
  for(let y=102;y<270;y++){
    const p=(y-102)/168;
    const col=water[Math.min(4,Math.floor(5*Math.sqrt(p)+rng.next()*.35))]!;
    rect(col,0,y,480,1);
  }
  return canvas;
}

export function river(c:C,bg:HTMLCanvasElement,t:number,night:boolean,sim:Angling,silver:boolean){
  const rect=box.bind(null,c);
  c.imageSmoothingEnabled=false;
  c.drawImage(bg,0,0);
  const color=night?'#c5e5ff':'#fff4be';
  for(let i=0;i<6;i++)rect('#ffe0cc88',319+Math.sin(t+i)*3+i*1.5,70-(t*5+i*4)%24,4,2);
  for(let i=0;i<65;i++){
    c.globalAlpha=.46*(1-i/65);
    c.drawImage(bg,0,101-i,480,1,Math.round(Math.sin(i*1.1+t*2)*(2+i/8)),102+i,480,1);
  }
  for(let i=0;i<175;i++){
    const z=(i*67%177)/177,y=104+z*z*165;
    c.globalAlpha=.12+.12*(1+Math.sin(t*2+i));
    rect(i%4?'#a8edf2':'#092f51',(i*143+t*(3+z*5))%510-15,y,3+z*18,1);
  }
  for(let i=0;i<54;i++){
    const s=Math.sin(i*35+t*1.7);
    c.globalAlpha=.65-i*.01;
    rect(color,177+s*(11+i*.44),104+i*1.53,4+12*Math.abs(Math.cos(i+t)),i%2+1);
  }
  c.globalAlpha=1;
  for(let i=0;i<4;i++){
    const x=72+i*96+Math.sin(t*.6+i)*23,y=150+i%3*28+Math.cos(i+t)*5;
    oval(c,'#0d405966',x,y,9,2);rect('#0d405966',x+9,y-2,4,5);
  }
  // Reeds and lily pads near the bank.
  for(let i=0;i<18;i++){
    const x=(i%2?478:3)+(i%2?-1:1)*(i*31%95),y=172+(i*19%80);
    oval(c,'#0f3a48',x,y+2,10,3);oval(c,night?'#236059':'#52966d',x,y,10,3);
    rect('#b0c982',x-6,y-2,8,1);
    if(i%4===0){rect('#ff96a2',x-3,y-6,7,4);rect('#fff1ae',x-1,y-5,3,3);}
  }
  for(let i=0;i<45;i++){
    const x=i%2?480-(i*29%70):i*29%70,h=22+i*37%80;
    for(let j=0;j<h;j+=2)rect(i%3?'#173d3e':'#407355',x+(i%2?-1:1)*j*j*.002,270-j,3,3);
    if(i%6===0)rect('#b2653e',x+h*h*.002,260-h,5,14);
  }
  const fight=sim.stage==='fight', bite=sim.stage==='bite', fly=sim.stage==='flight';
  const p=fly?sim.ms/520:1;
  const dist=sim.distance;
  const bx=222+Math.sin(t*(fight?3:.9))*(fight?40:4),by=211-dist*4.5+Math.sin(t*4)*1.5;
  const pulling=sim.stage==='casting'?sim.power:fly?1-p:0;
  const bend=fight?sim.tension:0;
  const tipX=301+pulling*104-42*bend,tipY=93-74*pulling+53*bend+Math.sin(t*2)*2;
  const wet=fly||fight||bite||sim.stage==='waiting';
  const x=wet?tipX+(bx-tipX)*p:tipX-13+Math.sin(t*2)*3;
  const y=wet?tipY+(by-tipY)*p-69*Math.sin(p*Math.PI):tipY+43;
  if(wet&&!fly){
    for(let i=0;i<3;i++){
      const q=(t*(bite||fight?1.7:.65)+i/3)%1;
      c.globalAlpha=1-q;c.strokeStyle='#dbffff';c.beginPath();c.ellipse(x,y+2,5+q*22,1+q*5,0,0,Math.PI*2);c.stroke();
    }
    c.globalAlpha=1;
    if(fight||bite){
      oval(c,'#0a3349a1',x-5,y+6,17,4);
      for(let i=0;i<9;i++)rect('#dafeff',x+Math.sin(i*8+t*3)*17,y-((i*5+t*45)%14),2,2);
    }
  }
  c.beginPath();c.strokeStyle='#fff6dccf';c.moveTo(tipX,tipY);
  c.quadraticCurveTo((tipX+x)/2-8,(tipY+y)/2+(fight?0:17),x,y);c.stroke();
  if(!fight && !bite){
    rect('#2a2a40',x-3,y-10,7,13);rect('#fffce0',x-2,y-5,5,6);rect('#ff493e',x-2,y-9,5,5);rect('#ffbf58',x,y-15,2,6);
  }
  // Tapered rod. Its tip bends toward the line under tension.
  for(let i=0;i<=194;i++){
    const u=i/194, width=2+Math.floor(10*u);
    const rx=tipX+(411-tipX)*u+Math.sin(Math.PI*u)*(12+25*bend),ry=tipY+(279-tipY)*u-28*Math.sin(u*Math.PI);
    rect('#251c31',rx-width/2-1,ry,width+3,3);
    rect(i%38<5?'#472741':silver?'#8db6ce':'#c87838',rx-width/2,ry,width,2);
    rect(silver?'#ebffff':'#ffd483',rx-width/2,ry,1+u,2);
    if(i%38===0)rect('#e4dcaa',rx-width/2-4,ry,5,2);
  }
  rect('#292037',382,223,20,9);oval(c,'#171d32',375,232,16,16);
  oval(c,'#af7652',375,232,13,13);oval(c,'#36435b',375,232,10,10);
  const phase=fight?t*11:.6;
  for(let j=0;j<13;j++)rect('#ffe19d',374-j*Math.cos(phase),231-j*Math.sin(phase),3,3);
  rect('#1c2232',370-12*Math.cos(phase),229-12*Math.sin(phase),9,6);
  // Leather glove and cuff.
  rect('#291e30',394,236,41,35);rect('#7f4234',398,239,34,27);
  for(let i=0;i<4;i++){
    rect('#462430',390+i*3,232+i*7,23,10);rect('#da8051',392+i*3,232+i*7,19,7);
    rect('#ffc483',393+i*3,232+i*7,13,3);
  }
  rect('#22223b',404,254,36,17);rect('#ebb060',405,256,31,3);
}
