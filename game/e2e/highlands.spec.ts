import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const url = '/src/game/runtime.ts';
const shots: string | undefined = (globalThis as any).process?.env?.HIGHLANDS_SHOTS;

const texts = (page: Page) => page.evaluate(() => {
  const ui = (globalThis as any).ascentGame.scene.getScene('ui');
  const out: string[] = [];
  const walk = (o: any) => { if (o.type === 'Text' && o.visible) out.push(o.text); o.list?.forEach(walk); };
  ui.children.list.forEach(walk);
  return out.join('\n');
});

const world = (page: Page) => page.evaluate(async (url) => {
  const w = (globalThis as any).ascentGame.scene.getScene('world');
  const st = (await import(url)).session().core.state;
  return {
    region: st.world.region as string, visited: st.world.visited as string[], scene: w.region?.id as string,
    tile: { x: Math.floor(w.player.x / 16), y: Math.floor(w.player.y / 16) },
  };
}, url);

/** Put the player on a tile, safe from monsters, with the world ready. */
async function standAt(page: Page, x: number, y: number): Promise<void> {
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    const w = g?.scene.getScene('world');
    return g.scene.isActive('world') && w?.ready && w.player?.body && !w.travelling;
  });
  await page.evaluate(([x, y]) => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.grantInvuln(0, 9_999_999);
    w.player.setPosition((x + 0.5) * 16, (y + 0.5) * 16);
    w.player.setVelocity(0, 0);
  }, [x, y]);
}

async function walk(page: Page, key: string, ms: number): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

test('the road east: sealed below rank C, then the Highlands, a shrine, a reload and the way home', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  expect((await world(page)).region).toBe('home');

  // 1. Below rank C the barrier turns the player back.
  await standAt(page, 44, 16);
  await walk(page, 'd', 1200);
  await expect.poll(() => texts(page)).toContain('The road east is sealed. Reach rank C.');
  let w = await world(page);
  expect(w.region).toBe('home');
  expect(w.tile.x).toBe(46);
  if (shots) {
    await page.keyboard.press('h', { delay: 80 }); // hide the key list that covers the right edge
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/highlands-sealed-road.png` });
  }

  // 2. The test hook: rank C (on a class path already, so the path choice does not open). Walking east now
  // loads the Highlands, and the HUD says so.
  await page.evaluate(async (url) => {
    const p = (await import(url)).session().core.state.player;
    p.rank = 'C';
    p.calling = 'warden';
  }, url);
  await standAt(page, 44, 16);
  await walk(page, 'd', 1200);
  await expect.poll(async () => (await world(page)).scene, { timeout: 10_000 }).toBe('ash');
  w = await world(page);
  expect(w.region).toBe('ash');
  expect(w.visited).toEqual(['home', 'ash']);
  await expect.poll(() => texts(page)).toContain('Ashen Highlands');
  await expect.poll(() => texts(page)).toContain('Emberfall keeps the road. Few hunters climb this far.');
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').status.text)).toContain('Ashen Highlands');

  // 3. Attune the Emberfall shrine.
  await standAt(page, 13, 24);
  await expect.poll(() => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').hud().prompt))
    .toContain('Emberfall');
  await page.keyboard.press('e', { delay: 120 });
  await expect.poll(() => page.evaluate(async (url) => (await import(url)).session().core.state.world.shrines, url))
    .toContain('ash:emberfall');
  if (shots) {
    await standAt(page, 14, 22);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${shots}/highlands-emberfall.png` });
  }

  // 5. Reload: the player is still in the Highlands.
  await page.evaluate(async (url) => (await import(url)).session().save(), url);
  await page.reload();
  await startGame(page);
  await expect.poll(async () => (await world(page)).scene).toBe('ash');
  expect((await world(page)).region).toBe('ash');

  // 4. West through the gap: back on the home road.
  await standAt(page, 2, 16);
  await walk(page, 'a', 1200);
  await expect.poll(async () => (await world(page)).scene, { timeout: 10_000 }).toBe('home');
  w = await world(page);
  expect(w.region).toBe('home');
  expect(w.tile.x).toBeGreaterThan(40);
  await page.evaluate(async (url) => (await import(url)).session().save(), url);
  await page.reload();
  await startGame(page);
  await expect.poll(async () => (await world(page)).scene).toBe('home');

  expect(errors).toEqual([]);
});
