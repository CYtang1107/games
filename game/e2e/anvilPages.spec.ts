import { expect,test } from '@playwright/test';
import { click, settle, startGame, tap } from './start';

test('page through the anvil and keep locked gear during batch salvage',async({page})=>{
  const url='/src/game/runtime.ts';
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async url=>{
    const core=(await import(url)).session().core;
    core.state.loot.essence=1000;
    for(let i=0;i<11;i++){
      core.buyEquipment('iron_sword');
      core.buyTome('keen');
    }
    const w=(globalThis as any).ascentGame.scene.getScene('world');
    w.player.setPosition(w.map.anvil.x*16+8,w.map.anvil.y*16+24);
    w.player.facing.set(0,-1);
  },url);
  await settle(page, 250);
  await tap(page, 'e', 120);
  const tab=async(id:string)=>page.evaluate(id=>{
    const ui=(globalThis as any).ascentGame.scene.getScene('ui');
    ui.anvilTab=id;
    ui.drawPanel();
  },id);
  const press=(x:number,y:number)=>click(page,x*2,y*2);
  await tab('tomes');
  await press(138,197);
  await press(51,76);
  await press(351,197);
  expect(await page.evaluate(()=>{
    const ui=(globalThis as any).ascentGame.scene.getScene('ui');
    return [ui.bookPage,ui.targetPage,!!ui.selectedTome];
  })).toEqual([1,1,true]);
  await tab('upgrade');
  await press(314,222);
  await press(116,222);
  await press(329,160);
  const gear=await page.evaluate(async url=>(await import(url)).session().core.state.inventory.gear,url);
  expect(gear).toHaveLength(1);
  expect(gear[0].locked).toBe(true);
});
