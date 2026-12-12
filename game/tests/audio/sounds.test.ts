import { expect, it } from 'vitest';
import { SOUNDS, type SfxId } from '../../src/audio/sounds';
import { peak, renderVoices } from '../../src/audio/synth';

it.each(Object.keys(SOUNDS) as SfxId[])('%s renders short, audible and within range', (id) => {
  const a = renderVoices(SOUNDS[id], 22050);
  expect(a.length / 22050).toBeLessThan(2);
  expect(peak(a)).toBeGreaterThan(0.05);
  expect(peak(a)).toBeLessThanOrEqual(1);
});

it('has the weapon sounds, each short and not too loud', () => {
  const limits: [SfxId, number, number][] = [
    ['stab', 70, 0.25], ['cleave', 160, 0.3], ['whirl', 120, 0.18], ['thrust', 120, 0.25], ['smash', 200, 0.35],
    ['slam', 450, 0.4], ['bowDraw', 300, 0.12], ['arrowShot', 120, 0.25], ['arrowHit', 60, 0.25], ['chargeReady', 160, 0.18],
  ];
  for (const [id, ms, vol] of limits) {
    const voices = SOUNDS[id];
    expect(voices, id).toBeDefined();
    for (const v of voices) {
      expect((v.at ?? 0) + v.ms, id).toBeLessThanOrEqual(ms);
      expect(v.vol, id).toBeLessThanOrEqual(vol);
    }
    expect(peak(renderVoices(voices, 22050)), id).toBeLessThan(0.95);
  }
});

it('gives each weapon skill its own short sound', () => {
  const ids: SfxId[] = ['skDashStrike', 'skBladeStorm', 'skShadowStep', 'skKnives', 'skWhirlwind', 'skCleaver',
    'skLance', 'skImpale', 'skQuake', 'skLeap', 'skVolley', 'skRain'];
  for (const id of ids) {
    const a = renderVoices(SOUNDS[id], 22050);
    expect(a.length / 22050, id).toBeLessThan(0.7);
    expect(peak(a), id).toBeLessThan(0.95);
  }
  expect(new Set(ids.map((id) => JSON.stringify(SOUNDS[id]))).size).toBe(ids.length);
});
