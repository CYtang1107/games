import { describe, expect, it } from 'vitest';
import { AUDIO_KEY, DEFAULT_AUDIO, readAudio, stepVolume, writeAudio } from '../../src/audio/settings';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('audio settings', () => {
  it('starts at music 50%, effects 75%, not muted', () => {
    expect(readAudio(store())).toEqual({ music: 0.5, sfx: 0.75, muted: false });
    expect(DEFAULT_AUDIO).toEqual({ music: 0.5, sfx: 0.75, muted: false });
  });
  it('round-trips through the store', () => {
    const s = store();
    writeAudio(s, { music: 0.25, sfx: 1, muted: true });
    expect(readAudio(s)).toEqual({ music: 0.25, sfx: 1, muted: true });
  });
  it('ignores damaged or out-of-range values', () => {
    const s = store();
    s.m.set(AUDIO_KEY, '{"music":7,"sfx":"x","muted":1}');
    expect(readAudio(s)).toEqual(DEFAULT_AUDIO);
    s.m.set(AUDIO_KEY, 'not json');
    expect(readAudio(s)).toEqual(DEFAULT_AUDIO);
  });
  it('steps by a quarter and stops at the ends', () => {
    expect(stepVolume(0.5, 1)).toBe(0.75);
    expect(stepVolume(1, 1)).toBe(1);
    expect(stepVolume(0, -1)).toBe(0);
    expect(stepVolume(0.3, -1)).toBe(0.25);
  });
});
