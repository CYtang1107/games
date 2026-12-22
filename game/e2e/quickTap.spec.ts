import { expect, test, type Page } from '@playwright/test';
import { settle, startGame } from './start';

// A key that goes down and up again before the next frame still counts as pressed. Phaser's JustDown
// forgets such a tap, so on a slow machine a quick E, roll or skill key used to do nothing.

const CODES = { e: 69, k: 75, space: 32 } as const;

/** Press and release a key between two frames; `then` runs right after, before the game's next frame. */
const quickTap = (page: Page, key: keyof typeof CODES, then = '') => page.evaluate(([code, then]) => {
  for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { keyCode: code as number, bubbles: true } as KeyboardEventInit));
  if (then) new Function(then as string)();
}, [CODES[key], then] as const);

const panel = (page: Page) => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').panel as string);

async function atAnvil(page: Page): Promise<void> {
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.grantInvuln(0, 999_999);
    w.player.setPosition(w.map.anvil.x * 16 + 8, w.map.anvil.y * 16 + 24);
    w.player.facing.set(0, -1);
  });
  await settle(page);
}

test('a quick tap on E opens the anvil', async ({ page }) => {
  await atAnvil(page);
  await quickTap(page, 'e');
  await expect.poll(() => panel(page)).toBe('anvil');
});

test('a quick tap on K rolls', async ({ page }) => {
  await atAnvil(page);
  const readyAt = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').player.dodgeReadyAt as number);
  const before = await readyAt();
  await quickTap(page, 'k');
  await expect.poll(readyAt).toBeGreaterThan(before);
});

test('a quick tap on Space casts the fishing line', async ({ page }) => {
  await atAnvil(page);
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    for (let y = 1; y < w.map.height - 1; y++) {
      const x = w.map.tiles[y].findIndex((k: string, i: number) => k === 'water' && w.map.tiles[y][i - 1] === 'grass');
      if (x > 0) { w.player.setPosition(x * 16 - 8, y * 16 + 8); w.player.facing.set(1, 0); return; }
    }
    throw Error('no bank');
  });
  await settle(page);
  await quickTap(page, 'e');
  const stage = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('fishing')?.sim?.stage as string | undefined);
  await expect.poll(stage).toBe('ready');
  await quickTap(page, 'space');
  await expect.poll(stage).not.toBe('ready');
});

test('a tap right before a pause does not act after it', async ({ page }) => {
  await atAnvil(page);
  await quickTap(page, 'e', "ascentGame.scene.getScene('ui').toggle('pause')");
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isPaused('world'));
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').toggle('pause'));
  await page.waitForFunction(() => !(globalThis as any).ascentGame.scene.isPaused('world'));
  await settle(page);
  expect(await panel(page)).toBe('none');
});
