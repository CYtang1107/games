import { expect, test } from '@playwright/test';
import { settle, startGame } from './start';

const RUNTIME = '/src/game/runtime.ts';
const I18N = '/src/i18n/index.ts';
const shot = (name: string) => test.info().outputPath(name);

test('a first kill pops the achievement toast, and the System tab lists it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));

  // Real play through the game's own link to the rules: a slime kill.
  const already = await page.evaluate(async (url) => !!(await import(url)).session().core.state.achievements?.first_blood, RUNTIME);
  expect(already).toBe(false);
  await page.evaluate(async (url) => { (await import(url)).session().kill('slime', false, false); }, RUNTIME);

  // The toast slides in at the top right.
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').toast.showing === 'first_blood');
  await settle(page, 400);
  const box = await page.evaluate(() => {
    const t = (globalThis as any).ascentGame.scene.getScene('ui').toast;
    const c = t.box;
    return { x: c.x, y: c.y, title: t.title.text, name: t.name.text };
  });
  expect(box).toMatchObject({ title: 'Achievement unlocked', name: 'First Blood', y: 74 });
  expect(box.x).toBeGreaterThan(240);
  await page.screenshot({ path: shot('achievement-toast.png') });

  // The System panel's Achievements tab lists it as unlocked.
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').toggle('system'));
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').panel === 'system');
  // A panel hides the toast; it waits until the panel closes.
  await expect.poll(() => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').toast.showing)).toBeNull();
  const tab = async () => page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.showSystemTab('achievements');
    const list = ui.panelLayer.list;
    return {
      texts: list.filter((o: any) => o.type === 'Text').map((o: any) => o.text) as string[],
      cell: list.find((o: any) => o.name === 'ach:first_blood')?.strokeColor as number | undefined,
      cells: list.filter((o: any) => typeof o.name === 'string' && o.name.startsWith('ach:')).length as number,
    };
  });
  const en = await tab();
  expect(en.cells).toBeGreaterThanOrEqual(30);
  expect(en.texts.some((s) => /^Unlocked [1-9]\d* \/ \d+$/.test(s))).toBe(true);
  expect(en.texts).toContain('First Blood');
  expect(en.texts).toContain('Defeat your first monster.');
  expect(en.cell).toBe(0xffd257);
  await page.screenshot({ path: shot('achievements-en.png') });

  for (const [lang, header] of [['zh', /^已解锁 \d+ \/ \d+$/], ['ja', /^解除済み \d+ \/ \d+$/]] as const) {
    await page.evaluate(async ([url, l]) => (await import(url)).setLang(l, localStorage), [I18N, lang]);
    const view = await tab();
    expect(view.texts.some((s) => header.test(s))).toBe(true);
    await page.screenshot({ path: shot(`achievements-${lang}.png`) });
  }
  await page.evaluate(async (url) => (await import(url)).setLang('en', localStorage), I18N);
  expect(errors).toEqual([]);
});
