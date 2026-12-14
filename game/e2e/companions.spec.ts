import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const url = '/src/game/runtime.ts';
const shots: string | undefined = (globalThis as any).process?.env?.SHADE_SHOTS;

const texts = (page: Page) => page.evaluate(() => {
  const ui = (globalThis as any).ascentGame.scene.getScene('ui');
  const out: string[] = [];
  const walk = (o: any) => { if (o.type === 'Text' && o.visible) out.push(o.text); o.list?.forEach(walk); };
  ui.children.list.forEach(walk);
  return out;
});

/** Click a panel control by name the way a person would: with the mouse, at its place on the canvas. */
async function clickNamed(page: Page, name: string): Promise<void> {
  const at = await page.evaluate((name) => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    const b = ui.panelLayer.list.find((o: any) => o.name === name).getBounds();
    return { x: b.centerX, y: b.centerY };
  }, name);
  const box = (await page.locator('canvas').boundingBox())!;
  const k = box.width / 480;
  await page.mouse.click(box.x + at.x * k, box.y + at.y * k);
}

test('bind a fallen elite, set the shade active in the Shades tab, and it rises beside the player on the next floor', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  // A seasoned hero, so kill XP never stops the run for a skill pick.
  await page.evaluate(async (url) => {
    const p = (await import(url)).session().core.state.player;
    p.level = 30;
    p.xp = 0;
  }, url);
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('world').enterTower());
  await page.waitForFunction(() => {
    const d = (globalThis as any).ascentGame?.scene.getScene('dungeon');
    return d?.ready && d.towerFloor === 1;
  });

  // The test hook: an elite Grey Wolf beside the player, and a forced bind roll.
  const fell = await page.evaluate(async (url) => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.grantInvuln(0, 999999);
    d.forceBind = true;
    const id = d.spawnElite('wolf');
    const m = d.liveMonsters().find((x: any) => x.spawn.id === id);
    const look = { elite: m.elite, size: m.size, hp: m.def.hp };
    d.hitMonster(m, 99999, {}, (await import(url)).session().core.derivedStats());
    return { ...look, bodies: d.bodies.length };
  }, url);
  expect(fell).toEqual({ elite: true, size: 1.35, hp: 135, bodies: 1 });
  await page.evaluate(() => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.setPosition(d.bodies[0].x, d.bodies[0].y + 2);
  });
  await expect.poll(() => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('dungeon').hud().prompt)).toBe('Bind [E]');
  await page.keyboard.press('e', { delay: 120 });
  await expect.poll(() => page.evaluate(async (url) => (await import(url)).session().core.state.companions, url))
    .toEqual([expect.objectContaining({ monsterId: 'wolf', level: 1, xp: 0 })]);
  const shadeId: string = await page.evaluate(async (url) => (await import(url)).session().core.state.companions[0].id, url);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('dungeon').bodies.length)).toBe(0);

  // System > Shades: the card, then Set active with the mouse.
  await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.showSystemTab('shades');
    ui.toggle('system');
  });
  await expect.poll(() => texts(page)).toContain('Grey Wolf');
  for (const s of ['<Shades>', 'Active 0/1', 'Lv 1', '[Set active]', '[Release]', 'Quick: moves 25% faster']) expect(await texts(page)).toContain(s);
  await clickNamed(page, `shade:active:${shadeId}`);
  await expect.poll(() => page.evaluate(async (url) => (await import(url)).session().core.state.activeShades, url)).toEqual([shadeId]);
  await expect.poll(() => texts(page)).toContain('[Rest]');
  expect(await texts(page)).toContain('Active 1/1');
  // Release asks first; Keep leaves the shade alone.
  await clickNamed(page, `shade:release:${shadeId}`);
  await expect.poll(() => texts(page)).toContain('[Release?]');
  await page.waitForTimeout(150);
  if (shots) await page.screenshot({ path: shots + '/shades-tab-confirm.png' });
  await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.panelLayer.list.find((o: any) => o.text === '[Keep]').emit('pointerdown');
  });
  await expect.poll(() => texts(page)).toContain('[Rest]');
  expect(await page.evaluate(async (url) => (await import(url)).session().core.state.companions.length, url)).toBe(1);
  await page.waitForTimeout(150);
  if (shots) await page.screenshot({ path: shots + '/shades-tab.png' });
  // With the new tab the row still clears [ Close ] in every language.
  const crowded = await page.evaluate(async () => {
    const i18n = await import('/src/i18n/index.ts' as string);
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    const out: string[] = [];
    for (const lang of ['zh', 'ja', 'en']) {
      i18n.setLang(lang, localStorage);
      ui.drawPanel();
      const list = ui.panelLayer.list.filter((o: any) => o.type === 'Text' && o.y === 26 && o.input).map((o: any) => o.getBounds());
      list.sort((a: any, b: any) => a.x - b.x);
      for (let i = 1; i < list.length; i++) if (list[i].x < list[i - 1].right + 2) out.push(`${lang} ${i}`);
    }
    return out;
  });
  expect(crowded).toEqual([]);
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').toggle('system'));

  // Clear the floor and climb: the shade rises beside the player on floor 2.
  await page.evaluate(async (url) => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    const stats = (await import(url)).session().core.derivedStats();
    for (const m of d.liveMonsters()) d.hitMonster(m, 99999, {}, stats);
  }, url);
  await page.waitForFunction(() => !!(globalThis as any).ascentGame.scene.getScene('dungeon').nextPortal);
  await page.evaluate(() => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.setPosition(d.nextPortal.x * 16 + 8, d.nextPortal.y * 16 + 8);
  });
  await page.waitForTimeout(150);
  await page.keyboard.press('e', { delay: 120 });
  await page.waitForFunction(() => {
    const d = (globalThis as any).ascentGame?.scene.getScene('dungeon');
    return d?.ready && d.towerFloor === 2;
  });
  await page.waitForTimeout(300);
  const beside = await page.evaluate(() => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    return d.squad.positions.map((p: any) => ({ id: p.id, near: Math.hypot(p.x - d.player.x, p.y - d.player.y) <= 45 }));
  });
  expect(beside).toEqual([{ id: shadeId, near: true }]);
  expect(errors).toEqual([]);
});

