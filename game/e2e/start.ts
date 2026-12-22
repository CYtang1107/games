import type { Page } from '@playwright/test';

/** E2E_FRAME_MS=150 draws a frame only every 150 ms, like a busy machine, to bring out timing mistakes in a test. */
const FRAME_MS = Number((globalThis as any).process?.env?.E2E_FRAME_MS ?? 0);

function slowFrames(ms: number): void {
  const w = window as any;
  if (w.__slowFrames) return;
  w.__slowFrames = true;
  w.requestAnimationFrame = (step: FrameRequestCallback) => window.setTimeout(() => step(performance.now()), ms);
  w.cancelAnimationFrame = (id: number) => window.clearTimeout(id);
}

/**
 * Wait for the game, not the clock on the wall: at least `ms` of the game's own time and three frames.
 * On a busy machine frames are slow and the game's time falls behind, so a plain waitForTimeout ends too soon.
 */
export function settle(page: Page, ms = 0): Promise<void> {
  return page.evaluate((ms) => new Promise<void>((done) => {
    const { events } = (globalThis as any).ascentGame;
    const start = performance.now();
    let frames = 0;
    let played = 0;
    const step = (_time: number, delta: number) => {
      frames++;
      played += delta;
      if (frames < 3 || played < ms || performance.now() - start < ms) return;
      events.off('poststep', step);
      done();
    };
    events.on('poststep', step);
  }), ms);
}

/** Hold a key for `ms` of game time, let it go, and let the game act on it. */
export async function tap(page: Page, key: string, ms = 60): Promise<void> {
  await page.keyboard.down(key);
  await settle(page, ms);
  await page.keyboard.up(key);
  await settle(page);
}

/**
 * Click a point of the 960 x 540 page and let the game act on it and redraw. It waits first too: a button
 * drawn just now takes clicks only from the next frame on.
 */
export async function click(page: Page, x: number, y: number): Promise<void> {
  await settle(page);
  await page.mouse.click(x, y);
  await settle(page);
}

/**
 * The game opens on the title screen. Wait for its menu (with no Claude host the account check
 * gives up after about 2 s), press Enter (Continue, or New game when there is no save) the way
 * a person would, holding the key 120 ms, and wait until play has started.
 */
export async function startGame(page: Page): Promise<void> {
  if (FRAME_MS > 0) {
    await page.evaluate(slowFrames, FRAME_MS);
    await page.addInitScript(slowFrames, FRAME_MS); // and after a reload
  }
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    return !!g && g.scene.isActive('title') && g.scene.getScene('title').phase === 'ready';
  }, undefined, { timeout: 20_000 });
  await tap(page, 'Enter', 120);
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
  await tap(page, 'Escape');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('world'), undefined, { timeout: 15_000 });
}
