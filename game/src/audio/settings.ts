/** Music and effects volume, and mute. Kept in the browser (like zoom and language), not in the save. */
export const AUDIO_KEY = 'ascent.audio';
export interface AudioSettings { music: number; sfx: number; muted: boolean }
export const DEFAULT_AUDIO: AudioSettings = Object.freeze({ music: 0.5, sfx: 0.75, muted: false });

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const level = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 1;

export function readAudio(store: Pick<Store, 'getItem'>): AudioSettings {
  try {
    const v = JSON.parse(store.getItem(AUDIO_KEY) ?? 'null') as Partial<AudioSettings> | null;
    if (v && level(v.music) && level(v.sfx) && typeof v.muted === 'boolean') return { music: v.music, sfx: v.sfx, muted: v.muted };
  } catch {
    // Damaged: fall back to the defaults.
  }
  return { ...DEFAULT_AUDIO };
}

export function writeAudio(store: Pick<Store, 'setItem'>, a: AudioSettings): void {
  try {
    store.setItem(AUDIO_KEY, JSON.stringify(a));
  } catch {
    // Storage full or blocked: the setting lasts until the page closes.
  }
}

/** One quarter up or down, snapped to quarters, stopping at 0 and 1. */
export const stepVolume = (v: number, dir: 1 | -1): number =>
  Math.max(0, Math.min(1, (dir > 0 ? Math.floor(v * 4 + 1e-9) + 1 : Math.ceil(v * 4 - 1e-9) - 1) / 4));
