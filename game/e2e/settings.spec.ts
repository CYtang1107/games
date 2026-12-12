import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const ui = (page: Page, expr: string) =>
  page.evaluate(`(() => { const u = globalThis.ascentGame.scene.getScene('ui'); return ${expr}; })()`);

/**
 * A fake standard-mapping pad: navigator.getGamepads() returns it, and the test sets its buttons
 * and sticks through window.__pad. Phaser's gamepad plugin polls getGamepads() every frame.
 */
async function stubPad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = {
      id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard',
      // Phaser ignores a pad state older than the pad itself, so the time moves on like a real pad's.
      get timestamp() { return performance.now(); },
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      axes: [0, 0, 0, 0],
    };
    (window as any).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
  });
}

/**
 * Hold pad button `i` (standard mapping) for 120 ms, timed inside the page: a slow round trip must not
 * stretch the press past the 300 ms menu repeat.
 */
async function padPress(page: Page, i: number): Promise<void> {
  await page.evaluate((i) => new Promise<void>((done) => {
    const b = (window as any).__pad.buttons[i];
    b.pressed = true;
    b.value = 1;
    setTimeout(() => { b.pressed = false; b.value = 0; done(); }, 120);
  }), i);
  await page.waitForTimeout(100);
}

const playerPos = (page: Page) =>
  page.evaluate(() => { const w = (globalThis as any).ascentGame.scene.getScene('world'); return { x: w.player.x, y: w.player.y }; });

test('a game pad moves the hero, opens the System panel and presses panel buttons', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await stubPad(page);
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));

  // Left stick right: the hero walks right.
  const before = await playerPos(page);
  await page.evaluate(() => { (window as any).__pad.axes[0] = 1; });
  await page.waitForTimeout(500);
  await page.evaluate(() => { (window as any).__pad.axes[0] = 0; });
  const after = await playerPos(page);
  expect(after.x).toBeGreaterThan(before.x + 10);

  // The keys help switched to pad glyphs.
  await expect.poll(() => ui(page, 'u.keysText.list[1].text')).toContain('LS/D-pad');
  await page.screenshot({ path: test.info().outputPath('keys-pad.png') });
  // The pad was noticed.
  await expect.poll(() => ui(page, 'u.log.map(l => l.text).join("|")')).toContain('Controller detected');

  // Start opens the System panel. The d-pad moves a focus over its buttons, A presses, B closes.
  await padPress(page, 9);
  await expect.poll(() => ui(page, 'u.panel')).toBe('system');
  expect(await ui(page, 'u.systemTab')).toBe('status');
  await padPress(page, 15);
  expect(await ui(page, 'u.padFocusText()')).toContain('Status');
  await padPress(page, 15);
  expect(await ui(page, 'u.padFocusText()')).toContain('Gear');
  await padPress(page, 0);
  await expect.poll(() => ui(page, 'u.systemTab')).toBe('gear');
  await page.waitForTimeout(100);
  await page.screenshot({ path: test.info().outputPath('pad-focus.png') });
  await padPress(page, 1);
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  // Back opens the map.
  await padPress(page, 8);
  await expect.poll(() => ui(page, 'u.panel')).toBe('map');
  await padPress(page, 8);
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  expect(errors).toEqual([]);
});

test('Settings opens from the System panel and fullscreen toggles (or at least is stored)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  await page.locator('canvas').click();
  await page.keyboard.press('Tab', { delay: 100 });
  await expect.poll(() => ui(page, 'u.panel')).toBe('system');
  await ui(page, 'u.openSettings()');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('settings'));
  await page.screenshot({ path: test.info().outputPath('settings-en.png') });
  // The language row cycles English -> Chinese -> Japanese -> English.
  const lang = () => page.evaluate(() => localStorage.getItem('ascent.lang'));
  await page.mouse.click(2 * 240, 2 * 154);
  await expect.poll(lang).toBe('zh');
  await page.screenshot({ path: test.info().outputPath('settings-zh.png') });
  await page.mouse.click(2 * 240, 2 * 154);
  await expect.poll(lang).toBe('ja');
  await page.screenshot({ path: test.info().outputPath('settings-ja.png') });
  await page.mouse.click(2 * 240, 2 * 154);
  await expect.poll(lang).toBe('en');

  // The fullscreen row's button (canvas 480x270 drawn at 2x).
  await page.mouse.click(2 * 236, 2 * 52);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('ascent.display') ?? 'null')?.fullscreen ?? null);
  await expect.poll(stored).toBe(true);
  const full = await page.evaluate(() => (globalThis as any).ascentGame.scale.isFullscreen as boolean);
  test.info().annotations.push({ type: 'fullscreen', description: full ? 'entered' : 'refused by the browser; setting stored' });
  await page.mouse.click(2 * 236, 2 * 52);
  await expect.poll(stored).toBe(false);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scale.isFullscreen)).toBe(false);

  // Esc closes Settings but leaves the System panel open.
  await page.keyboard.press('Escape', { delay: 100 });
  await page.waitForFunction(() => !(globalThis as any).ascentGame.scene.isActive('settings'));
  expect(await ui(page, 'u.panel')).toBe('system');
  expect(errors).toEqual([]);
});

test('rebinding attack to F: F attacks, Space no longer does, a taken key is refused, reset restores', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  await page.locator('canvas').click();
  await page.waitForTimeout(600); // the click itself attacks; let that swing finish
  const settings = (expr: string) =>
    page.evaluate(`(() => { const s = globalThis.ascentGame.scene.getScene('settings'); return ${expr}; })()`);
  /** Click a named button in the Settings scene (canvas 480x270 drawn at 2x). */
  const clickNamed = async (name: string) => {
    const at = await settings(`(() => { const b = s.layer.list.find(o => o.name === '${name}'); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`) as { x: number; y: number };
    await page.mouse.click(at.x * 2, at.y * 2);
  };
  const tap = async (key: string) => { await page.keyboard.down(key); await page.waitForTimeout(120); await page.keyboard.up(key); };

  await tap('Tab');
  await ui(page, 'u.openSettings()');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('settings'));
  await settings('(s.page = "keys", s.draw(), true)');
  await clickNamed('bind:attack:0');
  // E belongs to interact: refused, and the slot keeps waiting.
  await tap('e');
  expect(await settings('s.status')).toContain('Interact');
  await page.screenshot({ path: test.info().outputPath('rebind.png') });
  await tap('f');
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('ascent.keys') ?? 'null')?.attack ?? null);
  await expect.poll(stored).toEqual(['F', 'J']);
  await tap('Escape'); // keys page -> main
  await tap('Escape'); // close Settings
  await tap('Tab'); // close the System panel
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  // The keys help shows the new key.
  expect(await ui(page, 'u.keysText.list[1].text')).toContain('LMB/F');

  const readyAt = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').player.attackReadyAt as number);
  await page.waitForTimeout(600);
  let before = await readyAt();
  await tap('Space');
  await page.waitForTimeout(200);
  expect(await readyAt()).toBe(before);
  await tap('f');
  await expect.poll(readyAt).toBeGreaterThan(before);

  // Reset to defaults: Space attacks again.
  await tap('Tab');
  await ui(page, 'u.openSettings()');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('settings'));
  await settings('(s.page = "keys", s.draw(), true)');
  await clickNamed('bind:reset');
  await expect.poll(stored).toEqual(['SPACE', 'J']);
  await tap('Escape');
  await tap('Escape');
  await tap('Tab');
  await page.waitForTimeout(600);
  before = await readyAt();
  await tap('Space');
  await expect.poll(readyAt).toBeGreaterThan(before);
  expect(errors).toEqual([]);
});
