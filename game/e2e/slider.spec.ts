import { startGame } from './start';
import { expect,test } from '@playwright/test';
import { slideHint,TARGET } from '../src/core/gates/slider';

test('B4 slides, resets, restores and pays out once',async({page})=>{
  const url='/src/game/runtime.ts';
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async url=>{
    const s=(await import(url)).session();
    s.send({type:'GateEntered',gateId:s.core.state.world.gates[0].id});
    s.core.state.world.activeGate.floor=4;
    s.save();
  },url);
  const open=async()=>{
    await page.reload();
  await startGame(page);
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
  const board=()=>page.evaluate(async url=>(await import(url)).session().core.slideBoard() as string,url);
  async function move(){
    const before=await board(),i=slideHint(before);
    await page.mouse.click(144+i%3*108,172+Math.floor(i/3)*108);
    await expect.poll(board).not.toBe(before);
    await page.waitForTimeout(250);
  }
  await open();
  const start=await board();
  await page.screenshot({path:test.info().outputPath('slider.png')});
  await move();
  await page.mouse.click(764,418);
  expect(await board()).toBe(start);
  await move();
  const partial=await board();
  await open();
  expect(await board()).toBe(partial);
  for(let i=1;i<16;i++)await move();
  expect(await board()).toBe(TARGET);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!(globalThis as any).ascentGame.scene.getScene('dungeon').runeChest.seal.visible);
  expect(await page.evaluate(async url=>(await import(url)).session().core.state.world.activeGate.loot.materials.silver,url)).toBe(6);
  expect(errors).toEqual([]);
});