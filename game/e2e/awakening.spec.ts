import { startGame } from './start';
import { expect,test } from '@playwright/test';

test('fusion, soul hotkey, and encounter survive reload',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  const url='/src/game/runtime.ts';
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async url=>{
    const s=(await import(url)).session();
    s.core.state.souls=[1,2];
    for(const action of ['Dash','Burst'])s.core.state.skills.push({id:'sk'+action,name:action,action,element:'Stone',modifier:'Quick',level:1,uses:0,source:'generated'});
  },url);
  await page.keyboard.press('Tab');
  const tab=async (name:string)=>page.evaluate(name=>(globalThis as any).ascentGame.scene.getScene('ui').showSystemTab(name),name);
  await tab('fusion');
  await page.screenshot({path:test.info().outputPath('fusion.png')});
  await page.mouse.click(790,150);
  await tab('souls');
  await page.screenshot({path:test.info().outputPath('souls.png')});
  await page.mouse.click(790,150);
  await page.keyboard.press('Escape');
  await page.keyboard.press('r',{delay:100});
  await page.keyboard.press('1',{delay:100});
  await expect.poll(()=>page.evaluate(async url=>{
    const s=(await import(url)).session();
    return [s.core.state.equippedSoul,s.core.state.skills[2]?.name,s.cooldowns.ready('soul',s.time),s.cooldowns.ready(s.core.state.hotkeys[0],s.time)];
  },url)).toEqual([1,'Glacial Step',false,false]);
  await page.evaluate(async url=>{
    const s=(await import(url)).session();
    (globalThis as any).ascentGame.scene.getScene('world').enterGate(s.core.state.world.gates[0].id,false);
  },url);
  const dungeon=()=>page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('dungeon')?.ready);
  await dungeon();
  await page.evaluate(()=>{
    const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.hp=90;
    d.player.grantInvuln(0,999999);
    d.player.setPosition(d.discovery.x*16+8,d.discovery.y*16+8);
  });
  await page.waitForTimeout(200);
  await page.keyboard.press('e',{delay:100});
  await page.waitForFunction(()=>!(globalThis as any).ascentGame.scene.getScene('dungeon').discovery);
  await page.reload();
  await startGame(page);
  await dungeon();
  expect(await page.evaluate(async url=>{
    const s=(await import(url)).session();
    return [s.core.state.equippedSoul,s.core.state.skills[2].name,s.core.state.world.activeGate.eventUsed,!!(globalThis as any).ascentGame.scene.getScene('dungeon').discovery];
  },url)).toEqual([1,'Glacial Step',true,false]);
  expect(errors).toEqual([]);
});