import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const url = '/src/game/runtime.ts';
const shots: string | undefined = (globalThis as any).process?.env?.COAST_SHOTS;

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

const setRank = (page: Page, rank: string) => page.evaluate(async ([url, rank]) => {
  const p = (await import(url)).session().core.state.player;
  p.rank = rank;
  p.calling = 'warden'; // on a class path already, so the path choice does not open
}, [url, rank] as const);

test('the road to the coast: sealed below rank A, then the Sunken Coast, a shrine and the way back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);

  // Rank B: the road east is open, so walk into the Highlands first.
  await setRank(page, 'B');
  await standAt(page, 44, 16);
  await walk(page, 'd', 1200);
  await expect.poll(async () => (await world(page)).scene, { timeout: 10_000 }).toBe('ash');

  // 1. Below rank A the barrier on the Highlands' east road turns the player back.
  await standAt(page, 44, 17);
  await walk(page, 'd', 1200);
  await expect.poll(() => texts(page)).toContain('The road to the coast is sealed. Reach rank A.');
  let w = await world(page);
  expect(w.region).toBe('ash');
  expect(w.tile.x).toBe(46);
  if (shots) {
    await page.keyboard.press('h', { delay: 80 }); // hide the key list that covers the right edge
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/coast-sealed-road.png` });
    await page.keyboard.press('h', { delay: 80 });
  }

  // 2. The test hook: rank A. Walking east now loads the coast, and the HUD says so.
  await setRank(page, 'A');
  await standAt(page, 44, 17);
  await walk(page, 'd', 1200);
  await expect.poll(async () => (await world(page)).scene, { timeout: 10_000 }).toBe('coast');
  w = await world(page);
  expect(w.region).toBe('coast');
  expect(w.visited).toEqual(['home', 'ash', 'coast']);
  await expect.poll(() => texts(page)).toContain('Saltmere keeps the old light. The tide brings worse than fish.');
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').status.text)).toContain('Sunken Coast');
  await expect.poll(() => page.evaluate(async (url) => (await import(url)).session().core.state.achievements?.tidewalker, url))
    .toBeTruthy();

  // 3. Attune the Saltmere shrine.
  await standAt(page, 13, 24);
  await expect.poll(() => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').hud().prompt))
    .toContain('Saltmere');
  await page.keyboard.press('e', { delay: 120 });
  await expect.poll(() => page.evaluate(async (url) => (await import(url)).session().core.state.world.shrines, url))
    .toContain('coast:saltmere');
  if (shots) {
    await page.keyboard.press('h', { delay: 80 });
    await standAt(page, 12, 22);
    await page.waitForTimeout(4500); // let the achievement toasts pass
    await page.screenshot({ path: `${shots}/coast-saltmere.png` });
    await standAt(page, 25, 8);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${shots}/coast-reef.png` });
    await page.keyboard.press('h', { delay: 80 });
  }

  // 4. West through the gap: back on the Highlands' east road.
  await standAt(page, 2, 16);
  await walk(page, 'a', 1200);
  await expect.poll(async () => (await world(page)).scene, { timeout: 10_000 }).toBe('ash');
  w = await world(page);
  expect(w.region).toBe('ash');
  expect(w.tile.x).toBeGreaterThan(40);
  await expect.poll(() => texts(page)).toContain('You climb back up the road into the Highlands.');

  expect(errors).toEqual([]);
});
