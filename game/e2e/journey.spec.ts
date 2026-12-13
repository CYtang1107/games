import { expect,test } from '@playwright/test';
import { startGame } from './start';

test('pause stops world time and saves guide and motion preferences',async({page})=>{
  await page.goto('/');
  await startGame(page);
  await page.keyboard.press('Escape',{delay:100});
  const clock=()=>page.evaluate(async url=>(await import(url)).session().time,'/src/game/runtime.ts');
  await page.waitForFunction(()=> (globalThis as any).ascentGame.scene.isPaused('world'));
  const before=await clock();
  await page.keyboard.press('Tab');
  await page.mouse.click(120,320);
  await page.mouse.click(120,352);
  await page.waitForTimeout(300);
  expect(await clock()).toBe(before);
  expect(await page.evaluate(()=>[localStorage.getItem('ascent.calm'),localStorage.getItem('ascent.guide')])).toEqual(['1','0']);
  await page.keyboard.press('Escape',{delay:100});
  await expect.poll(clock).toBeGreaterThan(before);
  await page.reload();
  await startGame(page);
  await page.waitForFunction(()=>!(globalThis as any).ascentGame.scene.getScene('ui').guide.visible);
});
