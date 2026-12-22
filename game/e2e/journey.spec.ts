import { expect,test } from '@playwright/test';
import { click, settle, startGame, tap } from './start';

test('pause stops world time and saves guide and motion preferences',async({page})=>{
  await page.goto('/');
  await startGame(page);
  await tap(page, 'Escape', 100);
  const clock=()=>page.evaluate(async url=>(await import(url)).session().time,'/src/game/runtime.ts');
  await page.waitForFunction(()=> (globalThis as any).ascentGame.scene.isPaused('world'));
  const before=await clock();
  await tap(page, 'Tab');
  await click(page, 120,320);
  await click(page, 120,352);
  await settle(page, 300);
  expect(await clock()).toBe(before);
  // Reduce motion is the Settings display choice; the guide keeps its own key.
  expect(await page.evaluate(()=>[JSON.parse(localStorage.getItem('ascent.display')??'{}').reduceMotion,localStorage.getItem('ascent.guide')])).toEqual([true,'0']);
  await tap(page, 'Escape', 100);
  await expect.poll(clock).toBeGreaterThan(before);
  await page.reload();
  await startGame(page);
  await page.waitForFunction(()=>!(globalThis as any).ascentGame.scene.getScene('ui').guide.visible);
});