test('an active shade fights a monster beside the player in a gate and earns XP from its kill', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async (url) => {
    const s = (await import(url)).session();
    const st = s.core.state;
    st.player.level = 30;
    st.companions = [{ id: 'c900', monsterId: 'stone_imp', level: 6, xp: 0 }];
    st.activeShades = ['c900'];
    st.nextId = Math.max(st.nextId, 901);
    (globalThis as any).ascentGame.scene.getScene('world').enterGate(st.world.gates[0].id, false);
  }, url);
  await page.waitForFunction(() => {
    const d = (globalThis as any).ascentGame?.scene.getScene('dungeon');
    return d?.ready && d.floor === 1 && d.squad?.positions.length === 1;
  });
  const hp = await page.evaluate(() => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.grantInvuln(0, 999999);
    const id = d.spawnElite('slime');
    const m = d.liveMonsters().find((x: any) => x.spawn.id === id);
    // Up and to the side, clear of the log, so the fight shows.
    m.setPosition(d.player.x - 34, d.player.y - 40);
    (globalThis as any).__target = m;
    return m.def.hp;
  });
  // The shade walks over and strikes; the player never attacks.
  await page.waitForFunction((hp) => (globalThis as any).__target.hp < hp, hp, { timeout: 10_000 });
  await page.waitForTimeout(220);
  if (shots) await page.screenshot({ path: shots + '/shade-fighting.png' });
  // Let the shade land the killing blow: it earns a quarter of the kill XP.
  await page.evaluate(() => { const m = (globalThis as any).__target; if (m.active) m.hp = 1; });
  await page.waitForFunction(() => !(globalThis as any).__target.active, undefined, { timeout: 10_000 });
  const shade = await page.evaluate(async (url) => (await import(url)).session().core.state.companions[0], url);
  // An elite slime gives 30 XP; the shade takes 7.
  expect(shade).toMatchObject({ id: 'c900', level: 6, xp: 7 });
  expect(errors).toEqual([]);
});
