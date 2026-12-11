/** The world camera's zoom (the HUD never zooms). Kept in the browser, not in the save, like the day clock. */
export const ZOOM_KEY = 'ascent.zoom';
export const ZOOM_LEVELS: readonly number[] = [1, 1.5, 2];
export const DEFAULT_ZOOM = 1.5;

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export function readZoom(store: Pick<Store, 'getItem'>): number {
  const z = Number(store.getItem(ZOOM_KEY));
  return ZOOM_LEVELS.includes(z) ? z : DEFAULT_ZOOM;
}

export function writeZoom(store: Pick<Store, 'setItem'>, zoom: number): void {
  try {
    store.setItem(ZOOM_KEY, String(zoom));
  } catch {
    // Storage is full or blocked: the zoom just is not remembered.
  }
}

/** One step in (+1) or out (-1), stopping at the ends. */
export function stepZoom(current: number, dir: 1 | -1): number {
  const i = ZOOM_LEVELS.indexOf(current);
  const from = i === -1 ? ZOOM_LEVELS.indexOf(DEFAULT_ZOOM) : i;
  return ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, from + dir))]!;
}
