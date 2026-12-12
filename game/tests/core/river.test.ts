import {expect,it} from 'vitest';
import {GameCore} from '../../src/core/GameCore';
import {exportSave,importSave} from '../../src/core/save';
import {addPlayerXp,xpToNext} from '../../src/core/progression';
import {Angling} from '../../src/game/angling';

function reload(c:GameCore){
  const r=importSave(exportSave(c.snapshot()));
  if(!r.ok)throw Error(r.reason);
  return new GameCore(r.value);
}
it('ten draws cost nine with the free draw and exactly match single draws',()=>{
  const c=GameCore.newGame(42);
  c.state.loot.essence=26;
  const snapshot=c.snapshot();
  expect(c.prayTen().ok).toBe(false);
  expect(c.snapshot()).toEqual(snapshot);
  c.state.loot.essence=27;
  const copy=reload(c);
  const r=c.prayTen();
  if(!r.ok)throw Error(r.reason);
  for(let i=0;i<10;i++)copy.pray();
  expect(copy.snapshot()).toEqual(c.snapshot());
  expect(c.state.loot.essence).toBe(0);
  expect(r.value.some(g=>g.rarity==='epic'||g.rarity==='legendary')).toBe(true);
});
it('persists independent guarantees across single and ten pulls',()=>{
  let c=GameCore.newGame(96);
  Object.assign(c.state.loot,{essence:300,prayed:true,epicMisses:9,legendMisses:39});
  c=reload(c);
  c.pray();
  expect(c.state.loot.epicMisses).toBe(0);
  expect(c.state.loot.legendMisses).toBe(40);
  const r=reload(c).prayTen();
  if(!r.ok)throw Error(r.reason);
  expect(r.value.some(g=>g.rarity==='legendary')).toBe(true);
  c.state.loot.legendMisses=49;
  c.pray();
  expect(c.state.inventory.gear.at(-1)?.rarity).toBe('legendary');
  expect(c.state.loot).toMatchObject({epicMisses:0,legendMisses:0});
});
it('sells complete batches and rejects invalid quantities',()=>{
  const c=GameCore.newGame(16);
  c.state.inventory.materials.copper=13;
  for(const n of [-1,0,1.2,5,Infinity])expect(c.trade(0,n)).toBe(false);
  expect(c.trade(0,4)).toBe(true);
  expect(c.state.inventory.materials.copper).toBe(1);
  expect(c.state.loot.essence).toBe(4);
});
it('passives persist, cap at five and use no active slots',()=>{
  const c=GameCore.newGame(16),before=c.derivedStats();
  for(let n=1;n<=20;n++){
    addPlayerXp(c.state.player,xpToNext(n));
    expect(c.chooseSkill(2).ok).toBe(true);
  }
  const saved=reload(c);
  expect(saved.state.hotkeys.every(k=>k===null)).toBe(true);
  expect(saved.state.player.passives).toEqual({angler:5,vitality:5,guard:5,stride:5});
  expect(saved.derivedStats().maxHp).toBe(before.maxHp+75);
  expect(saved.derivedStats().defense).toBe(before.defense+10);
  expect(saved.derivedStats().moveSpeed).toBeCloseTo(before.moveSpeed+.2);
});
function hook(rank=0){
  const a=new Angling(false,()=>0,rank);
  a.tick(20,true,true);
  for(let i=0;i<10;i++)a.tick(100,false,true);
  a.tick(20,false,false);
  for(let i=0;i<30&&a.stage!=='bite';i++)a.tick(100,false,false);
  expect(a.tick(20,true,true)).toBe('fight');
  return a;
}
it('reeling in bursts works and the angler passive reduces strain',()=>{
  const a=hook(),b=hook(5);
  a.tick(100,false,true);b.tick(100,false,true);
  expect(b.tension).toBeLessThan(a.tension);
  for(let i=0;i<100&&a.stage==='fight';i++)a.tick(100,false,a.tension<.64);
  expect(a.stage).toBe('caught');
  expect(a.waitMs).toBe(1500);
});
it('holding continuously snaps a taut line',()=>{
  const a=hook();
  for(let i=0;i<40&&a.stage==='fight';i++)a.tick(100,false,true);
  expect(a.reason).toBe('snap');
});