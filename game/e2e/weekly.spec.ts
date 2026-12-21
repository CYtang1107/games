import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const RUNTIME = '/src/game/runtime.ts';
const WEEKLY = '/src/core/weekly.ts';

/** Every text in the UI's open panel. */
const panelTexts = (page: Page): Promise<string[]> => page.evaluate(() =>
  (globalThis as any).ascentGame.scene.getScene('ui').panelLayer.list.filter((o: any) => o.type === 'Text').map((o: any) => o.text as string));

/** Walk onto the tower door and press E: the door asks Endless or Weekly Climb. */
async function openDoor(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    // On the door itself: the nearest thing takes E, so the Merchant sign just above no longer does.
    w.player.setPosition(w.towerDoor.x, w.towerDoor.y);
  });
  await page.waitForTimeout(150);
  await page.keyboard.press('e', { delay: 120 });
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').panel === 'tower');
}

/** Pick the Weekly Climb card with the mouse and wait for floor 1. */
async function startWeekly(page: Page): Promise<void> {
  await page.mouse.click(700, 248);
  await page.waitForFunction(() => {
    const d = (globalThis as any).ascentGame?.scene.getScene('dungeon');
    return d?.ready && d.towerFloor === 1 && (globalThis as any).ascentGame.scene.isActive('dungeon');
  });
}

/** What makes floor 1 this floor: its dungeon seed, entrance and modifiers. */
const floorOne = (page: Page) => page.evaluate(async (url) => {
  const core = (await import(url)).session().core;
  const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
  const built = core.dungeonFor(core.state.world.activeGate.gateId);
  return { seed: built.value.seed, entrance: { ...d.dmap.entrance }, mods: [...d.mods], fog: d.towerFx().fog };
}, RUNTIME);

test('the tower door offers a Weekly Climb with the same floors all week, and a board that works offline', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shots: string | undefined = (globalThis as any).process?.env?.WEEKLY_SHOTS;
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  const week = await page.evaluate(async (url) => {
    const w = await import(url);
    const id = w.weekId(Date.now());
    return { id, n: w.weekNumber(id) as number };
  }, WEEKLY);

  // The door shows both choices.
  await openDoor(page);
  const names = await page.evaluate(() =>
    (globalThis as any).ascentGame.scene.getScene('ui').panelLayer.list.map((o: any) => o.name).filter(Boolean));
  expect(names).toEqual(expect.arrayContaining(['tower:endless', 'tower:weekly', 'tower:board']));
  const door = await panelTexts(page);
  expect(door).toContain('Endless');
  expect(door).toContain('Weekly Climb');
  expect(door.some((s) => s.startsWith(`Week ${week.n} · resets in `))).toBe(true);
  await page.waitForTimeout(200);
  if (shots) await page.screenshot({ path: shots + '/weekly-door.png' });

  // Starting a Weekly Climb shows the week label.
  await startWeekly(page);
  expect(await page.evaluate(async (url) => (await import(url)).session().core.weeklyRun()?.week, RUNTIME)).toBe(week.id);
  await expect.poll(() => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').logText.text as string))
    .toContain(`Week ${week.n}`);
  const first = await floorOne(page);
  // Play time counts.
  await expect.poll(() => page.evaluate(async (url) => (await import(url)).session().core.state.world.activeGate.climbMs, RUNTIME))
    .toBeGreaterThan(0);

  // A test hook ends the run at floor 3: clear floors 1-3 in the core, then leave through the exit.
  await page.evaluate(async (url) => {
    const core = (await import(url)).session().core;
    for (let f = 1; f <= 3; f++) {
      core.clearTowerFloor();
      if (f < 3) core.descend();
    }
    (globalThis as any).ascentGame.scene.getScene('dungeon').leave('GateLeft');
  }, RUNTIME);

  // Home again, the board opens with the result; with no db in the test page it shows the local best offline.
  await page.waitForFunction(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    return ui.panel === 'climb' && ui.climb?.status === 'offline';
  }, undefined, { timeout: 15_000 });
  const board = await panelTexts(page);
  expect(board).toContain(`WEEKLY BOARD  ·  Week ${week.n}`);
  expect(board.some((s) => /^Climb over: F3 cleared in \d+:\d\d\.  New best!$/.test(s))).toBe(true);
  expect(board.some((s) => /^Your best this week: F3 · \d+:\d\d$/.test(s))).toBe(true);
  expect(board).toContain('Sign in to post your climb.');
  expect(await page.evaluate(async (url) => (await import(url)).session().core.state.weekly, RUNTIME))
    .toMatchObject({ week: week.id, best: 3, paid: [] });
  await page.waitForTimeout(200);
  if (shots) await page.screenshot({ path: shots + '/weekly-board.png' });
  await page.keyboard.press('Escape', { delay: 60 });
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').panel === 'none');

  // The board also opens from the door, with no result line.
  await openDoor(page);
  await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.panelLayer.list.find((o: any) => o.name === 'tower:board').emit('pointerdown');
  });
  await page.waitForFunction(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    return ui.panel === 'climb' && ui.climb?.status === 'offline' && ui.climb.result === null;
  }, undefined, { timeout: 15_000 });
  expect((await panelTexts(page)).some((s) => s.startsWith('Climb over'))).toBe(false);
  await page.keyboard.press('Escape', { delay: 60 });
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').panel === 'none');

  // Starting again in the same week gives the same floor 1.
  await openDoor(page);
  await startWeekly(page);
  expect(await floorOne(page)).toEqual(first);
  expect(errors).toEqual([]);
});
