import { expect, test, type Page } from '@playwright/test';
import { settle, startGame, tap } from './start';

/** Reads a plain value from a scene. Scene objects must not come back: copying one out never ends. */
const read = (page: Page, scene: string, expr: string) =>
  page.evaluate(`(() => { const w = globalThis.ascentGame.scene.getScene('${scene}'); return ${expr}; })()`);
const active = (page: Page, scene: string) => page.evaluate((k) => (globalThis as any).ascentGame.scene.isActive(k), scene);
const promptText = (page: Page) => read(page, 'ui', 'w.promptText.text');
const logText = (page: Page) => read(page, 'ui', 'w.logText.text');
const state = (page: Page) => page.evaluate(async () => {
  const s = (await import('/src/game/runtime.ts' as string)).session().core.state;
  return JSON.parse(JSON.stringify({
    finale: s.finale ?? null, gear: s.inventory.gear, tomes: s.inventory.tomes, materials: s.inventory.materials, essence: s.loot.essence,
    unlocked: Object.keys(s.achievements ?? {}), activeGate: s.world.activeGate, region: s.world.region,
  }));
});

/** A hunter past the first quests. `marks` sets which of the three conditions are met. */
async function begin(page: Page, marks: { rank: boolean; monarch: boolean; souls: number[] }): Promise<void> {
  await page.goto('/');
  await startGame(page);
  await page.evaluate(async (marks) => {
    const s = (await import('/src/game/runtime.ts' as string)).session();
    const st = s.core.state;
    st.tutorial = { step: 9, done: true };
    st.player.level = 40;
    st.player.stats.vit = 40;
    st.player.pendingSkills = 0;
    st.player.calling = 'warden';
    st.player.rank = marks.rank ? 'S' : 'A';
    if (marks.monarch) st.bossRecord.eclipse_monarch = { kills: 1, bestMs: 60000 };
    st.souls = marks.souls;
    s.save();
  }, marks);
}
const ALL = { rank: true, monarch: true, souls: [1, 2, 3, 4, 5] };

/** Stand at the ring's foot. */
async function atRing(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.setPosition(w.sealedGate.x, w.sealedGate.y + 14);
  });
  await settle(page, 100);
}

async function enter(page: Page): Promise<void> {
  await atRing(page);
  await tap(page, 'e');
  await expect.poll(() => active(page, 'finale')).toBe(true);
  await expect.poll(() => read(page, 'finale', 'w.started && !w.introducingBoss')).toBe(true);
}

/** Strike the Climber down to `hp`, through the scene's own hit. */
const wound = (page: Page, hp: number) => page.evaluate(async (hp) => {
  const { session } = await import('/src/game/runtime.ts' as string);
  const w = (globalThis as any).ascentGame.scene.getScene('finale');
  w.player.grantInvuln(session().time, 9_999_999);
  const stats = { ...session().core.derivedStats(), bossDamage: 0, lifesteal: 0 };
  w.hitMonster(w.boss, w.boss.hp - hp, {}, stats);
}, hp);

test('the ring names the missing marks, is on the map, and does not open', async ({ page }) => {
  await begin(page, { rank: true, monarch: false, souls: [1, 2, 3] });
  expect(await read(page, 'world', 'w.sealedGate.label.visible')).toBe(false);
  await atRing(page);
  expect(await read(page, 'world', 'w.sealedGate.label.visible')).toBe(true);
  expect(await read(page, 'world', 'w.sealedGate.key')).toBe('100');
  expect(await read(page, 'world', "w.mapView().markers.filter((m) => m.kind === 'finale').length")).toBe(1);
  await expect.poll(() => promptText(page)).toBe('E: Read the marks');
  await tap(page, 'e');
  await expect.poll(() => logText(page)).toContain('Missing: the Eclipse Monarch beaten, guardian souls 3/5.');
  expect(await active(page, 'finale')).toBe(false);
});

test('falling sends the player home with nothing lost', async ({ page }) => {
  await begin(page, ALL);
  const before = await state(page);
  await enter(page);
  await page.evaluate(() => { (globalThis as any).ascentGame.scene.getScene('finale').player.hp = 0; });
  await expect.poll(() => active(page, 'world')).toBe(true);
  expect(await active(page, 'finale')).toBe(false);
  await expect.poll(() => logText(page)).toContain('The Gate lets you go');
  expect(await read(page, 'ui', 'w.panel')).toBe('none');
  const after = await state(page);
  expect(after.finale).toBeNull();
  for (const k of ['gear', 'tomes', 'materials', 'essence'] as const) expect(after[k]).toEqual(before[k]);
  expect(await read(page, 'world', 'w.player.hp === w.hud().maxHp && !w.dead')).toBe(true);
});

test('a reload in the fight starts at home again', async ({ page }) => {
  await begin(page, ALL);
  await enter(page);
  await page.reload();
  await startGame(page);
  expect(await active(page, 'world')).toBe(true);
  expect(await active(page, 'finale')).toBe(false);
  expect((await state(page)).region).toBe('home');
});

