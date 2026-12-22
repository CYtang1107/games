import { expect, test, type Page } from '@playwright/test';
import { settle, startGame } from './start';

const shots: string | undefined = (globalThis as any).process?.env?.LABEL_SHOTS;

/** The skill hotbar's top edge on the 480 x 270 HUD (slots 1-4 sit from y 249 to the bottom). */
const HOTBAR_TOP = 249;

const world = (page: Page) => page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.squad);

/** Each name tag by the house on the HUD's 480 x 270 grid, and whether it shows. */
const tags = (page: Page) => page.evaluate(() => {
  const w = (globalThis as any).ascentGame.scene.getScene('world');
  const cam = w.cameras.main;
  const k = 480 / cam.width;
  const box = (t: any) => {
    const b = t.getBounds();
    const sx = (v: number) => Math.round((v - cam.worldView.x) * cam.zoom * k);
    const sy = (v: number) => Math.round((v - cam.worldView.y) * cam.zoom * k);
    return { text: t.text, visible: t.visible, left: sx(b.x), right: sx(b.right), top: sy(b.y), bottom: sy(b.bottom) };
  };
  return [box(w.towerLabel), box(w.drawLabel), ...w.signs.map((s: any) => box(s.label))];
});

const stand = (page: Page, dx: number, dy: number) => page.evaluate(([dx, dy]) => {
  const w = (globalThis as any).ascentGame.scene.getScene('world');
  w.player.setPosition(w.towerDoor.x + dx, w.towerDoor.y + dy);
}, [dx, dy]);

test('the Ascension Tower names itself only close by, beside its door and clear of the hotbar and the Merchant', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await world(page);

  // Far from the door (by the Lucky Draw, west of the house) the name is hidden.
  await stand(page, -150, 0);
  await expect.poll(async () => (await tags(page))[0]!.visible).toBe(false);

  // Two tiles west of the door it shows, to the door's right, since the Merchant stall stands over it.
  await stand(page, -32, 0);
  await expect.poll(async () => (await tags(page))[0]!.visible).toBe(true);
  for (const zoom of [1.5, 1, 2]) {
    await page.evaluate((z) => (globalThis as any).ascentGame.scene.getScene('world').applyZoom(z), zoom);
    await settle(page, 700);
    const all = await tags(page);
    const [tower, , , merchant] = all;
    expect(tower!.text).toBe('Ascension Tower');
    const door = await page.evaluate(() => {
      const w = (globalThis as any).ascentGame.scene.getScene('world');
      return Math.round((w.towerDoor.x - w.cameras.main.worldView.x) * w.cameras.main.zoom * 480 / w.cameras.main.width);
    });
    expect(tower!.left).toBeGreaterThan(door);
    // Not over the Merchant's name tag.
    expect(tower!.top > merchant!.bottom || tower!.bottom < merchant!.top || tower!.left > merchant!.right || tower!.right < merchant!.left).toBe(true);
    // No name by the house reaches down to the hotbar row.
    for (const t of all) expect({ text: t.text, zoom, bottom: t.bottom < HOTBAR_TOP }).toEqual({ text: t.text, zoom, bottom: true });
    if (shots && zoom === 1.5) await page.screenshot({ path: shots + '/tower-label.png' });
  }
  expect(errors).toEqual([]);
});
