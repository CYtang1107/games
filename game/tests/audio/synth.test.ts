import { describe, expect, it } from 'vitest';
import { midiHz, peak, renderVoices, type Voice } from '../../src/audio/synth';

const SR = 22050;
const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);

describe('renderVoices', () => {
  it('is as long as the latest voice ends', () => {
    const v: Voice[] = [{ wave: 'square', from: 440, ms: 100, vol: 0.3 }, { wave: 'noise', from: 2000, at: 50, ms: 100, vol: 0.2 }];
    expect(renderVoices(v, SR).length).toBe(Math.ceil((150 / 1000) * SR));
  });
  it('makes sound and stays within -1..1', () => {
    for (const wave of ['square', 'triangle', 'saw', 'sine', 'noise'] as const) {
      const a = renderVoices([{ wave, from: 300, to: 900, ms: 200, vol: 0.9 }], SR);
      expect(rms(a), wave).toBeGreaterThan(0.02);
      expect(peak(a), wave).toBeLessThanOrEqual(1);
    }
  });
  it('scales a too-loud mix down to a peak of 1', () => {
    const loud = Array.from({ length: 4 }, () => ({ wave: 'square' as const, from: 220, ms: 100, vol: 0.9 }));
    expect(peak(renderVoices(loud, SR))).toBeLessThanOrEqual(1);
  });
  it('fades out at the end and is the same every time', () => {
    const v: Voice[] = [{ wave: 'noise', from: 3000, ms: 120, vol: 0.5 }];
    const a = renderVoices(v, SR);
    expect(Math.abs(a[a.length - 1]!)).toBeLessThan(0.01);
    expect(renderVoices(v, SR)).toEqual(a);
  });
});

describe('midiHz', () => {
  it('maps A4 to 440 Hz and an octave to double', () => {
    expect(midiHz(69)).toBeCloseTo(440);
    expect(midiHz(81)).toBeCloseTo(880);
  });
});
