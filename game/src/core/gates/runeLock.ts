import { TARGET } from './slider';
import { Rng } from '../rng';
import type { ActiveGate } from '../types';

export const PAR=[4,5,6,8,10];
export const sizeFor=(floor:number)=>floor>=3?4:3;
export const goal=(size:number)=>(1<<(size*size))-1;

// Pre-upgrade saves with an existing board always use the original nine gems.
export function boardSize(gate:ActiveGate):number {
  return gate.runes!==undefined && !gate.runeWide ? 3 : sizeFor(gate.floor??1);
}
export function solved(gate:ActiveGate):boolean {
  return gate.slider===TARGET || gate.runes===goal(boardSize(gate));
}

export function flips(floor:number,cell:number,size=sizeFor(floor)):number {
  let mask=0;
  for(let j=0;j<size*size;j++){
    const dx=Math.abs(j%size-cell%size),dy=Math.abs(Math.floor(j/size)-Math.floor(cell/size));
    const hit=floor===1 ? dy===0 && dx<=1 :
      floor===2 ? dx===dy && dx<=1 :
      floor===3 ? dx+dy<=1 :
      floor===4 ? (size===3 ? dx===dy : dx===0 || dy===0) :
      Math.max(dx,dy)<=1;
    if(hit)mask|=1<<j;
  }
  return mask;
}

const tables=new Map<number,{distance:Int8Array;next:Int8Array;starts:number[]}>();
// Each press is reversible. Search from the goal once per ruleset, storing
// only the shortest distance and one next press for each reachable board.
export function solver(floor:number,size=sizeFor(floor)){
  const key=floor*10+size;
  const cached=tables.get(key);
  if(cached)return cached;
  const full=goal(size);
  const distance=new Int8Array(full+1).fill(-1);
  const next=new Int8Array(full+1).fill(-1);
  const effects=Array.from({length:size*size},(_,i)=>flips(floor,i,size));
  const queue=new Uint16Array(full+1);
  const starts:number[]=[];
  queue[0]=full;
  distance[full]=0;
  let end=1;
  for(let head=0;head<end;head++){
    const mask=queue[head]!;
    for(let i=0;i<effects.length;i++){
      const child=mask^effects[i]!;
      if(distance[child]!==-1)continue;
      distance[child]=distance[mask]!+1;
      next[child]=i;
      queue[end++]=child;
      if(distance[child]===PAR[floor-1])starts.push(child);
    }
  }
  const result={distance,next,starts};
  tables.set(key,result);
  return result;
}

export function initialBoard(seed:number,floor:number):number {
  return new Rng(seed^0x8da23).pick(solver(floor).starts);
}
