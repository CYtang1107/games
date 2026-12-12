import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

const url = '/src/game/runtime.ts';

/** Enter a fresh gate of `rank` (trial or not) and walk into the boss arena. */
export async function enterBossRoom(page: Page, rank: string, trial = false): Promise<void> {
  await page.waitForFunction(() => !!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async ({ url, rank, trial }) => {
    const s = (await import(url)).session();
    const st = s.core.state;
    const id = 'gate_test_' + rank + (trial ? '_trial' : '');
    st.world.gates.push({ id, rank, seed: 4242, spawnPointId: st.world.gates[0]?.spawnPointId ?? 'p', trial });
    (globalThis as any).ascentGame.scene.getScene('world').enterGate(id, false);
  }, { url, rank, trial });
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('dungeon')?.ready);
  await page.evaluate(() => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.setPosition(d.boss.x, d.boss.y + 40);
    d.player.grantInvuln(0, 999999);
  });
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('dungeon').introducingBoss);
}

test('a rank-gate boss keeps its name, falls to a finishing blow and pays a trophy', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await startGame(page);
  await enterBossRoom(page, 'E');

  // The entrance banner names the boss and its rank.
  const banner = await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    const texts: string[] = [];
    const walk = (o: any) => { if (o.type === 'Text') texts.push(o.text); o.list?.forEach(walk); };
    ui.children.list.forEach(walk);
    return texts;
  });
  expect(banner).toContain('SLIME KING');
  expect(banner.some((t) => t.includes('RANK E'))).toBe(true);
  expect(banner).not.toContain('JADE GUARDIAN');

  await page.waitForFunction(() => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    return d.barrier && !d.introducingBoss && d.boss?.visible;
  });
  const hud = await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('dungeon').hud().boss);
  expect(hud.name).toBe('Slime King');

  // First damage starts the fight clock; the killing blow comes a moment later.
  await page.evaluate(async (url) => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    d.hitMonster(d.boss, 10, {}, (await import(url)).session().core.derivedStats());
  }, url);
  await page.waitForTimeout(300);
  await page.evaluate(async (url) => {
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    d.hitMonster(d.boss, 99999, {}, (await import(url)).session().core.derivedStats());
  }, url);
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('dungeon').time.timeScale)).toBeLessThan(1);
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('dungeon').time.timeScale === 1);

  const after = await page.evaluate(async (url) => {
    const st = (await import(url)).session().core.state;
    const d = (globalThis as any).ascentGame.scene.getScene('dungeon');
    return { record: st.bossRecord, loot: st.world.activeGate.loot, open: !d.barrier && !!d.clearPortal };
  }, url);
  expect(after.open).toBe(true);
  expect(after.loot.materials.trophy_slime_king).toBe(1);
  expect(after.record.slime_king.kills).toBe(1);
  expect(after.record.slime_king.bestMs).toBeGreaterThanOrEqual(250);
  expect(['rare', 'epic', 'legendary']).toContain(after.loot.gear[0].rarity);

  // Boss XP may earn skill picks; take them first.
  const pending = () => page.evaluate(async (url) => (await import(url)).session().core.state.player.pendingSkills ?? 0, url);
  for (let n = await pending(); n > 0; n--) {
    await page.waitForFunction(() => {
      const ui = (globalThis as any).ascentGame.scene.getScene('ui');
      return ui.panel === 'choice' && ui.time.now >= ui.choiceReady;
    });
    await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').pickSkill(0));
    await expect.poll(pending).toBe(n - 1);
  }
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').panel === 'none');

  // The Bosses list in the Status tab shows the kill and the time.
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').toggle('system'));
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('ui').panel === 'system');
  const rows = await page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    ui.statusList = 'bosses';
    ui.drawPanel();
    return ui.panelLayer.list.filter((o: any) => o.type === 'Text').map((o: any) => o.text);
  });
  expect(rows).toContain('Bosses');
  expect(rows.some((r: string) => r.startsWith('Slime King  x1  best 0:0'))).toBe(true);
  await page.screenshot({ path: test.info().outputPath('bosses-list.png') });
  expect(errors).toEqual([]);
});
