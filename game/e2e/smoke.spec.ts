import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

// Dev builds expose the running Phaser game as globalThis.ascentGame (see src/main.ts),
// and Vite serves source modules, so the test can read the live session too.
const inWorld = (page: Page, expr: string) =>
  page.evaluate(`(() => { const w = globalThis.ascentGame.scene.getScene('world'); return ${expr}; })()`);

const RUNTIME = '/src/game/runtime.ts';

/**
 * A key press held for 120 ms, like a real one. A zero-length synthetic press is now and then
 * dropped by the game's input handling, which made this test flaky.
 */
async function tapKey(page: import('@playwright/test').Page, key: string): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(120);
  await page.keyboard.up(key);
}

test('first minute: move, open the System panel, enter a gate, reload back into it', async ({ page }) => {
  const tap = (key: string) => tapKey(page, key);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const failed: string[] = [];
  page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });

  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  await page.locator('canvas').click();

  // The world camera starts at 1.5x; - and = step it.
  const zoom = () => inWorld(page, 'w.cameras.main.zoom');
  await expect.poll(zoom).toBe(1.5);
  await tap('Minus');
  await expect.poll(zoom).toBe(1);
  await tap('Equal');
  await tap('Equal');
  await expect.poll(zoom).toBe(2);
  await tap('Minus');
  await expect.poll(zoom).toBe(1.5);

  // The controls list shows at the side; H hides and shows it.
  const keysShown = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').keysText.visible as boolean);
  await expect.poll(keysShown).toBe(true);
  await tap('h');
  await expect.poll(keysShown).toBe(false);
  await tap('h');
  await expect.poll(keysShown).toBe(true);

  // The clock shows under the minimap.
  const clock = await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').clock.text as string);
  expect(clock).toMatch(/^Day \d+ \u00b7 \d\d:\d\d$/);

  // Languages: one switch makes the HUD Chinese, two more bring English back.
  const ui = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').status.text as string);
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').cycleLang());
  await expect.poll(ui).toContain('等级');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('zh-CN');
  await page.evaluate(() => { const u = (globalThis as any).ascentGame.scene.getScene('ui'); u.cycleLang(); u.cycleLang(); });
  await expect.poll(ui).toContain('Lv ');
  expect(await page.evaluate(() => localStorage.getItem('ascent.lang'))).toBe('en');

  // N mutes (remembered in the browser) and N again unmutes.
  const muted = () => page.evaluate(() => JSON.parse(localStorage.getItem('ascent.audio') ?? '{}').muted as boolean | undefined);
  await tap('n');
  await expect.poll(muted).toBe(true);
  await tap('n');
  await expect.poll(muted).toBe(false);

  // Holding Q raises the guard; letting go lowers it.
  await page.keyboard.down('q');
  await expect.poll(() => inWorld(page, 'w.player.guardSince !== null')).toBe(true);
  await page.keyboard.up('q');
  await expect.poll(() => inWorld(page, 'w.player.guardSince === null')).toBe(true);

  // The Kenney sheets loaded and the composed tile strip exists.
  expect(await inWorld(page, "['town', 'dungeon', 'art'].every((k) => w.textures.exists(k))")).toBe(true);

  const x0 = (await inWorld(page, 'w.player.x')) as number;
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('d');
  expect((await inWorld(page, 'w.player.x')) as number).toBeGreaterThan(x0 + 20);

  await tap('Tab');
  expect(await inWorld(page, 'w.uiOpen')).toBe(true);
  await tap('Escape');
  expect(await inWorld(page, 'w.uiOpen')).toBe(false);

  await tap('m');
  expect(await inWorld(page, 'w.uiOpen')).toBe(true);
  await tap('Escape');
  expect(await inWorld(page, 'w.uiOpen')).toBe(false);

  // Craft a bow and arrows, equip the bow from the Gear tab's bag, and shoot one arrow.
  const bow = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    const core = rt.session().core;
    core.state.inventory.materials.copper = 10;
    const made = core.craft('copper_bow');
    core.craft('arrows');
    return { id: made.value.id as string, index: core.state.inventory.gear.findIndex((g: { id: string }) => g.id === made.value.id) as number };
  }, RUNTIME);
  await tap('Tab');
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').showSystemTab('gear'));
  const canvas = (await page.locator('canvas').boundingBox())!;
  const k = canvas.width / 480; // the game is 480 x 270, scaled to fit
  const cell = { x: 160 + (bow.index % 8) * 24 + 10, y: 52 + Math.floor(bow.index / 8) * 24 + 10 };
  await page.mouse.click(canvas.x + cell.x * k, canvas.y + cell.y * k);
  const equipped = () => page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.equipped.weapon as string | null;
  }, RUNTIME);
  await expect.poll(equipped).toBe(bow.id);
  await tap('Escape');
  expect(await inWorld(page, 'w.uiOpen')).toBe(false);
  const arrows = () => page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.inventory.materials.arrow as number;
  }, RUNTIME);
  expect(await arrows()).toBe(20);
  await page.waitForTimeout(600); // past the attack cooldown
  await tap(' ');
  await expect.poll(arrows).toBe(19);

  // A fresh game opens today's gates. Stand on the first one and enter it.
  const gateId = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    const s = rt.session();
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    const g = s.core.state.world.gates[0];
    const sp = w.map.gateSpawns.find((p: { id: string }) => p.id === g.spawnPointId);
    w.player.setPosition((sp.x + 0.5) * 16, (sp.y + 0.5) * 16);
    return g.id as string;
  }, RUNTIME);
  await page.waitForTimeout(150);
  // Phaser polls keys once per frame, so hold E across a few frames instead of a zero-length press.
  await page.keyboard.down('e');
  await page.waitForTimeout(120);
  await page.keyboard.up('e');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('dungeon'));
  // Standing in the entrance room reveals it on the map.
  await page.waitForFunction(() => ((globalThis as any).ascentGame.scene.getScene('dungeon').run?.visited.length ?? 0) > 0);

  // The save is written on entering, so a reload returns to the same gate.
  await page.reload();
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.isActive('dungeon')), undefined, { timeout: 15_000 });
  const resumed = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.world.activeGate?.gateId as string | undefined;
  }, RUNTIME);
  expect(resumed).toBe(gateId);
  const visited = await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('dungeon').run.visited.length as number);
  expect(visited).toBeGreaterThan(0); // the explored room survived the reload

  // Falling in the gate: the gate is lost, the death screen opens at home, and 1 wakes the player at the home shrine.
  await page.evaluate(() => { (globalThis as any).ascentGame.scene.getScene('dungeon').player.hp = 0; });
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    return g.scene.isActive('world') && g.scene.getScene('world').dead === true;
  }, undefined, { timeout: 5000 });
  const gateAfter = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.world.activeGate;
  }, RUNTIME);
  expect(gateAfter).toBeNull();
  await tap('1');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('world').dead === false);
  expect(await inWorld(page, '[w.playerTile().x, w.playerTile().y, w.uiOpen, w.player.hp > 0]')).toEqual([14, 27, false, true]);

  // Walk up to the Riverside shrine and attune with E.
  await page.evaluate(() => { (globalThis as any).ascentGame.scene.getScene('world').player.setPosition(28.5 * 16, 15.5 * 16); });
  await page.waitForTimeout(150);
  await page.keyboard.down('e');
  await page.waitForTimeout(120);
  await page.keyboard.up('e');
  await expect.poll(() => page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.world.shrines as string[];
  }, RUNTIME)).toContain('home:riverside');
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});
