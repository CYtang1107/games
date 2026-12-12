import { expect, test, type Page } from '@playwright/test';
import { startGame } from './start';

// A fake claude.ai host with only the 'sample' capability: use('user') and use('db') give null,
// so the game plays offline with browser saves, and asks Claude only to name new skills.
type Mode = 'ok' | 'reject' | 'slow';

const RUNTIME = '/src/game/runtime.ts';
const REPLY = { name: 'Ironfall Rush', description: 'Carve a line straight through your foes.', why: 'Your sword has done most of the talking.' };

async function host(page: Page, mode: Mode): Promise<void> {
  await page.addInitScript(([m, reply]) => {
    const w = window as any;
    w.__asked = [];
    const json = (input: string, opts?: { modelTier?: string }) => {
      w.__asked.push({ input, tier: opts?.modelTier });
      if (m === 'reject') return Promise.reject({ code: 'unknown', message: 'Something went wrong.' });
      if (m === 'slow') return new Promise(() => {});
      return Promise.resolve(reply);
    };
    const sample = Object.assign(async () => ({ text: '', truncated: false }), { json });
    w.claude = { use: async (name: string) => (name === 'sample' ? sample : null) };
  }, [mode, REPLY] as const);
}

/** 100 sword hits: crosses the first sword threshold, so the System grants a sword move. */
async function earnSwordSkill(page: Page): Promise<{ id: string; name: string; action: string }> {
  return page.evaluate(async (url) => {
    const s = (await import(url)).session();
    for (let i = 0; i < 100; i++) s.send({ type: 'WeaponHit', weapon: 'sword' });
    const k = s.core.state.skills.at(-1);
    return { id: k.id, name: k.name, action: k.action };
  }, RUNTIME);
}

const skill = (page: Page, id: string) => page.evaluate(async ([url, sid]) => {
  const k = (await import(url!)).session().core.state.skills.find((x: { id: string }) => x.id === sid);
  return { name: k.name as string, description: k.description as string | undefined };
}, [RUNTIME, id] as const);

const asked = (page: Page) => page.evaluate(() => (window as any).__asked as { input: string; tier: string }[]);

async function tapKey(page: Page, key: string): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(120);
  await page.keyboard.up(key);
}

test('a new sword skill gets an AI name, and the weapon skill casts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await host(page, 'ok');
  await page.goto('/');
  await startGame(page);

  const gained = await earnSwordSkill(page);
  expect(['Dash Strike', 'Blade Storm']).toContain(gained.action);
  await expect.poll(() => skill(page, gained.id), { timeout: 10_000 }).toEqual({ name: REPLY.name, description: REPLY.description });
  const calls = await asked(page);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.tier).toBe('quick');
  expect(calls[0]!.input).toContain('mostly with the sword (100% of weapon hits)');
  expect(calls[0]!.input).toContain(gained.action);
  // The System log says so.
  await expect.poll(() => page.evaluate(() => {
    const ui = (globalThis as any).ascentGame.scene.getScene('ui');
    return (ui.log as { text: string }[]).map((l) => l.text).join('\n');
  })).toContain(`The System names your skill: ${REPLY.name}.`);
  // The page can ask Claude, so the System panel offers the AI names toggle.
  expect(await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').aiAvailable)).toBe(true);

  // The new move sits on hotkey 1: pressing 1 casts it, and its cooldown starts.
  const slot = await page.evaluate(async (url) => (await import(url)).session().core.state.hotkeys.indexOf(
    (await import(url)).session().core.state.skills.at(-1).id), RUNTIME);
  expect(slot).toBeGreaterThanOrEqual(0);
  await tapKey(page, String(slot + 1));
  await expect.poll(() => page.evaluate(async ([url, id]) => {
    const s = (await import(url!)).session();
    return s.cooldowns.remaining(id, s.time) as number;
  }, [RUNTIME, gained.id] as const)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

for (const mode of ['reject', 'slow'] as const) {
  test(`a ${mode === 'reject' ? 'failing' : 'slow'} reply keeps the built-in name`, async ({ page }) => {
    await host(page, mode);
    await page.goto('/');
    await startGame(page);
    const gained = await earnSwordSkill(page);
    await expect.poll(async () => (await asked(page)).length).toBe(1);
    // Past the 8 s limit.
    await page.waitForTimeout(mode === 'slow' ? 9000 : 1000);
    expect((await skill(page, gained.id)).name).toBe(gained.name);
    expect((await skill(page, gained.id)).description).toBeUndefined();
  });
}
