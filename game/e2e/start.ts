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
    return g.scene.isActive('world') || g.scene.isActive('dungeon');
  }, undefined, { timeout: 15_000 });
}
