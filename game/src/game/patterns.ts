export type Spot={x:number;y:number};
export type Zone = Spot & {radius:number;inner?:number};
export const BOSS_NAMES=['Jade Guardian','Frost Queen','Infernal Blacksmith','Shadow Reaper','Ancient Golden Dragon'];

export function insideZone(p:Spot,z:Zone):boolean {
  const d=Math.hypot(p.x-z.x,p.y-z.y);
  return d<=z.radius && d>=(z.inner??0);
}

// Alternate a rotating six-point volley with the guardian's signature attack.
export function lastStand(target:Spot,turn:number):Zone[]{
  const ring=Array.from({length:6},(_,i)=>{
    const a=i*Math.PI/3+turn*Math.PI/12;
    return {x:target.x+43*Math.cos(a),y:target.y+43*Math.sin(a),radius:13};
  });
  return [{x:target.x,y:target.y,radius:16},...ring];
}

// Targets are frozen at the start of each warning, so stepping out always works.
export function pattern(floor:number, boss:Spot, target:Spot, phase:boolean, turn:number):Zone[] {
  const x=target.x,y=target.y;
  if(floor===1) return (phase?[-2,-1,0,1,2]:[-1,0,1]).map(i=>({
    x:x+(turn%2?0:i*25),y:y+(turn%2?i*25:0),radius:14,
  }));
  if(floor===2) return [{x,y,radius:23},...Array.from({length:phase?6:3},(_,i)=>{
    const a=i*Math.PI*2/(phase?6:3)+turn;
    return {x:x+49*Math.cos(a),y:y+49*Math.sin(a),radius:16};
  })];
  if(floor===3) return turn%2 ? [{x:boss.x,y:boss.y,radius:phase?53:43}] :
    [{x:boss.x,y:boss.y,inner:25,radius:phase?76:63}];
  if(floor===4) return [{x,y,radius:17},{x:x-34,y:y-18,radius:18},{x:x+34,y:y+18,radius:18},
    ...(phase?[{x:x-34,y:y+18,radius:16},{x:x+34,y:y-18,radius:16}]:[])];
  const aim=Math.atan2(y-boss.y,x-boss.x);
  const zones:Zone[]=[];
  for(let i=-2;i<=2;i++){
    const a=aim+i*(phase?0.35:0.24);
    for(let r=15;r<=(phase?105:90);r+=15)
      zones.push({x:boss.x+r*Math.cos(a),y:boss.y+r*Math.sin(a),radius:10+r*0.055});
  }
  return zones;
}
