import { Rng } from '../rng';
import type { ActiveGate } from '../types';

export const TARGET='123456780';
export const isSlider=(gate:ActiveGate)=>gate.floor===4 && gate.runes===undefined;

export function validSlide(board:string):boolean {
  if(typeof board!=='string'||board.length!==9||[...board].sort().join('')!=='012345678')return false;
  // On a board of odd width, legal slides preserve inversion parity.
  let inversions=0;
  for(let i=0;i<9;i++)for(let j=i+1;j<9;j++){
    if(board[j]!=='0' && board[i]!>board[j]!)inversions++;
  }
  return inversions%2===0;
}

export function slide(board:string,index:number):string {
  const gap=board.indexOf('0');
  if(!Number.isInteger(index)||index<0||index>8||
    Math.abs(index%3-gap%3)+Math.abs(Math.floor(index/3)-Math.floor(gap/3))!==1)return board;
  const tiles=[...board];
  tiles[gap]=tiles[index]!;
  tiles[index]='0';
  return tiles.join('');
}

// Search outward from the goal. Stop after 16 layers unless a hint needs more.
const starts:string[]=[];
const towardGoal=new Map<string,number>([[TARGET,-1]]);
let frontier=[TARGET],depth=0;
function expand():void {
  const next:string[]=[];
  for(const board of frontier){
    const gap=board.indexOf('0');
    for(const index of [gap-3,gap+3,gap-1,gap+1]){
      const other=slide(board,index);
      if(towardGoal.has(other))continue;
      towardGoal.set(other,gap);
      next.push(other);
    }
  }
  frontier=next;
  if(++depth===16)starts.push(...next);
}
export function initialSlide(seed:number):string {
  while(depth<16)expand();
  return new Rng(seed^0x41637).pick(starts);
}
export function slideHint(board:string):number {
  while(!towardGoal.has(board) && frontier.length)expand();
  return towardGoal.get(board)??-1;
}
