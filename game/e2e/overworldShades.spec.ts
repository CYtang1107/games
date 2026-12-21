import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const url = '/src/game/runtime.ts';
const shots: string | undefined = (globalThis as any).process?.env?.SHADE_SHOTS;

const world = (page: Page) => page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.squad);

/** Where the shades are, and how far each stands from the player. */
const shades = (page: Page) => page.evaluate(() => {
  const w = (globalThis as any).ascentGame.scene.getScene('world');
  return w.squad.positions.map((p: any) => ({ id: p.id, d: Math.round(Math.hypot(p.x - w.player.x, p.y - w.player.y)) }));
});

test('an active shade follows the player across the overworld, idles in town and fights a field monster outside it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await world(page);
  expect(await shades(page)).toEqual([]);

  // A bound Grey Wolf, set active: it rises beside the player at the house.
  await page.evaluate(async (url) => {
    const s = (await import(url)).session();
    const st = s.core.state;
    st.player.level = 30;
    st.companions = [{ id: 'c901', monsterId: 'wolf', level: 4, xp: 0 }];
    st.nextId = Math.max(st.nextId, 902);
    s.core.setShadeActive('c901', true);
  }, url);
  await expect.poll(() => shades(page)).toEqual([{ id: 'c901', d: expect.any(Number) }]);
  expect((await shades(page))[0].d).toBeLessThanOrEqual(45);

  // Rest takes it away, Set active brings it back.
  await page.evaluate(async (url) => (await import(url)).session().core.setShadeActive('c901', false), url);
  await expect.poll(() => shades(page)).toEqual([]);
  await page.evaluate(async (url) => (await import(url)).session().core.setShadeActive('c901', true), url);
  await expect.poll(() => shades(page)).toHaveLength(1);

  // In town a monster beside the player is left alone: the shade only follows.
  const calm = await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.grantInvuln(0, 999999);
    const m = w.liveMonsters()[0];
    m.setPosition(w.player.x + 30, w.player.y - 20);
    (globalThis as any).__townMonster = m;
    return { hp: m.hp, calm: w.shadesCalm(w.player.x, w.player.y) };
  });
  expect(calm.calm).toBe(true);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (globalThis as any).__townMonster.hp)).toBe(calm.hp);
  await page.evaluate(() => {
    const m = (globalThis as any).__townMonster;
    m.setPosition(m.spawn.x * 16 + 8, m.spawn.y * 16 + 8);
  });

  // Walk the field east of the shrine: the shade keeps up.
  const from = await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    // The first open stretch of grass, six tiles long, well outside town.
    let at = { x: 0, y: 0 };
    find: for (let y = 2; y < w.map.height - 2; y++) for (let x = 2; x < w.map.width - 8; x++) {
      const row = w.map.tiles[y];
      if ([0, 1, 2, 3, 4, 5].every((i) => row[x + i] === 'grass' && w.map.tiles[y - 1][x + i] === 'grass' && w.map.tiles[y + 1][x + i] === 'grass')
        && !w.shadesCalm(x * 16, y * 16)) { at = { x, y }; break find; }
    }
    w.player.setPosition(at.x * 16 + 8, at.y * 16 + 8);
    return { x: w.player.x, y: w.player.y, calm: w.shadesCalm(w.player.x, w.player.y) };
  });
  expect(from.calm).toBe(false);
  await page.keyboard.down('d');
  await page.waitForTimeout(900);
  await page.keyboard.up('d');
  await page.waitForTimeout(500);
  const walked = await page.evaluate((from) => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    return Math.round(Math.hypot(w.player.x - from.x, w.player.y - from.y));
  }, from);
  expect(walked).toBeGreaterThan(30);
  expect((await shades(page))[0].d).toBeLessThanOrEqual(45);
  await page.waitForTimeout(150);
  if (shots) await page.screenshot({ path: shots + '/shade-following.png' });

  // A field monster beside the player outside town: the shade goes for it; the player never swings.
  const hp = await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    const m = w.liveMonsters().find((x: any) => x !== (globalThis as any).__townMonster) ?? w.liveMonsters()[0];
    m.setPosition(w.player.x - 34, w.player.y - 30);
    (globalThis as any).__target = m;
    return m.hp;
  });
  await page.waitForFunction((hp) => (globalThis as any).__target.hp < hp, hp, { timeout: 10_000 });
  await page.waitForTimeout(200);
  if (shots) await page.screenshot({ path: shots + '/shade-fighting-overworld.png' });
  // The shade lands the killing blow and takes a quarter of the kill XP, as in gates.
  const xp = await page.evaluate(() => { const m = (globalThis as any).__target; m.hp = 1; return m.def.xp; });
  await page.waitForFunction(() => !(globalThis as any).__target.active, undefined, { timeout: 10_000 });
  const shade = await page.evaluate(async (url) => (await import(url)).session().core.state.companions[0], url);
  expect(shade).toMatchObject({ id: 'c901', level: 4, xp: Math.floor(xp / 4) });

  // Into a gate and back: the overworld shade rises again beside the player.
  await page.evaluate(async (url) => {
    const st = (await import(url)).session().core.state;
    (globalThis as any).ascentGame.scene.getScene('world').enterGate(st.world.gates[0].id, false);
  }, url);
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('dungeon')?.ready);
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('dungeon').leave('GateLeft'));
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('world'));
  await expect.poll(() => shades(page)).toEqual([{ id: 'c901', d: expect.any(Number) }]);
  expect((await shades(page))[0].d).toBeLessThanOrEqual(45);
  expect(errors).toEqual([]);
});

test('the Training Dummy names itself only when the player is close, clear of the minimap', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await world(page);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').dummy.label.visible)).toBe(false);
  if (shots) await page.screenshot({ path: shots + '/dummy-label-far.png' });
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.setPosition(w.dummy.x - 30, w.dummy.y + 10);
  });
  await expect.poll(() => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').dummy.label.visible)).toBe(true);
  await page.waitForTimeout(400);
  // On screen, the label sits left of the minimap's column.
  const placed = await page.evaluate(() => {
    const g = (globalThis as any).ascentGame;
    const w = g.scene.getScene('world');
    const cam = w.cameras.main;
    const b = w.dummy.label.getBounds();
    return { right: Math.round((b.right - cam.worldView.x) * cam.zoom), width: cam.width };
  });
  expect(placed.right).toBeLessThan(placed.width - 110);
  if (shots) await page.screenshot({ path: shots + '/dummy-label-near.png' });
  expect(errors).toEqual([]);
});
