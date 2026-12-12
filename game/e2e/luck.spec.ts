import { expect, test } from '@playwright/test';
import { startGame } from './start';

const RUNTIME = '/src/game/runtime.ts';

test('Luck takes a stat point and raises the Lucky Draw odds', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  await page.evaluate(async (url) => { (await import(url)).session().core.state.player.statPoints = 2; }, RUNTIME);
  const panelTexts = () => page.evaluate(() => ((globalThis as any).ascentGame.scene.getScene('ui').panelLayer.list as any[])
    .filter((o) => o.type === 'Text').map((o) => o.text as string));

  // The Status tab lists Luck with a [+] in its row (the fifth stat row, y = 104).
  await page.keyboard.press('i', { delay: 120 });
  await expect.poll(panelTexts).toContain('Luck');
  await page.mouse.click(140 * 2 + 6, 104 * 2 + 6);
  const luk = () => page.evaluate(async (url) => (await import(url)).session().core.state.player.stats.luk as number, RUNTIME);
  await expect.poll(luk).toBe(1);
  for (const word of ['幸运', '運']) {
    await page.evaluate(() => { const u = (globalThis as any).ascentGame.scene.getScene('ui'); u.cycleLang(); u.drawPanel(); });
    await expect.poll(panelTexts).toContain(word);
  }
  await page.evaluate(() => { const u = (globalThis as any).ascentGame.scene.getScene('ui'); u.cycleLang(); });
  await page.keyboard.press('Escape', { delay: 120 });

  // At the altar the odds are the player's own: with a lot of Luck, Legendary is well above 1%.
  await page.evaluate(async (url) => { (await import(url)).session().core.state.player.stats.luk = 60; }, RUNTIME);
  await page.evaluate(() => { (globalThis as any).ascentGame.scene.getScene('world').player.setPosition(40, 457); });
  await page.waitForTimeout(250);
  await page.keyboard.press('e', { delay: 120 });
  const legendary = await page.evaluate(async (url) => (await import(url)).session().core.drawOdds().legendary as number, RUNTIME);
  expect(legendary).toBeGreaterThan(4);
  await expect.poll(panelTexts).toContain(legendary.toFixed(1) + '%');
  expect(await panelTexts()).not.toContain('1%');
  expect(errors).toEqual([]);
});
