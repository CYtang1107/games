import {initialSlide,slide,slideHint,validSlide,TARGET} from '../../src/core/gates/slider';
import { expect,it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { initialBoard,goal,solver,flips,sizeFor,solved } from '../../src/core/gates/runeLock';
import { importSave,exportSave } from '../../src/core/save';

it.each([1,2,3,4,5])('B%i always starts solvable and all hints reach the goal',f=>{
  const {distance,next}=solver(f);
  for(let seed=1;seed<100;seed++){
    expect(distance[initialBoard(seed,f)]).toBe([4,5,6,8,10][f-1]);
  }
  for(let mask=0;mask<distance.length;mask++){
    if(distance[mask]!<=0)continue;
    const after=mask^flips(f,next[mask]!);
    if(distance[after]!==distance[mask]!-1)throw Error('Hint did not reduce distance');
  }
});

it('restores partial locks, resets safely, awards once and keeps loot at risk',()=>{
  let core=GameCore.newGame(72);
  expect(core.turnRune(0).ok).toBe(false);
  core.state.world.gates.push({id:'g1',rank:'E',seed:12,trial:false,spawnPointId:'a'});
  core.handle({type:'GateEntered',gateId:'g1'});
  const reload=()=>{
    const r=importSave(exportSave(core.snapshot()));
    if(!r.ok)throw Error(r.reason);
    core=new GameCore(r.value);
  };
  for(let f=1;f<=5;f++){
    if(f===4){
      const original=core.slideBoard();
      expect(core.turnRune(original.indexOf('0')).ok).toBe(false);
      core.turnRune(slideHint(original));
      const partial=core.slideBoard();
      reload();
      expect(core.slideBoard()).toBe(partial);
      core.resetRunes();
      expect(core.slideBoard()).toBe(original);
      for(let n=0;n<16;n++)expect(core.turnRune(slideHint(core.slideBoard())).ok).toBe(true);
      reload();
      core.resetRunes();
      expect(core.slideBoard()).toBe(TARGET);
    }else{
    const base=core.runeBoard();
    expect(core.turnRune(sizeFor(f)**2).ok).toBe(false);
    core.turnRune(0);
    reload();
    expect(core.runeBoard()).toBe(base^flips(f,0));
    core.resetRunes();
    expect(core.runeBoard()).toBe(base);
    for(let i=0;i<solver(f).distance[base]!;i++)
      expect(core.turnRune(solver(f).next[core.runeBoard()]!).ok).toBe(true);
    reload();
    core.resetRunes();
    expect(core.runeBoard()).toBe(goal(sizeFor(f)));
    }
    expect(core.turnRune(0).ok).toBe(false);
    const gate=core.state.world.activeGate!;
    expect(gate.loot.tomes.length).toBe(f);
    expect(gate.loot.tomes[f-1]?.tier).toBe(f>=3?2:1);
    expect(gate.loot.materials.silver).toBe(f*(f+5)/2);
    gate.bossKilled=true;
    if(f<5)core.descend();
  }
  core.handle({type:'GateFailed'});
  expect(core.state.inventory.tomes).toHaveLength(0);
});

it('preserves old 3x3 boards and completed rewards on deeper floors',()=>{
  const c=GameCore.newGame(77);
  c.state.world.gates.push({id:'g1',rank:'E',seed:12,trial:false,spawnPointId:'a'});
  c.handle({type:'GateEntered',gateId:'g1'});
  for(const floor of [3,4,5]){
    const gate=c.state.world.activeGate!;
    gate.floor=floor;
    gate.runes=goal(3)^flips(floor,2,3);
    const r=importSave(exportSave(c.snapshot()));
    if(!r.ok)throw Error(r.reason);
    const old=new GameCore(r.value);
    expect(old.turnRune(2).ok).toBe(true);
    expect(solved(old.state.world.activeGate!)).toBe(true);
    expect(old.turnRune(2).ok).toBe(false);
  }
});

it('only accepts solvable slides, with no diagonal or row wrapping moves',()=>{
  expect(validSlide('213456780')).toBe(false);
  expect(validSlide('123456770')).toBe(false);
  expect(slide(TARGET,4)).toBe(TARGET);
  expect(slide('120345678',3)).toBe('120345678');
  for(let seed=1;seed<=100;seed++){
    let board=initialSlide(seed);
    expect(validSlide(board)).toBe(true);
    for(let n=0;n<16;n++){
      expect(board).not.toBe(TARGET);
      board=slide(board,slideHint(board));
    }
    expect(board).toBe(TARGET);
  }
});
