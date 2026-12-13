import Phaser from 'phaser';
import { reducedMotion } from './fx';

// The gate, its reflection and five beacon lights frame the menu at native resolution.
export function summit(scene:Phaser.Scene){
  const rnd=new Phaser.Math.RandomDataGenerator(['lantern-valley']);
  const g=scene.add.graphics();
  const rect=(x:number,y:number,w:number,h:number,c:number,a=1)=>g.fillStyle(c,a).fillRect(Math.floor(x),Math.floor(y),w,h);
  const calm=reducedMotion();
  const bands=[0x080e21,0x111834,0x1a2243,0x262d55,0x393862,0x564470,0x80537a,0xa96078,0xd97970,0xf49c74,0xffca86];
  bands.forEach((c,i)=>rect(0,i*16,480,16,c));
  for(let i=0;i<95;i++){
    const x=rnd.between(1,478),y=rnd.between(1,109);
    rect(x,y,1,1,0xfff3d9,rnd.realInRange(.3,1));
    if(i%12===0)rect(x-1,y,3,1,0xfff3d9,.5);
  }
  for(let y=-29;y<=29;y++){
    const w=Math.floor(Math.sqrt(29**2-y*y));
    rect(87-w,79+y,w*2,1,y>12?0xffdb92:0xffefba);
  }
  for(let i=0;i<42;i++){
    const x=rnd.between(-34,475),y=rnd.between(79,151);
    rect(x,y,rnd.between(13,72),2,0xffb58b,.6);
    rect(x+8,y-2,rnd.between(4,25),2,0xffb58b,.4);
  }
  for(const [layer,col] of [0x714366,0x42345a,0x252b49].entries()){
    for(let x=0;x<480;x+=2){
      const y=133+layer*17-22*Math.cos(x/34+layer)-12*Math.sin(x/13+layer*4)-rnd.between(0,3);
      rect(x,y,2,200-Math.floor(y),col);
    }
  }
  // Broken aqueduct, towers and the beacon above the valley.
  for(let x=0;x<160;x+=24){
    rect(x,157,6,46,0x1c2340);
    for(let i=0;i<4;i++)rect(x-i*2,157+i*2,6+i*4,2,0x1c2340);
  }
  rect(0,155,169,4,0x1c2340);
  for(const [x,y,w] of [[45,130,13],[63,109,15],[83,121,13],[102,138,10],[126,145,9]] as const){
    rect(x,y,w,158-y,0x1c2340);
    rect(x-2,y,w+4,3,0x151934);
    for(let i=0;i<w;i+=2)rect(x+i/2,y-i-1,w-i,2,0x151934);
    rect(x+4,y+6,2,5,0xffcb73);
    const fire=scene.add.rectangle(x+w/2,y-w-4,2,4,0xffefaa);
    if(!calm)scene.tweens.add({targets:fire,alpha:.24,y:fire.y-3,yoyo:true,duration:600+x*5,repeat:-1});
  }
  rect(0,186,480,84,0x202f50);
  for(let i=0;i<180;i++){
    const y=rnd.between(186,252),x=rnd.between(0,480);
    rect(x,y,rnd.between(3,27),1,Math.abs(x-76)<25?0xffaf6a:0x6387a0,.4);
  }
  const pine=(x:number,y:number,h:number,c:number)=>{
    rect(x-2,y-h,4,h,c);
    for(let i=0;i<4;i++){
      const span=Math.ceil(h*(.08+i*.035));
      for(let k=0;k<span;k++)rect(x-k,y-h+i*h*.17+k*2,2*k+1,2,c);
    }
  };
  for(let i=0;i<30;i++){
    const x=rnd.between(0,130);
    pine(i%2?x:480-x,238,Math.floor((139-x)*rnd.realInRange(.24,.85)),0x111d35);
  }
  for(let x=0;x<480;x+=4){
    const y=257-Math.floor(Math.pow(Math.abs(x-240)/240,3)*38)-rnd.between(0,2);
    rect(x,y,4,270-y,0x080f21);
    rect(x,y,4,2,0x30504e);
  }
  // A stone ring with an open centre and orbiting motes.
  const cx=406,cy=144;
  for(const [radius,c] of [[54,0x101931],[49,0x4c5270],[46,0x242e50],[41,0x71fff0],[39,0x126272],[35,0x102b45]] as const)
    g.fillStyle(c).fillCircle(cx,cy,radius);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const tile=scene.add.rectangle(cx+46*Math.cos(a),cy+46*Math.sin(a),10,15,0x394262);
    tile.rotation=a;
    scene.add.rectangle(tile.x,tile.y,3,3,i%4===0?0xffcd76:0x73d8dc).setAngle(45);
  }
  const spiral=scene.add.graphics().setPosition(cx,cy);
  for(let i=0;i<63;i++){
    const a=i*.27,r=4+i%16*1.8;
    spiral.fillStyle(i%5?0x51dee6:0xffffff,.28+i%7*.08).fillRect(Math.cos(a+r*.06)*r,Math.sin(a+r*.06)*r,2,2);
  }
  if(!calm)scene.tweens.add({targets:spiral,rotation:Math.PI*2,duration:22000,repeat:-1});
  for(let i=0;i<7;i++){
    const y=191+i*6;
    rect(370-i*4,y,72+i*8,6,0x0f1931);
    rect(370-i*4,y,72+i*8,1,0x546685);
  }
  // Keep the menu legible across languages.
  rect(141,22,198,205,0x080f22,.86);
  rect(143,24,194,201,0x0d172c,.82);
  for(const y of [24,224]){
    rect(145,y,190,1,0x806743);
    rect(235,y-1,10,3,0xffcf80);
  }
  for(const x of [144,335])for(const y of [24,224])rect(x-1,y-1,3,3,0xffda92);
}
