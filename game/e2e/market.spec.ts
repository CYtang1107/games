import { expect, test } from '@playwright/test';
import { startGame } from './start';

test('anvil shop and prayer persist across reloads', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const wait = () => page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  const read = () => page.evaluate(async (url) => {
    const {inventory, loot, equipped} = (await import(url)).session().core.state;
    return { count: inventory.gear.length, first: inventory.gear[1]?.id,
      worn: Object.values(equipped), essence: loot.essence, prayed: loot.prayed };
  }, '/src/game/runtime.ts');
  await page.goto('/');
  await startGame(page);
  await wait();
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    const {x,y} = w.map.anvil;
    w.player.setPosition(16*x+8,16*y+24);
    w.player.facing.set(0,-1);
  });
  await page.waitForTimeout(250);
  await page.keyboard.press('e',{delay:120});
  const click = async (x:number,y:number) => {
    await page.mouse.click(x*2,y*2);
    await page.waitForTimeout(160);
  };
  await page.evaluate(async (url) => {
    (await import(url)).session().core.state.inventory.materials.copper=8;
  }, '/src/game/runtime.ts');
  await click(70,83);
  expect((await read()).count).toBe(0);
  await click(354,193);
  expect((await read()).count).toBe(1);
  await page.keyboard.press('Escape',{delay:120});
  await page.evaluate(() => {
    (globalThis as any).ascentGame.scene.getScene('world').player.setPosition(40,457);
  });
  await page.waitForTimeout(250);
  await page.keyboard.press('e',{delay:120});
  await click(134,195);
  const gift = await read();
  expect(gift.count).toBe(2);
  expect(gift.prayed).toBe(true);
  const revealed = () => page.waitForFunction(() => !(globalThis as any).ascentGame.scene.getScene('ui').market.reveal);
  await revealed();
  await click(350,195);
  expect((await read()).worn).toContain(gift.first);
  await click(134,195);
  expect((await read()).count).toBe(2);
  await page.evaluate(async (url) => {
    (await import(url)).session().core.state.loot.essence=12;
  }, '/src/game/runtime.ts');
  await click(134,195);
  await click(134,195);
  expect(await read()).toMatchObject({count:3,essence:9});
  await page.keyboard.press('Escape',{delay:120});
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.setPosition(104,376);
    w.player.facing.set(0,-1);
  });
  await page.waitForTimeout(250);
  await page.keyboard.press('e',{delay:120});
  await click(149,47);
  await click(109,89);
  await click(350,189);
  expect(await read()).toMatchObject({count:4,essence:0});
  await page.reload();
  await startGame(page);
  await wait();
  expect(await read()).toMatchObject({count:4,essence:0,prayed:true});
  expect(errors).toEqual([]);
});
