import { expect,it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { exportSave,importSave } from '../../src/core/save';
import { Combo,relics } from '../../src/core/relics';
import { insideZone,lastStand } from '../../src/game/patterns';

it('locks survive saves and invalid batches leave all items intact',()=>{
  const c=GameCore.newGame(7);
  c.state.loot.essence=500;
  for(let i=0;i<6;i++)c.buyEquipment('iron_sword');
  const ids=c.state.inventory.gear.map(g=>g.id);
  c.equip(ids[0]!);
  c.toggleLock(ids[1]!);
  c.enhance(ids[2]!);
  c.state.inventory.gear[3]!.rarity='rare';
  expect(c.dismantle(ids[1]!)).toBe(false);
  expect(c.spareGear().map(g=>g.id)).toEqual(ids.slice(4));
  const copy=importSave(exportSave(c.snapshot()));
  expect(copy.ok && copy.value.inventory.gear[1]?.locked).toBe(true);
  const before=c.snapshot();
  expect(c.dismantleSpares(ids)).toBe(false);
  expect(c.dismantleSpares([ids[4]!,ids[4]!])).toBe(false);
  expect(c.snapshot()).toEqual(before);
  expect(c.dismantleSpares(ids.slice(4))).toBe(true);
  expect(c.state.loot.essence).toBe(before.loot.essence+2);
});

it('awards one protected relic per guardian and banks on clear',()=>{
  const c=GameCore.newGame(678);
  c.state.world.gates.push({id:'g1',seed:44,rank:'E',trial:false,spawnPointId:'a'});
  c.handle({type:'GateEntered',gateId:'g1'});
  for(const [i,[base,name]] of relics.entries()){
    c.handle({type:'Kill',monsterId:'slime_king',firstStrike:false,lowHp:false,sinceLastKillMs:10000});
    const loot=c.state.world.activeGate!.loot.gear;
    expect(loot.find(g=>g.name===name)).toMatchObject({baseId:base,locked:true,rarity:'legendary'});
    if(i<4)expect(c.descend().ok).toBe(true);
  }
  expect(c.state.inventory.gear).toHaveLength(0);
  c.handle({type:'GateCleared'});
  expect(c.state.inventory.gear.filter(g=>g.locked)).toHaveLength(5);
});

it('resets combos after finishers and long gaps',()=>{
  const combo=new Combo();
  expect([0,400,900,1200,3000].map(t=>combo.connect(t))).toEqual([1,2,3,1,1]);
});

it('locks the last stand volley to the original location and leaves an escape lane',()=>{
  const p={x:0,y:0};
  const zones=lastStand(p,0);
  p.x=23;
  expect(zones).toHaveLength(7);
  expect(zones.some(z=>insideZone(p,z))).toBe(false);
  expect(insideZone({x:0,y:0},zones[0]!)).toBe(true);
});
