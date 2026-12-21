import { afterEach, expect, it } from 'vitest';
import { connectBoard } from '../../src/platform/claude';

afterEach(() => { delete (globalThis as { claude?: unknown }).claude; });

it('hands the board the user and db namespaces from the host', async () => {
  const user = { id: async () => 'u1' };
  const db = { doc: () => ({}), collection: () => ({}) };
  (globalThis as { claude?: unknown }).claude = { use: async (name: string) => (name === 'user' ? user : name === 'db' ? db : null) };
  const host = await connectBoard(100);
  expect(host?.user).toBe(user);
  expect(host?.db).toBe(db);
});

it('is null when the db is unavailable or the host fails', async () => {
  (globalThis as { claude?: unknown }).claude = { use: async (name: string) => (name === 'user' ? {} : null) };
  expect(await connectBoard(100)).toBeNull();
  (globalThis as { claude?: unknown }).claude = { use: async () => { throw { code: 'not_granted' }; } };
  expect(await connectBoard(100)).toBeNull();
  (globalThis as { claude?: unknown }).claude = { use: () => new Promise(() => undefined) };
  expect(await connectBoard(30)).toBeNull();
});