import { expect,it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { encounter, FUSIONS } from '../../src/core/awakening';
import { exportSave,importSave } from '../../src/core/save';

function start(seed=44){
  const c=GameCore.newGame(77);
  c.state.world.gates.push({id:'g1',seed,rank:'E',trial:false,spawnPointId:'a'});
  c.handle({type:'GateEntered',gateId:'g1'});
  return c;
}
function reload(c:GameCore){
  const r=importSave(exportSave(c.snapshot()));
  if(!r.ok)throw Error(r.reason);
  return new GameCore(r.value);
}
it('keeps souls through failure and only equips earned souls',()=>{
  const c=start();
  expect(c.equipSoul(5)).toBe(false);
  for(let i=1;i<=5;i++){
    c.handle({type:'Kill',monsterId:'slime_king',lowHp:false,firstStrike:false,sinceLastKillMs:8500});
    expect(c.state.equippedSoul).toBe(1);
    if(i<5)expect(c.descend().ok).toBe(true);
  }
  c.handle({type:'GateFailed'});
  expect(c.equipSoul(5)).toBe(true);
  expect(reload(c).state.equippedSoul).toBe(5);
});
it('requires both forms, keeps the originals and prevents duplicate fusions',()=>{
  for(const [i,r] of FUSIONS.entries()){
    const c=start();
    for(const action of [r.action,r.extra]){
      expect(c.fuse(i).ok).toBe(false);
      c.state.skills.push({id:'sk'+action,name:action,action,element:'Stone',modifier:'Quick',level:1,uses:0,source:'generated'});
    }
    expect(c.fuse(i).ok).toBe(true);
    expect(c.state.skills).toHaveLength(3);
    expect(c.state.skills[2]?.name).toBe(r.name);
    expect(reload(c).fuse(i).ok).toBe(false);
  }
});
it.each(['spring','altar','vein'])('resolves %s once and resets on descent',kind=>{
  let seed=1;
  while(encounter(seed)!==kind)seed++;
  const c=start(seed), max=c.derivedStats().maxHp;
  if(kind==='spring')expect(c.explore(max).ok).toBe(false);
  if(kind==='altar')expect(c.explore(Math.ceil(max*.2)).ok).toBe(false);
  const r=c.explore(80);
  if(!r.ok)throw Error(r.reason);
  const loot=c.state.world.activeGate!.loot;
  if(kind==='altar'){
    expect(loot.tomes[0]?.tier).toBe(2);
    expect(r.value.hp).toBe(80-Math.ceil(max*.2));
  }
  if(kind==='spring')expect(r.value.hp).toBe(Math.min(max,80+Math.ceil(max*.5)));
  if(kind==='vein')expect(loot.materials.silver).toBe(3);
  expect(reload(c).explore(80).ok).toBe(false);
  c.state.world.activeGate!.bossKilled=true;
  c.descend();
  expect(c.explore(80).ok).toBe(true);
});