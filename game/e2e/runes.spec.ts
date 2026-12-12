import { startGame } from './start';
import {expect,test} from '@playwright/test';
import {solver,goal} from '../src/core/gates/runeLock';

test('rune chest pauses the dungeon, remembers moves and opens once',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  const url='/src/game/runtime.ts';
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async url=>{
    const s=(await import(url)).session();
    (globalThis as any).ascentGame.scene.getScene('world').enterGate(s.core.state.world.gates[0].id,false);
  },url);
  const open=async()=>{
    await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('dungeon')?.ready);
    await page.evaluate(()=>{
      const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
      d.player.setPosition(d.runeChest.x*16+8,d.runeChest.y*16+8);
      d.player.grantInvuln(0,999999);
    });
    await page.waitForTimeout(200);
    await page.keyboard.press('e',{delay:100});
    await page.waitForFunction(()=>(globalThis as any).ascentGame.scene.isPaused('dungeon'));
  };
  const board=()=>page.evaluate(async url=>(await import(url)).session().core.runeBoard() as number,url);
  const tap=async(i:number)=>page.mouse.click(144+i%3*108,172+Math.floor(i/3)*108);
  await open();
  const start=await board(), first=solver(1).next[start]!;
  await page.mouse.click(556,418);
  await page.waitForTimeout(120);
  await page.screenshot({path:test.info().outputPath('runes.png')});
  await tap(first);
  expect(await board()).not.toBe(start);
  await page.mouse.click(764,418);
  expect(await board()).toBe(start);
  await tap(first);
  const partial=await board();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!(globalThis as any).ascentGame.scene.isPaused('dungeon'));
  await page.reload();
  await startGame(page);
  await open();
  expect(await board()).toBe(partial);
  for(let i=0;i<3;i++)await tap(solver(1).next[await board()]!);
  expect(await board()).toBe(goal(3));
  await tap(first);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!(globalThis as any).ascentGame.scene.getScene('dungeon').runeChest.seal.visible);
  expect(await page.evaluate(async url=>(await import(url)).session().core.state.world.activeGate.loot.materials.silver,url)).toBe(3);
  expect(errors).toEqual([]);
});
