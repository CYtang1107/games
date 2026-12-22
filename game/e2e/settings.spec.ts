import { expect, test, type Page } from '@playwright/test';
import { click, settle, startGame, tap } from './start';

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
 * Hold pad button `i` (standard mapping) for two frames, counted inside the page: a press can reach the game
 * one frame late, and a longer one could reach the 300 ms menu repeat when frames are slow.
 */
async function padPress(page: Page, i: number): Promise<void> {
  await page.evaluate((i) => new Promise<void>((done) => {
    const b = (window as any).__pad.buttons[i];
    b.pressed = true;
    b.value = 1;
    const { events } = (globalThis as any).ascentGame;
    events.once('poststep', () => events.once('poststep', () => { b.pressed = false; b.value = 0; done(); }));
  }), i);
  await settle(page, 100);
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
  await settle(page, 500);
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
  // The open tab is focused at once.
  expect(await ui(page, 'u.padFocusText()')).toContain('Status');
  await padPress(page, 15);
  expect(await ui(page, 'u.padFocusText()')).toContain('Gear');
  await padPress(page, 0);
  await expect.poll(() => ui(page, 'u.systemTab')).toBe('gear');
  await settle(page, 100);
  await page.screenshot({ path: test.info().outputPath('pad-focus.png') });
  await padPress(page, 1);
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  // RB and LB step through the tabs, round the ends too.
  await padPress(page, 9);
  await padPress(page, 5);
  expect(await ui(page, 'u.systemTab')).toBe('souls');
  for (const want of ['gear', 'status', 'codex']) {
    await padPress(page, 4);
    expect(await ui(page, 'u.systemTab')).toBe(want);
  }
  expect(await ui(page, 'u.padFocusText()')).toContain('Codex');
  await padPress(page, 1);
  // Back opens the map.
  await padPress(page, 8);
  await expect.poll(() => ui(page, 'u.panel')).toBe('map');
  await padPress(page, 8);
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  expect(errors).toEqual([]);
});

test('prompts and hotbar show pad buttons, a hit vibrates, and unplugging the pad pauses', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await stubPad(page);
  await page.goto('/');
  await startGame(page);
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.grantInvuln(0, 999_999);
    w.player.setPosition(w.map.anvil.x * 16 + 8, w.map.anvil.y * 16 + 24);
    w.player.facing.set(0, -1);
  });
  await expect.poll(() => ui(page, 'u.promptText.text')).toBe('E: Use the anvil');
  // The stick moves at its own angle, not in eight directions.
  await page.evaluate(() => { (window as any).__pad.axes = [0.9, 0.4, 0, 0]; });
  await settle(page, 60);
  const v = await page.evaluate(() => { const b = (globalThis as any).ascentGame.scene.getScene('world').player.body; return b.velocity.y / b.velocity.x; });
  expect(v).toBeCloseTo(0.4 / 0.9, 1);
  // Let go first: the pad reaches the game a frame late, and would turn the hero again.
  await page.evaluate(() => { (window as any).__pad.axes = [0, 0, 0, 0]; });
  await settle(page, 60);
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.setPosition(w.map.anvil.x * 16 + 8, w.map.anvil.y * 16 + 24);
    w.player.facing.set(0, -1);
  });
  await expect.poll(() => ui(page, 'u.promptText.text')).toBe('X: Use the anvil');
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').hud().hotkeys.map((h: any) => h.label.split(' ')[0]))).toEqual(['Y', 'RB', 'RT', 'R3']);
  await page.screenshot({ path: test.info().outputPath('pad-prompt.png') });

  // Fishing names the pad's buttons too, and B leaves without a roll.
  await page.evaluate(() => { (globalThis as any).ascentGame.scene.getScene('world').scene.launch('fishing'); });
  const fishing = (expr: string) => page.evaluate(`(() => { const f = globalThis.ascentGame.scene.getScene('fishing'); return ${expr}; })()`);
  await expect.poll(() => fishing('f.detail?.text')).toBe('Hold A to cast');
  expect(await fishing('f.exit.text')).toBe('B  Leave');
  await padPress(page, 1);
  await expect.poll(() => fishing('f.scene.isActive()')).toBe(false);

  // A blow vibrates the pad.
  await page.evaluate(() => {
    const pad = (window as any).__pad;
    pad.buzz = 0;
    pad.vibrationActuator = { playEffect: () => { pad.buzz++; return Promise.resolve(); } };
    (globalThis as any).ascentGame.scene.getScene('world').fx.shake(true);
  });
  expect(await page.evaluate(() => (window as any).__pad.buzz)).toBe(1);

  // Unplugged while running: the game pauses, and the hero does not run on.
  await page.evaluate(() => { const p = (window as any).__pad; p.axes = [1, 0, 0, 0]; });
  await settle(page, 60);
  await page.evaluate(() => { (window as any).__pad.connected = false; });
  await expect.poll(() => ui(page, 'u.panel')).toBe('pause');
  await tap(page, 'Escape');
  await settle(page, 100);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').player.body.velocity.length())).toBe(0);
  expect(errors).toEqual([]);
});

