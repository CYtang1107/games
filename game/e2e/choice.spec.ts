import { expect, test } from '@playwright/test';
import { settle, startGame, tap } from './start';

test('level-up freezes play, a card teaches a skill and home heals', async ({page})=>{
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async (url)=>{
    const game = (globalThis as any).ascentGame;
    const s = (await import(url)).session();
    const w = game.scene.getScene('world');
    w.player.hp = 50;
    s.core.state.player.level = 2;
    s.core.state.player.pendingSkills = 1;
  },'/src/game/runtime.ts');
  const state = () => page.evaluate(async (url)=>{
    const game = (globalThis as any).ascentGame;
    const s = (await import(url)).session();
    return [game.scene.isPaused('world'),s.core.state.skills.length,game.scene.getScene('world').player.hp];
  },'/src/game/runtime.ts');
  await expect.poll(state).toEqual([true,0,50]);
  await tap(page, 'Escape');
  await settle(page, 1100);
  expect(await state()).toEqual([true,0,50]);
  await tap(page, '1', 100);
  await expect.poll(async ()=>(await state()).slice(0,2)).toEqual([false,1]);
  await expect.poll(async ()=>(await state())[2]).toBeGreaterThan(50);
  expect(await page.evaluate(async url=>{
    const s=(await import(url)).session();
    return s.core.state.hotkeys[0]===s.core.state.skills[0].id &&
      s.cooldowns.remaining(s.core.state.skills[0].id,s.time)===0;
  },'/src/game/runtime.ts')).toBe(true);
  await page.reload();
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  expect((await state()).slice(0,2)).toEqual([false,1]);
});
