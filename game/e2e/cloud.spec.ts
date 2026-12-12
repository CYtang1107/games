import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

// A fake claude.ai host: window.claude.use('user' | 'db'). The cloud documents live in
// sessionStorage, so they survive a reload of the same tab, like the real cloud would.
interface Seed {
  claude: boolean;
  cloud?: Record<string, unknown>;
  local?: Record<string, string>;
}

const DOC = 'data/users/u_test/save';
const RUNTIME = '/src/game/runtime.ts';
const CLOUD = '/src/platform/cloudSave.ts';

async function host(page: Page, seed: Seed): Promise<void> {
  await page.addInitScript((s: Seed) => {
    const w = window as any;
    if (!sessionStorage.getItem('__seeded')) {
      sessionStorage.setItem('__seeded', '1');
      localStorage.clear();
      for (const [k, v] of Object.entries(s.local ?? {})) localStorage.setItem(k, v);
      sessionStorage.setItem('__cloud', JSON.stringify(s.cloud ?? {}));
    }
    if (!s.claude) return;
    const cloud: Record<string, unknown> = JSON.parse(sessionStorage.getItem('__cloud') ?? '{}');
    w.__cloud = cloud;
    w.__paths = [];
    w.claude = {
      use: async (name: string) => {
        if (name === 'user') return { me: async () => ({ id: 'u_test', name: 'Test Player' }) };
        if (name === 'db') {
          return {
            doc: (path: string) => {
              w.__paths.push(path);
              return {
                get: async () => ({ exists: path in cloud, data: () => cloud[path], metadata: { fromCache: false } }),
                set: async (body: unknown) => {
                  cloud[path] = JSON.parse(JSON.stringify(body));
                  sessionStorage.setItem('__cloud', JSON.stringify(cloud));
                },
              };
            },
          };
        }
        return null;
      },
    };
  }, seed);
}

const titleTexts = (page: Page) => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('title').texts() as string[]);
const titlePhase = (page: Page) => page.evaluate(() => (globalThis as any).ascentGame?.scene.getScene('title')?.phase as string | undefined);
const level = (page: Page) => page.evaluate(async (url) => (await import(url)).session().core.state.player.level as number, RUNTIME);
const cloudDoc = (page: Page) => page.evaluate((p) => (window as any).__cloud?.[p] ?? null, DOC);

/** Save now and push the save to the cloud at once (what hiding the page does). */
async function saveAndFlush(page: Page): Promise<void> {
  await page.evaluate(async ([rt, cs]) => {
    (await import(rt)).session().save();
    await (await import(cs)).activeSaver().flush();
  }, [RUNTIME, CLOUD]);
}

async function tap(page: Page, key: string): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(120);
  await page.keyboard.up(key);
}

let firstSave = '';
let level7: unknown = null;

test.describe.serial('title screen and cloud save', () => {
  test('first visit signed in: a new game is kept in the cloud', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await host(page, { claude: true });
    await page.goto('/');
    await expect.poll(() => titlePhase(page), { timeout: 15_000 }).toBe('ready');
    const texts = await titleTexts(page);
    expect(texts).toContain('Signed in as Test Player');
    expect(texts).toContain('Progress saves to your Claude account');
    await startGame(page);
    await page.waitForTimeout(500);
    await saveAndFlush(page);
    const doc = await cloudDoc(page);
    expect(doc).toMatchObject({ v: 1, dayClock: expect.any(String) });
    expect(typeof doc.save).toBe('string');
    expect(doc.summary.level).toBeGreaterThanOrEqual(1);
    expect(await page.evaluate(() => (window as any).__paths)).toContain(DOC);
    expect(await page.evaluate(() => localStorage.getItem('ascent.cloud.synced'))).toMatch(/^[0-9a-f]{8}$/);
    firstSave = doc.save;

    // A level-7 hero for the next tests.
    await page.evaluate(async (url) => { (await import(url)).session().core.state.player.level = 7; }, RUNTIME);
    await saveAndFlush(page);
    level7 = await cloudDoc(page);
    expect((level7 as any).summary.level).toBe(7);
    expect(errors).toEqual([]);
  });

  test('cloud only: a new browser continues the cloud hero', async ({ page }) => {
    await host(page, { claude: true, cloud: { [DOC]: level7 } });
    await page.goto('/');
    await expect.poll(() => titlePhase(page), { timeout: 15_000 }).toBe('ready');
    expect((await titleTexts(page)).some((s) => s.startsWith('Lv 7 '))).toBe(true);
    await startGame(page);
    expect(await level(page)).toBe(7);
  });

  test('both changed: the player picks this browser and the cloud takes it', async ({ page }) => {
    await host(page, {
      claude: true,
      cloud: { [DOC]: level7 },
      local: { 'ascent.save.a': firstSave, 'ascent.save.latest': 'ascent.save.a', 'ascent.savedAt': String(Date.now() - 5 * 60_000) },
    });
    await page.goto('/');
    await expect.poll(() => titlePhase(page), { timeout: 15_000 }).toBe('pick');
    const texts = await titleTexts(page);
    expect(texts).toContain('The other one will be replaced.');
    expect(texts).toContain('Saved 5 min ago');
    await tap(page, 'ArrowRight');
    await tap(page, 'Enter');
    await expect.poll(() => titlePhase(page)).toBe('ready');
    await startGame(page);
    expect(await level(page)).toBe(1);
    await expect.poll(async () => (await cloudDoc(page))?.summary.level).toBe(1);
  });

  test('offline: no Claude host, saves stay in the browser and Continue works', async ({ page }) => {
    await host(page, { claude: false, local: { 'ascent.save.a': firstSave, 'ascent.save.latest': 'ascent.save.a' } });
    await page.goto('/');
    await expect.poll(() => titlePhase(page), { timeout: 15_000 }).toBe('ready');
    const texts = await titleTexts(page);
    expect(texts).toContain('Playing offline: progress saves in this browser');
    expect(texts.some((s) => s.startsWith('Lv 1 '))).toBe(true);
    await startGame(page);
    expect(await level(page)).toBe(1);
    expect(await page.evaluate(async (url) => (await import(url)).activeSaver(), CLOUD)).toBeNull();
  });
});