test('three phases, the kneeling, the choice and the ending lead home with the reward, and a reload keeps it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await begin(page, ALL);
  await enter(page);
  expect(await read(page, 'finale', 'w.hud().boss.name')).toBe('The First Climber');
  expect(await read(page, 'finale', 'w.hud().boss.maxHp')).toBe(60000);
  await wound(page, 33000);
  await expect.poll(() => read(page, 'finale', 'w.stage.phase')).toBe(2);
  await wound(page, 13000);
  await expect.poll(() => read(page, 'finale', 'w.stage.phase')).toBe(3);
  await expect.poll(() => read(page, 'finale', 'w.gate.open')).toBe(1);
  // Between two charges the dark falls, then the Climber stands open.
  await expect.poll(() => read(page, 'finale', "w.stage.kind === 'dark'"), { timeout: 30_000 }).toBe(true);
  expect(await read(page, 'finale', 'w.volley.safe.length')).toBeGreaterThanOrEqual(2);
  await expect.poll(() => read(page, 'finale', 'w.stage.open')).toBe(true);
  await wound(page, 0);
  expect(await read(page, 'finale', 'w.stage.kneeling && w.boss.active')).toBe(true);
  expect((await state(page)).finale).toBeNull();
  await expect.poll(() => read(page, 'ui', 'w.panel'), { timeout: 30_000 }).toBe('finale');
  // Closed without an answer: the Climber waits, and E asks again.
  await tap(page, 'Escape');
  await expect.poll(() => promptText(page)).toBe('E: Give your answer');
  await tap(page, 'e');
  await expect.poll(() => read(page, 'ui', 'w.panel')).toBe('finale');
  await tap(page, '1');
  await expect.poll(() => active(page, 'ending')).toBe(true);
  // Paid and saved before the first panel plays.
  const won = await state(page);
  expect(won.finale).toMatchObject({ wins: 1, endings: ['watch'] });
  expect(won.gear.map((g: { baseId: string }) => g.baseId)).toEqual(['climbers_oath']);
  await tap(page, 'x');
  expect(await read(page, 'ending', 'w.panelIndex')).toBe(1);
  await tap(page, 'Escape');
  expect(await read(page, 'ending', 'w.panelIndex')).toBe(3);
  expect(await read(page, 'ending', 'w.cardText()[0]')).toBe('KEEPER OF THE GATE');
  await tap(page, 'x');
  expect(await read(page, 'ending', 'w.cardText()')).toContain('Thank you for playing.');
  await tap(page, 'x');
  await expect.poll(() => active(page, 'world')).toBe(true);
  expect(await active(page, 'ending')).toBe(false);
  await expect.poll(() => read(page, 'world', 'w.sealedGate.key')).toBe('111w');
  await expect.poll(() => promptText(page)).toBe('E: Face the First Climber again');
  await expect.poll(async () => (await state(page)).unlocked).toContain('ten_winters');
  await page.reload();
  await startGame(page);
  expect((await state(page)).finale).toMatchObject({ wins: 1, endings: ['watch'] });
  expect(errors).toEqual([]);
});

test('panels and a new day do not disturb the fight, and a game pad can break the Gate', async ({ page }) => {
  // A fake standard-mapping pad, as in settings.spec.ts.
  await page.addInitScript(() => {
    const pad = {
      id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard',
      get timestamp() { return performance.now(); },
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      axes: [0, 0, 0, 0],
    };
    (window as any).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
  });
  const press = async (i: number) => {
    await page.evaluate((i) => new Promise<void>((done) => {
      const b = (window as any).__pad.buttons[i];
      b.pressed = true;
      b.value = 1;
      const { events } = (globalThis as any).ascentGame;
      events.once('poststep', () => events.once('poststep', () => { b.pressed = false; b.value = 0; done(); }));
    }), i);
    await settle(page, 100);
  };
  await begin(page, ALL);
  await enter(page);
  await wound(page, 50000);
  // The map and the pause panel hold the fight still.
  for (const key of ['m', 'Escape']) {
    await tap(page, key);
    const at = () => read(page, 'finale', '[w.boss.x, w.boss.y, w.volleyMs, w.rest].join()');
    const before = await at();
    await settle(page, 600);
    expect(await at()).toBe(before);
    await tap(page, 'Escape');
    await expect.poll(() => read(page, 'ui', 'w.panel')).toBe('none');
  }
  await page.evaluate(async () => (await import('/src/game/runtime.ts' as string)).session().newDay());
  await settle(page, 300);
  expect(await active(page, 'finale')).toBe(true);
  await wound(page, 0);
  await expect.poll(() => read(page, 'ui', 'w.panel'), { timeout: 30_000 }).toBe('finale');
  // The d-pad reaches the second card, A takes it.
  const focused = () => read(page, 'ui', "w.focus.focused()?.name ?? ''");
  for (const dir of [13, 15, 15]) if ((await focused()) !== 'finale:break') await press(dir);
  expect(await focused()).toBe('finale:break');
  await press(0);
  await expect.poll(() => active(page, 'ending')).toBe(true);
  expect((await state(page)).finale).toMatchObject({ wins: 1, endings: ['break'] });
  await press(9);
  expect(await read(page, 'ending', 'w.panelIndex')).toBe(3);
  await press(0);
  await press(0);
  await expect.poll(() => active(page, 'world')).toBe(true);
  // The new day's gates stand in the home region (the other regions have their own).
  await expect.poll(() => page.evaluate(async () => {
    const s = (await import('/src/game/runtime.ts' as string)).session();
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    const here = new Set(w.map.gateSpawns.map((p: { id: string }) => p.id));
    const due = s.core.state.world.gates.filter((g: { spawnPointId: string }) => here.has(g.spawnPointId)).map((g: { id: string }) => g.id);
    return due.length > 0 && due.sort().join() === [...w.gateSprites.keys()].sort().join();
  })).toBe(true);
});
