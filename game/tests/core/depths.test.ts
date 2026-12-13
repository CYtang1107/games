import { expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { FLOOR_COUNT, rarityIndex } from '../../src/core/types';
import { exportSave, importSave } from '../../src/core/save';

it('keeps a path for one floor, persists it and pays the final wager from the vault',()=>{
  const c=enter(),before=c.derivedStats();
  const kill=()=>c.handle({type:'Kill',monsterId:'slime_king',firstStrike:false,lowHp:false,sinceLastKillMs:10000});
  expect(c.descend('storm').ok).toBe(false);
  kill();
  expect(c.descend('haven').ok).toBe(true);
  expect(c.derivedStats().defense).toBe(before.defense+4);
  kill();
  c.descend('storm');
  expect(c.derivedStats().defense).toBe(before.defense);
  expect(c.derivedStats().chainHit).toBe(before.chainHit+1);
  const copy=importSave(exportSave(c.snapshot()));
  if(!copy.ok)throw Error(copy.reason);
  expect(copy.value.world.activeGate?.path).toBe('storm');
  kill();
  for(const floor of [4,5]){
    c.descend('wager');
    expect(c.derivedStats().chainHit).toBe(before.chainHit);
    kill();
    expect(c.openChest('vault').ok).toBe(true);
    const chest=c.state.world.activeGate!.loot.gear.at(-1)!;
    expect(rarityIndex(chest.rarity)).toBeGreaterThanOrEqual(floor===5?4:3);
  }
});

function enter() {
  const core = GameCore.newGame(678);
  core.state.nextId=2; // g1 is already reserved for this fixture's gate.
  core.state.world.gates.push({id:'g1', seed:44, rank:'E', trial:false, spawnPointId:'a'});
  core.handle({type:'GateEntered',gateId:'g1'});
  return core;
}

it('preserves original gates, locks chests and enforces increasing rarity floors',()=>{
  const core=enter();
  const seeds=new Set<number>();
  for (let n=1;n<=FLOOR_COUNT;n++) {
    const d=core.dungeonFor('g1');
    if (!d.ok) throw Error(d.reason);
    seeds.add(d.value.seed);
    if (n===1) expect(d.value.seed).toBe(44);
    expect(core.descend().ok).toBe(false);
    expect(core.openChest('vault').ok).toBe(false);
    expect(core.openChest('cache').ok).toBe(true);
    expect(core.openChest('cache').ok).toBe(false);
    core.handle({type:'Kill',monsterId:'slime_king',firstStrike:false,lowHp:false,sinceLastKillMs:10000});
    expect(core.openChest('vault').ok).toBe(true);
    const loot=core.state.world.activeGate!.loot.gear;
    expect(rarityIndex(loot[loot.length-1]!.rarity)).toBeGreaterThanOrEqual(n===5?3:n>=3?2:1);
    expect(core.openChest('vault').ok).toBe(false);
    expect(core.descend().ok).toBe(n<FLOOR_COUNT);
  }
  expect(seeds.size).toBe(FLOOR_COUNT);
  expect(core.state.inventory.gear).toHaveLength(0);
  core.handle({type:'GateFailed'});
  expect(core.state.inventory.gear).toHaveLength(0);
});

it('saves cache ownership with the loot and banks it on early return',()=>{
  const core=enter();
  core.openChest('cache');
  const saved=importSave(exportSave(core.snapshot()));
  if(!saved.ok) throw Error(saved.reason);
  const next=new GameCore(saved.value);
  expect(next.openChest('cache').ok).toBe(false);
  const materials={...next.state.world.activeGate!.loot.materials};
  next.handle({type:'GateLeft'});
  expect(next.state.inventory.materials).toMatchObject(materials);
});
