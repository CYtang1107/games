import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const RUNTIME = '/src/game/runtime.ts';
const I18N = '/src/i18n/index.ts';
/** Where screenshots go: CODEX_SHOTS when set, else the test's output folder. */
const shots: string | undefined = (globalThis as any).process?.env?.CODEX_SHOTS;
const shot = (name: string) => (shots ? `${shots}/${name}` : test.info().outputPath(name));

/** Open the System panel on a tab and read what the panel shows. */
async function openTab(page: Page, tab: string) {
  return page.evaluate((t) => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    if (ui.panel !== 'system') ui.toggle('system');
    ui.showSystemTab(t);
    const list = ui.panelLayer.list as any[];
    return {
      texts: list.filter((o) => o.type === 'Text').map((o) => o.text) as string[],
      names: list.map((o) => o.name).filter((n) => typeof n === 'string' && n) as string[],
      // The tab row: every text on the row's line, left to right, with its right edge.
      row: list.filter((o) => o.type === 'Text' && o.y === 26).map((o) => ({ x: o.x, right: o.x + o.width, text: o.text }))
        .sort((a: any, b: any) => a.x - b.x) as { x: number; right: number; text: string }[],
    };
  }, tab);
}

const setLang = (page: Page, lang: string) => page.evaluate(async ([url, l]) => (await import(url)).setLang(l, localStorage), [I18N, lang]);

test('the Hunter\'s Codex starts empty, reveals a monster after a kill, and its tab fits in every language', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));

  // A new game: no monster found, every card a silhouette.
  const fresh = await openTab(page, 'codex');
  expect(fresh.texts.some((s) => /^Hunter's Codex {2}· {2}Found 2 \/ \d+$/.test(s))).toBe(true);
  expect(fresh.texts).toContain('Monsters  0 / 8');
  const cards = fresh.names.filter((n) => n.startsWith('codex:monsters:'));
  expect(cards).toHaveLength(8);
  expect(fresh.texts.filter((s) => s === '???').length).toBeGreaterThanOrEqual(8);
  expect(fresh.names.some((n) => n.startsWith('codex:kills:'))).toBe(false);

  // A kill through the game's own link to the rules reveals the wolf with a count of 1.
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').toggle('system'));
  await page.evaluate(async (url) => { (await import(url)).session().kill('wolf', false, false); }, RUNTIME);
  const after = await openTab(page, 'codex');
  expect(after.texts).toContain('Monsters  1 / 8');
  expect(after.texts).toContain('Grey Wolf');
  expect(after.texts).toContain('×1');
  expect(after.names).toContain('codex:kills:wolf');
  expect(after.texts).toContain('Hunts the valley edge in pairs.');
  await page.screenshot({ path: shot('codex-en.png') });

  // Sections switch from their headers (a click, the same as the pad's confirm).
  await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.panelLayer.list.find((o: any) => o.name === 'codex:sec:shrines').emit('pointerdown');
  });
  const shrines = await openTab(page, 'codex');
  expect(shrines.names.filter((n) => n.startsWith('codex:shrines:'))).toHaveLength(9);
  expect(shrines.texts).toContain('Home');
  await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.panelLayer.list.find((o: any) => o.name === 'codex:sec:monsters').emit('pointerdown');
  });

  // The tab row fits: no two labels overlap, and nothing runs off the 480-wide view.
  for (const lang of ['en', 'zh', 'ja']) {
    await setLang(page, lang);
    const v = await openTab(page, 'codex');
    expect(v.row.length, lang).toBeGreaterThanOrEqual(9);
    for (let i = 1; i < v.row.length; i++) expect(v.row[i]!.x, `${lang}: ${v.row[i]!.text}`).toBeGreaterThanOrEqual(v.row[i - 1]!.right);
    expect(v.row[v.row.length - 1]!.right, lang).toBeLessThanOrEqual(480);
    if (lang === 'zh') expect(v.texts).toContain('灰狼');
    await page.screenshot({ path: shot(`codex-${lang}.png`) });
  }

  // The Shades tab in Chinese names the shade in Chinese.
  await page.evaluate(async (url) => {
    const core = (await import(url)).session().core;
    core.state.companions.push({ id: 'c_e2e', monsterId: 'wolf', level: 1, xp: 0 });
  }, RUNTIME);
  await setLang(page, 'zh');
  const shades = await openTab(page, 'shades');
  expect(shades.texts).toContain('灰狼');
  await page.screenshot({ path: shot('shades-zh.png') });
  await setLang(page, 'en');
  expect(errors).toEqual([]);
});
