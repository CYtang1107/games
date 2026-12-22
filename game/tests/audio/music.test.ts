import { describe, expect, it } from 'vitest';
import { composeSong, loopSeconds, renderSong, renderSongSliced, SONGS, type TrackId } from '../../src/audio/music';
import { peak } from '../../src/audio/synth';

const SR = 8000; // low rate keeps the tests fast; the game uses 22050

it('has the three new tracks', () => {
  expect(Object.keys(SONGS).sort()).toEqual(['ash', 'boss', 'coast', 'day', 'gate', 'night', 'title', 'tower']);
  expect(SONGS.title.drums).toBeNull();
  expect(SONGS.tower.arp?.rate).toBe(16);
  expect(SONGS.ash.bass.pattern).toBe('walk');
});

describe.each(Object.keys(SONGS) as TrackId[])('%s', (id) => {
  const spec = SONGS[id];
  it('loops after a whole number of bars', () => {
    expect(renderSong(spec, SR).length).toBe(Math.round(loopSeconds(spec) * SR));
    expect(loopSeconds(spec)).toBeGreaterThan(10);
    expect(loopSeconds(spec)).toBeLessThan(32);
  });
  it('keeps every note inside the loop', () => {
    for (const e of composeSong(spec)) {
      expect(e.t).toBeGreaterThanOrEqual(0);
      expect(e.t).toBeLessThan(loopSeconds(spec));
    }
  });
  it('is audible, within -1..1, and the same every time', () => {
    const a = renderSong(spec, SR);
    const rms = Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
    expect(rms).toBeGreaterThan(0.03);
    expect(peak(a)).toBeLessThanOrEqual(1);
    expect(renderSong(spec, SR)).toEqual(a);
  });
});

it('has a bass note on every beat', () => {
  const spec = SONGS.night;
  const bass = composeSong(spec).filter((e) => e.part === 'bass');
  expect(bass.length).toBe(spec.chords.length * 4);
});

it('renders the same loop in slices as in one go, pausing between slices', async () => {
  let pauses = 0;
  const sliced = await renderSongSliced(SONGS.day, SR, async () => { pauses++; }, 0);
  expect(sliced).toEqual(renderSong(SONGS.day, SR));
  expect(pauses).toBeGreaterThan(10);
});
