import { expect, test } from '@playwright/test';
import { settle, startGame } from './start';

test('the anvil has a page per metal, and mythril gear is forged and worn', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  const texts = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').panelLayer.list.filter((o: any) => typeof o.text === 'string').map((o: any) => o.text) as string[]);
  const press = (label: string) => page.evaluate((label) => {
    const o = (globalThis as any).ascentGame.scene.getScene('ui').panelLayer.list.find((o: any) => o.text === label);
    if (!o) throw new Error(`no ${label}`);
    o.emit('pointerdown');
  }, label);
  await page.evaluate(async () => {
    const st = (await import('/src/game/runtime.ts' as string)).session().core.state;
    st.player.masteries.smithing.level = 12;
    st.inventory.materials.mythril = 9;
    st.inventory.materials.silver = 12;
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.panel = 'anvil';
    ui.drawPanel();
  });
  expect(await texts()).toContain('Copper Sword');
  expect(await texts()).not.toContain('Iron Sword');
  for (const lang of ['en', 'zh', 'ja'] as const) {
    await page.evaluate(async (l) => {
      (await import('/src/i18n/index.ts' as string)).setLang(l, localStorage);
      (globalThis as any).ascentGame.scene.getScene('ui').drawPanel();
    }, lang);
    for (const metal of { en: ['Iron', 'Mythril'], zh: ['铜', '铁', '秘银'], ja: ['銅', '鉄', 'ミスリル'] }[lang]) await press(`[${metal}]`);
    await settle(page, 60);
    await page.screenshot({ path: test.info().outputPath(`mythril-${lang}.png`) });
  }
  await page.evaluate(async () => {
    (await import('/src/i18n/index.ts' as string)).setLang('en', localStorage);
    (globalThis as any).ascentGame.scene.getScene('ui').drawPanel();
  });
  const made = await page.evaluate(async () => {
    const core = (await import('/src/game/runtime.ts' as string)).session().core;
    const r = [core.craft('mythril_sword'), core.craft('mythril_armor')];
    for (const x of r) if (x.ok) core.equip(x.value.id);
    core.state.player.pendingSkills = 0;
    (globalThis as any).ascentGame.scene.getScene('ui').toggle('anvil');
    return { ok: r.map((x: any) => x.ok), mythril: core.state.inventory.materials.mythril };
  });
  expect(made).toEqual({ ok: [true, true], mythril: 2 });
  await settle(page, 200);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').player.texture.key)).toContain('mythril_armor');
  await page.screenshot({ path: test.info().outputPath('worn.png') });
  expect(errors).toEqual([]);
});
