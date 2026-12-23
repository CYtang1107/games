import type { GameState } from '../core/types';
import type { MapView,MapMarker } from './runtime';
import { roadOpen } from '../world/regions';
import { finaleOpen,finaleWon } from '../core/finale';

export function goal(state:Readonly<GameState>){
  const gate=state.world.activeGate;
  if(gate){
    if(!gate.bossKilled)return 'guardian';
    if(!gate.opened?.includes('vault'))return 'vault';
    return (gate.floor??1)===5?'bank':'choice';
  }
  // The Lucky Draw and rank trials stand only at home: away, the draw is skipped and a trial sends the player west.
  const home=(state.world.region??'home')==='home';
  if(home && !state.loot.prayed && !state.inventory.gear.length)return 'draw';
  if(!state.equipped.weapon && state.inventory.gear.some(g=>g.slot==='weapon'))return 'equip';
  if(!state.equipped.armor && state.inventory.gear.some(g=>g.slot==='armor'))return 'armor';
  if(!state.tally?.kills)return 'combat';
  // The First Gate stands open and unbeaten: it is at home, so from elsewhere the goal is the way back.
  if(finaleOpen(state) && !finaleWon(state))return home?'finale':'finaleHome';
  if(roadOpen(state.player.rank) && !state.world.visited?.includes('ash'))return 'east';
  if(roadOpen(state.player.rank,'coast') && !state.world.visited?.includes('coast'))return 'coast';
  if(state.world.gates.some(g=>g.trial))return home?'trial':'west';
  return state.world.gates.length?'gate':'rest';
}

/** The nearest marker of a kind (for a road, optionally only the one leading to region `to`): its angle and distance. */
export function bearing(view:MapView,kind:MapMarker['kind'],to?:string){
  const dx=(m:MapMarker)=>m.x+.5-view.player.x,dy=(m:MapMarker)=>m.y+.5-view.player.y;
  const distance=(m:MapMarker)=>Math.hypot(dx(m),dy(m));
  const target=view.markers.filter(m=>m.kind===kind&&(to===undefined||m.to===to)).sort((a,b)=>distance(a)-distance(b))[0];
  if(!target)return null;
  return {angle:Math.atan2(dy(target),dx(target)),tiles:Math.round(distance(target))};
}

export function medals(state:Readonly<GameState>){
  const counts=state.tally??{};
  return [
    [counts.kills??0,25],[counts.parries??0,5],[counts.ore??0,10],[counts.fish??0,5],
    [counts.crafts??0,3],[state.skills.length,6],[state.souls?.length??0,5],
  ] as const;
}
