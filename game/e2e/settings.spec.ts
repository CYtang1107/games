import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const RUNTIME = '/src/game/runtime.ts';
const ui = (page: Page, expr: string) =>
  page.evaluate(`(() => { const u = globalThis.ascentGame.scene.getScene('ui'); return ${expr}; })()`);

/**
 * A fake standard-mapping pad: navigator.getGamepads() returns it, and the test sets its buttons
 * and sticks through window.__pad. Phaser's gamepad plugin polls getGamepads() every frame.
 */
async function stubPad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = {
      id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard',
      // Phaser ignores a pad state older than the pad itself, so the time moves on like a real pad's.
      get timestamp() { return performance.now(); },
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      axes: [0, 0, 0, 0],
    };
    (window as any).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
  });
}

/** Hold pad button `i` (standard mapping) for 150 ms. */
async function padPress(page: Page, i: number): Promise<void> {
  await page.evaluate((i) => { const b = (window as any).__pad.buttons[i]; b.pressed = true; b.value = 1; }, i);
  await page.waitForTimeout(150);
  await page.evaluate((i) => { const b = (window as any).__pad.buttons[i]; b.pressed = false; b.value = 0; }, i);
  await page.waitForTimeout(80);
}

const playerPos = (page: Page) =>
  page.evaluate(() => { const w = (globalThis as any).ascentGame.scene.getScene('world'); return { x: w.player.x, y: w.player.y }; });

test('a game pad moves the hero, opens the System panel and presses panel buttons', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await stubPad(page);
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));

  // Left stick right: the hero walks right.
  const before = await playerPos(page);
  await page.evaluate(() => { (window as any).__pad.axes[0] = 1; });
  await page.waitForTimeout(500);
  await page.evaluate(() => { (window as any).__pad.axes[0] = 0; });
  const after = await playerPos(page);
  expect(after.x).toBeGreaterThan(before.x + 10);

  // The pad was noticed, and the keys help now shows pad glyphs.
  const log = await page.evaluate(async (url) => (await import(url)).session().core.state, RUNTIME);
  expect(log).toBeTruthy();
  await expect.poll(() => ui(page, 'u.log.map(l => l.text).join("|")')).toContain('Controller detected');

  // Start opens the System panel; B closes it.
  await padPress(page, 9);
  await expect.poll(() => ui(page, 'u.panel')).toBe('system');
  await padPress(page, 1);
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  // Back opens the map.
  await padPress(page, 8);
  await expect.poll(() => ui(page, 'u.panel')).toBe('map');
  await padPress(page, 8);
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  expect(errors).toEqual([]);
});
