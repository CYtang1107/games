import { expect,it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { exportSave,importSave } from '../../src/core/save';
import { insideZone,pattern } from '../../src/game/patterns';

it('enhancements persist, increase stats and cannot exceed +10',()=>{
 const c=GameCore.newGame(16);
 c.state.loot.essence=200;
 for(const [i,id] of ['iron_sword','iron_armor','iron_pickaxe'].entries()){
   c.buyEquipment(id);
   const g=c.state.inventory.gear[i]!;
   c.equip(g.id);
   const before=c.derivedStats(), luck=c.luck('mining');
   for(let j=0;j<10;j++)expect(c.enhance(g.id)).toBe(true);
   expect(c.enhance(g.id)).toBe(false);
   expect(c.dismantle(g.id)).toBe(false);
   if(i===0)expect(c.derivedStats().attack).toBe(before.attack+20);
   if(i===1)expect(c.derivedStats().defense).toBe(before.defense+10);
   if(i===2)expect(c.luck('mining')).toBe(luck+10);
 }
 const save=importSave(exportSave(c.snapshot()));
 if(!save.ok)throw Error(save.reason);
 expect(save.value.inventory.gear.map(g=>g.plus)).toEqual([10,10,10]);
 c.unequip('armor');
 const id=c.state.inventory.gear[1]!.id;
 expect(c.dismantle(id)).toBe(true);
 expect(c.dismantle(id)).toBe(false);
});

it('merchant refuses insufficient funds and jobs pay once a day',()=>{
 const c=GameCore.newGame(16);
 expect(c.trade(6)).toBe(false);
 expect(c.trade(0)).toBe(false);
 for(let i=0;i<3;i++)c.handle({type:'OreMined'});
 expect(c.claimJob(1)).toBe(true);
 expect(c.claimJob(1)).toBe(false);
 expect(c.trade(6)).toBe(true);
 expect(c.state.inventory.materials.arrow).toBe(20);
 expect(c.state.loot.essence).toBe(1);
 c.advanceDay(['a']);
 expect(c.jobProgress(1)).toBe(0);
});

it('shows five distinct locked patterns with an inner refuge for the forge ring',()=>{
 const target={x:20,y:0};
 const zones=[1,2,3,4,5].map(f=>pattern(f,{x:0,y:0},target,false,0));
 target.x=500;
 expect(new Set(zones.map(z=>JSON.stringify(z))).size).toBe(5);
 expect(zones[0]!.some(z=>insideZone({x:20,y:0},z))).toBe(true);
 expect(insideZone({x:0,y:0},zones[2]![0]!)).toBe(false);
 expect(insideZone({x:40,y:0},zones[2]![0]!)).toBe(true);
});
