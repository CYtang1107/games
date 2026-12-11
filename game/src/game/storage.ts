import { memoryStore, type SaveStore } from '../core/save';

/**
 * localStorage when the browser allows it, otherwise an in-memory store.
 * `persistent` is false when saves will not survive closing the page.
 */
export function safeStore(
  get: () => Storage | undefined = () => globalThis.localStorage,
): { store: SaveStore; persistent: boolean } {
  try {
    const ls = get();
    if (!ls) return { store: memoryStore(), persistent: false };
    const probe = '__ascent_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return {
      store: { getItem: (k) => ls.getItem(k), setItem: (k, v) => ls.setItem(k, v) },
      persistent: true,
    };
  } catch {
    return { store: memoryStore(), persistent: false };
  }
}
