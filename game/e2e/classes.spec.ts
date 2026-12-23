import { expect, test } from '@playwright/test';
import { settle, startGame, tap } from './start';

const url = '/src/game/runtime.ts';

test('reaching rank C offers the class paths; the pick is saved, worn and shown in Status', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shots: string | undefined = (globalThis as any).process?.env?.CLASS_SHOTS;
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.player);

  // The dev hook: make the hero rank C, as a cleared C trial would.
  await page.evaluate(async (url) => {
    const p = (await import(url)).session().core.state.player;
    p.rank = 'C';
    p.level = 21;
  }, url);
  await page.waitForFunction(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    return ui.panel === 'class' && ui.time.now >= ui.choiceReady;
  });
  const texts = () => page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    const out: string[] = [];
    const walk = (o: any) => { if (o.type === 'Text' && o.visible) out.push(o.text); o.list?.forEach(walk); };
    ui.children.list.forEach(walk);
    return out;
  });
  const shown = await texts();
  for (const name of ['Warden', 'Hunter', 'Arcanist', 'Recommended']) expect(shown).toContain(name);
  // The first choice cannot be closed.
  await tap(page, 'Escape');
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').panel)).toBe('class');
  if (shots) await page.screenshot({ path: shots + '/class-choice.png' });

  // Pad focus (PanelFocus) walks the cards; A presses the focused one.
  const picked = await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.focus.move('down');
    let f = ui.focus.focused();
    for (let i = 0; i < 4 && f && f.getBounds().centerX < 200; i++) {
      ui.focus.move('right');
      f = ui.focus.focused();
    }
    const x = f.getBounds().centerX;
    ui.focus.confirm();
    return x < 167 ? 'warden' : x < 313 ? 'hunter' : 'arcanist';
  });
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').panel === 'none');
  await settle(page); // the ring follows on the next frame
  const after = await page.evaluate(async (url) => {
    const s = (await import(url)).session();
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    return { calling: s.core.state.player.calling, ring: w.player.callingColor(), saved: s.save() };
  }, url);
  expect(after.calling).toBe(picked);
  expect(after.ring).not.toBeNull();
  expect(after.saved).toBe(true);

  // A reload continues the save with the path kept and no second offer.
  await page.reload();
  await startGame(page);
  await page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  expect(await page.evaluate(async (url) => (await import(url)).session().core.state.player.calling, url)).toBe(picked);
  await settle(page, 400);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').panel)).toBe('none');

  // Status shows the path, with a way to change it.
  await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.showSystemTab('status');
    ui.toggle('system');
  });
  const name = picked.charAt(0).toUpperCase() + picked.slice(1);
  await expect.poll(texts).toContain(`Path: ${name}`);
  expect(await texts()).toContain('[Change path]');
  await settle(page, 150);
  if (shots) await page.screenshot({ path: shots + '/class-status.png' });
  expect(errors).toEqual([]);
});
