import { expect, test, type Page } from '@playwright/test';

// Dev builds expose the running Phaser game as globalThis.ascentGame (see src/main.ts),
// and Vite serves source modules, so the test can read the live session too.
const inWorld = (page: Page, expr: string) =>
  page.evaluate(`(() => { const w = globalThis.ascentGame.scene.getScene('world'); return ${expr}; })()`);

const RUNTIME = '/src/game/runtime.ts';

test('first minute: move, open the System panel, enter a gate, reload back into it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('/');
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  await page.locator('canvas').click();

  const x0 = (await inWorld(page, 'w.player.x')) as number;
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('d');
  expect((await inWorld(page, 'w.player.x')) as number).toBeGreaterThan(x0 + 20);

  await page.keyboard.press('Tab');
  expect(await inWorld(page, 'w.uiOpen')).toBe(true);
  await page.keyboard.press('Escape');
  expect(await inWorld(page, 'w.uiOpen')).toBe(false);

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

  // The save is written on entering, so a reload returns to the same gate.
  await page.reload();
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.isActive('dungeon')), undefined, { timeout: 15_000 });
  const resumed = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.world.activeGate?.gateId as string | undefined;
  }, RUNTIME);
  expect(resumed).toBe(gateId);
  expect(errors).toEqual([]);
});
