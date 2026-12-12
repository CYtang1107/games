import { startGame } from './start';
import { expect, test } from '@playwright/test';

test('melee trails animate and clean up after each weapon', async ({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  for(const kind of ['none','sword','axe','dagger','spear','hammer']) {
    const created = await page.evaluate(kind=>{
      const w=(globalThis as any).ascentGame.scene.getScene('world');
      w.weapons.kind=kind;
      w.weapons.tapEffect(w.player,{x:1,y:0});
      return w.children.list.some((el:any)=>el.depth===6.2);
    },kind);
    expect(created).toBe(true);
    await page.waitForFunction(()=>!(globalThis as any).ascentGame.scene.getScene('world').children.list.some((el:any)=>el.depth===6.2));
  }
  expect(errors).toEqual([]);
});