test('a pad button still held when a panel closes does nothing until it is pressed again', async ({ page }) => {
  await stubPad(page);
  await page.goto('/');
  await startGame(page);
  await padPress(page, 9);
  await page.evaluate(() => { const u = (globalThis as any).ascentGame.scene.getScene('ui'); u.focus.focus(u.focus.items().find((o: any) => o.text === '[ Close ]')); });
  const swings = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').player.attackReadyAt);
  const before = await swings();
  const hold = (on: boolean) => page.evaluate((on) => { const b = (window as any).__pad.buttons[0]; b.pressed = on; b.value = on ? 1 : 0; }, on);
  await hold(true);
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  await settle(page, 400);
  expect(await swings()).toBe(before);
  await hold(false);
  await settle(page, 60);
  await hold(true);
  await expect.poll(swings).toBeGreaterThan(before);
});

test('Settings opens from the System panel and fullscreen toggles (or at least is stored)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  await page.locator('canvas').click();
  await tap(page, 'Tab', 100);
  await expect.poll(() => ui(page, 'u.panel')).toBe('system');
  await ui(page, 'u.openSettings()');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('settings'));
  await page.screenshot({ path: test.info().outputPath('settings-en.png') });
  // The language row cycles English -> Chinese -> Japanese -> English.
  const lang = () => page.evaluate(() => localStorage.getItem('ascent.lang'));
  await click(page, 2 * 240, 2 * 154);
  await expect.poll(lang).toBe('zh');
  await page.screenshot({ path: test.info().outputPath('settings-zh.png') });
  await click(page, 2 * 240, 2 * 154);
  await expect.poll(lang).toBe('ja');
  await page.screenshot({ path: test.info().outputPath('settings-ja.png') });
  await click(page, 2 * 240, 2 * 154);
  await expect.poll(lang).toBe('en');

  // The fullscreen row's button (canvas 480x270 drawn at 2x).
  await click(page, 2 * 236, 2 * 52);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('ascent.display') ?? 'null')?.fullscreen ?? null);
  await expect.poll(stored).toBe(true);
  const full = await page.evaluate(() => (globalThis as any).ascentGame.scale.isFullscreen as boolean);
  test.info().annotations.push({ type: 'fullscreen', description: full ? 'entered' : 'refused by the browser; setting stored' });
  await click(page, 2 * 236, 2 * 52);
  await expect.poll(stored).toBe(false);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scale.isFullscreen)).toBe(false);

  // Esc closes Settings but leaves the System panel open.
  await tap(page, 'Escape', 100);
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
  await settle(page, 600); // the click itself attacks; let that swing finish
  const settings = (expr: string) =>
    page.evaluate(`(() => { const s = globalThis.ascentGame.scene.getScene('settings'); return ${expr}; })()`);
  /** Click a named button in the Settings scene (canvas 480x270 drawn at 2x). */
  const clickNamed = async (name: string) => {
    const at = await settings(`(() => { const b = s.layer.list.find(o => o.name === '${name}'); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`) as { x: number; y: number };
    await click(page, at.x * 2, at.y * 2);
  };

  await tap(page, 'Tab');
  await ui(page, 'u.openSettings()');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('settings'));
  await settings('(s.page = "keys", s.draw(), true)');
  await clickNamed('bind:attack:0');
  // E belongs to interact: refused, and the slot keeps waiting.
  await tap(page, 'e');
  expect(await settings('s.status')).toContain('Interact');
  await page.screenshot({ path: test.info().outputPath('rebind.png') });
  await tap(page, 'f');
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('ascent.keys') ?? 'null')?.attack ?? null);
  await expect.poll(stored).toEqual(['F', 'J']);
  await tap(page, 'Escape'); // keys page -> main
  await tap(page, 'Escape'); // close Settings
  await tap(page, 'Tab'); // close the System panel
  await expect.poll(() => ui(page, 'u.panel')).toBe('none');
  // The keys help shows the new key.
  expect(await ui(page, 'u.keysText.list[1].text')).toContain('LMB/F');

  const readyAt = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').player.attackReadyAt as number);
  await settle(page, 600);
  let before = await readyAt();
  await tap(page, 'Space');
  await settle(page, 200);
  expect(await readyAt()).toBe(before);
  await tap(page, 'f');
  await expect.poll(readyAt).toBeGreaterThan(before);

  // Reset to defaults: Space attacks again.
  await tap(page, 'Tab');
  await ui(page, 'u.openSettings()');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('settings'));
  await settings('(s.page = "keys", s.draw(), true)');
  await clickNamed('bind:reset');
  await expect.poll(stored).toEqual(['SPACE', 'J']);
  await tap(page, 'Escape');
  await tap(page, 'Escape');
  await tap(page, 'Tab');
  await settle(page, 600);
  before = await readyAt();
  await tap(page, 'Space');
  await expect.poll(readyAt).toBeGreaterThan(before);
  expect(errors).toEqual([]);
});
