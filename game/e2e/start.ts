import type { Page } from '@playwright/test';

/**
 * The game opens on the title screen. Wait for its menu (with no Claude host the account check
 * gives up after about 2 s), press Enter (Continue, or New game when there is no save) the way
 * a person would, holding the key 120 ms, and wait until play has started.
 */
export async function startGame(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    return !!g && g.scene.isActive('title') && g.scene.getScene('title').phase === 'ready';
  }, undefined, { timeout: 20_000 });
  await page.keyboard.down('Enter');
  await page.waitForTimeout(120);
  await page.keyboard.up('Enter');
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    return g.scene.isActive('world') || g.scene.isActive('dungeon') || g.scene.isActive('intro');
  }, undefined, { timeout: 15_000 });
  // A new game opens on the story intro: skip it with Esc, as a player who has seen it would.
  if (await page.evaluate(() => (globalThis as any).ascentGame.scene.isActive('intro'))) await skipIntro(page);
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    return g.scene.isActive('world') || g.scene.isActive('dungeon');
  }, undefined, { timeout: 15_000 });
}

/** Press Esc on the story intro and wait for the world. */
export async function skipIntro(page: Page): Promise<void> {
  await page.keyboard.down('Escape');
  await page.waitForTimeout(60);
  await page.keyboard.up('Escape');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('world'), undefined, { timeout: 15_000 });
}
