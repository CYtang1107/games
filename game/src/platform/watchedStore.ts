import { SAVE_KEYS, type SaveStore } from '../core/save';
import { DAY_CLOCK_KEY, GATE_RUN_KEY } from '../game/session';

/** Keys whose writes change what the cloud copy holds. Settings and the sync record are not among them. */
const WATCHED = new Set<string>([SAVE_KEYS.a, SAVE_KEYS.b, DAY_CLOCK_KEY, GATE_RUN_KEY]);

/** A store that writes through, then calls onWrite(key) for writes to the save slots, day clock and gate run. */
export function watchStore(store: SaveStore, onWrite: (key: string) => void): SaveStore {
  return {
    getItem: (k) => store.getItem(k),
    setItem: (k, v) => {
      store.setItem(k, v);
      if (WATCHED.has(k)) onWrite(k);
    },
  };
}
