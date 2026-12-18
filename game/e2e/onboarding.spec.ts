import { expect, test, type Page } from '@playwright/test';
import { skipIntro, startGame } from './start';

const RUNTIME = '/src/game/runtime.ts';
const game = (page: Page, expr: string) =>
  page.evaluate(new Function(`const g = globalThis.ascentGame; return (${expr});`) as () => unknown);
const core = <T>(page: Page, fn: string) =>
  page.evaluate(async ([url, body]) => {
    const rt = await import(/* @vite-ignore */ url!);
    return new Function('c', `return (${body});`)(rt.session().core);
  }, [RUNTIME, fn]) as Promise<T>;

async function hold(page: Page, key: string, ms = 120): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

async function titleReady(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    return !!g && g.scene.isActive('title') && g.scene.getScene('title').phase === 'ready';
  }, undefined, { timeout: 20_000 });
}

test('a new game opens on the story intro; a key moves on and Esc skips to the world', async ({ page }) => {
  await page.goto('/');
  await titleReady(page);
  await hold(page, 'Enter');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('intro'));
  expect(await game(page, "g.scene.isActive('world')")).toBe(false);
  expect(await game(page, "g.scene.getScene('intro').panelIndex")).toBe(0);
  await hold(page, 'x');
  await expect.poll(() => game(page, "g.scene.getScene('intro').panelIndex")).toBe(1);
  await skipIntro(page);
  expect(await core(page, 'c.state.world.introSeen')).toBe(true);
  // The first quest card stands where the goal line was.
  await expect.poll(() => game(page, "g.scene.getScene('ui').questCard.visible")).toBe(true);
  expect(await game(page, "g.scene.getScene('ui').questCard.text")).toContain('[QUEST]');
  expect(await game(page, "g.scene.getScene('ui').guide.visible")).toBe(false);
  // A reload continues the save: no intro this time.
  await page.reload();
  await startGame(page);
  expect(await game(page, "g.scene.isActive('intro')")).toBe(false);
});

test('walking six tiles finishes the first quest and pays 10 Essence', async ({ page }) => {
  await page.goto('/');
  await startGame(page);
  expect(await core(page, 'c.state.tutorial.step')).toBe(0);
  const essence = await core<number>(page, 'c.state.loot.essence');
  await page.keyboard.down('d');
  await expect.poll(() => core(page, 'c.state.tutorial.step'), { timeout: 8000 }).toBe(1);
  await page.keyboard.up('d');
  expect(await core(page, 'c.state.loot.essence')).toBe(essence + 10);
  await expect.poll(() => game(page, "g.scene.getScene('ui').questCard.text")).toContain('dummy');
});

test('three hits on the training dummy finish the strike quest, with no XP or tags', async ({ page }) => {
  await page.goto('/');
  await startGame(page);
  await core(page, '(c.state.tutorial.step = 1)');
  const before = await core<string>(page, 'JSON.stringify([c.state.player.xp, c.state.behaviour.tags, c.state.tally ?? {}])');
  await page.evaluate(() => {
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    w.player.setPosition(w.dummy.x - 14, w.dummy.y);
    w.player.facing.set(1, 0);
  });
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(650); // past the attack cooldown
    await hold(page, ' ');
  }
  await expect.poll(() => core(page, 'c.state.tutorial.step')).toBe(2);
  // The dummy never dies, and its hits feed no XP, tags or play counts.
  expect(await game(page, "g.scene.getScene('world').dummy.active")).toBe(true);
  expect(await core(page, 'JSON.stringify([c.state.player.xp, c.state.behaviour.tags, c.state.tally ?? {}])')).toBe(before);
});

test('a save from before the intro continues with no intro and no quest card', async ({ page }) => {
  await page.goto('/');
  await titleReady(page);
  await page.evaluate(async (url) => {
    const { newGameState } = await import(/* @vite-ignore */ url);
    const s = newGameState(42);
    s.version = 11;
    delete s.tutorial;
    delete s.world.introSeen;
    localStorage.setItem('ascent.save.a', JSON.stringify(s));
    localStorage.setItem('ascent.save.latest', 'ascent.save.a');
  }, '/src/core/state.ts');
  await page.reload();
  await titleReady(page);
  await hold(page, 'Enter');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('world'), undefined, { timeout: 15_000 });
  expect(await game(page, "g.scene.isActive('intro')")).toBe(false);
  expect(await core(page, 'JSON.stringify(c.state.tutorial)')).toBe(JSON.stringify({ step: 9, done: true }));
  await page.waitForTimeout(300);
  expect(await game(page, "g.scene.getScene('ui').questCard.visible")).toBe(false);
});

test('Replay intro in the pause journal plays it and returns to the journal', async ({ page }) => {
  await page.goto('/');
  await startGame(page);
  await hold(page, 'Escape', 100);
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isPaused('world'));
  const canvas = (await page.locator('canvas').boundingBox())!;
  const k = canvas.width / 480;
  await page.mouse.click(canvas.x + 250 * k, canvas.y + 241 * k);
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('intro'));
  // Esc skips the replay and leaves the journal open, the world still paused.
  await hold(page, 'Escape');
  await page.waitForFunction(() => !(globalThis as any).ascentGame.scene.isActive('intro'));
  expect(await game(page, "g.scene.getScene('ui').panel")).toBe('pause');
  expect(await game(page, "g.scene.isPaused('world')")).toBe(true);
  await hold(page, 'Escape');
  await expect.poll(() => game(page, "g.scene.getScene('ui').panel")).toBe('none');
});
