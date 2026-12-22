import { expect, test, type Page } from '@playwright/test';
import { settle, startGame, tap } from './start';

/** Reads a plain value from the world scene. Scene objects must not come back: copying one out never ends. */
const world = (page: Page, expr: string) =>
  page.evaluate(`(() => { const w = globalThis.ascentGame.scene.getScene('world'); return ${expr}; })()`);

const foes = (page: Page) => world(page, `w.liveMonsters().filter((m) => m.spawn.id.startsWith('rift:')).length`);

async function breakSeal(page: Page): Promise<void> {
  await page.goto('/');
  await startGame(page);
  await page.evaluate(async () => {
    const st = (await import('/src/game/runtime.ts' as string)).session().core.state;
    st.tutorial = { step: 9, done: true };
    st.player.level = 3;
    st.player.pendingSkills = 0;
  });
  await expect.poll(() => world(page, '!!w.rift')).toBe(true);
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.grantInvuln(0, 9_999_999);
    w.player.setPosition(w.rift.x, w.rift.y + 14);
  });
  await expect.poll(() => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').promptText.text)).toBe('E: Break the seal (3 waves)');
  await tap(page, 'e');
  await expect.poll(() => foes(page)).toBe(3);
}

test('a rift sends three waves, the last with an elite, then pays out and is gone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await breakSeal(page);
  for (const wave of [1, 2, 3]) {
    await expect.poll(() => world(page, 'w.rift.wave')).toBe(wave);
    expect(await foes(page)).toBe([0, 3, 4, 3][wave]);
    expect(await world(page, 'w.liveMonsters().filter((m) => m.elite).length')).toBe(wave === 3 ? 1 : 0);
    if (wave === 3) await page.screenshot({ path: test.info().outputPath('wave3.png') });
    await page.evaluate(async () => {
      const core = (await import('/src/game/runtime.ts' as string)).session().core;
      const w = (globalThis as any).ascentGame.scene.getScene('world');
      for (const m of w.liveMonsters()) if (m.spawn.id.startsWith('rift:')) w.hitMonster(m, 99999, {}, core.derivedStats());
      core.state.player.pendingSkills = 0; // a level-up choice would pause the field
    });
  }
  await expect.poll(() => world(page, 'w.rift === null')).toBe(true);
  const st = await page.evaluate(async () => {
    const s = (await import('/src/game/runtime.ts' as string)).session().core.state;
    return { day: s.world.day, rift: s.rift, tomes: s.inventory.tomes.length, essence: s.loot.essence };
  });
  expect(st.rift).toEqual({ day: st.day, done: ['home'] });
  expect(st.tomes).toBeGreaterThan(0);
  expect(st.essence).toBeGreaterThanOrEqual(6);
  expect(errors).toEqual([]);
});

test('walking away seals the rift again, and its monsters leave', async ({ page }) => {
  await breakSeal(page);
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    const corners = [w.map.playerSpawn, ...w.map.gateSpawns].map((p: any) => ({ x: (p.x + 0.5) * 16, y: (p.y + 1.5) * 16 }));
    const far = corners.sort((a: any, b: any) => Math.hypot(b.x - w.rift.x, b.y - w.rift.y) - Math.hypot(a.x - w.rift.x, a.y - w.rift.y))[0]!;
    w.player.setPosition(far.x, far.y);
  });
  await expect.poll(() => foes(page)).toBe(0);
  await settle(page, 100);
  expect(await world(page, 'w.rift.wave')).toBe(0);
});
