# Plan 3: sound and music: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Code-generated retro chiptune music (day, night, gate, boss) and sound effects for every action, with Music and Effects volume in the System panel and N to mute.

**Architecture:**
- Pure sample generators live in `src/audio/`. Each is unit-tested:
  - `synth.ts`: voices into samples;
  - `music.ts`: a seeded composer and loop renderer;
  - `sounds.ts`: the effect recipes;
  - `settings.ts`: volume settings;
  - `choose.ts`: track choice and notice sounds.
- `src/audio/player.ts` is the only browser glue. It owns one `AudioContext`, unlocks it on the first click or key press, caches rendered buffers, and plays them through music and effects gains.
- Scenes call `sfx(id)`. `UIScene` picks the music track each frame.
- Spec: `docs/superpowers/specs/2026-12-12-sound-music-design.md`.

**Tech Stack:** TypeScript, Phaser 3.90, Web Audio API, Vitest, Playwright (installed Edge; never run `npx playwright install`).

**Rules for every task:**
- Work in `game/`.
- Files mix CRLF and LF line endings. Keep each file's own endings.
- Never commit `.impeccable/` or `.claude/`. Do not push.
- `README.md` is cp1252: add ASCII only.
- Do not change `src/core`.
- Commit messages end with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before each commit, run `npm test` and `npx tsc --noEmit`. From Task 4 on, also run `npm run e2e`.

---

### Task 1: The synth

**Files:**
- Create: `src/audio/synth.ts`
- Test: `tests/audio/synth.test.ts`

- [ ] **Step 1: Write the failing tests.**

```ts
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
```

- [ ] **Step 2: Run the tests and check that they fail.**

- [ ] **Step 3: Implement `src/audio/synth.ts`.**

```ts
/** A tiny chiptune synth: voices (oscillator + envelope) mixed into mono samples. Pure, so it can be tested. */
export type Wave = 'square' | 'triangle' | 'saw' | 'sine' | 'noise';

export interface Voice {
  wave: Wave;
  /** Frequency in Hz at the start; for noise, how often the value changes. */
  from: number;
  /** Frequency at the end (a slide), default `from`. */
  to?: number;
  /** Start time in ms, default 0. */
  at?: number;
  /** Length in ms. */
  ms: number;
  /** Peak level, 0..1. */
  vol: number;
  /** Square-wave duty, default 0.5. */
  duty?: number;
  /** Attack in ms, default 3. */
  attack?: number;
  /** Decay shape after the attack: level = (1 - p)^curve. Default 1.5; below 1 rings longer. */
  curve?: number;
}

export const midiHz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

export function peak(a: Float32Array): number {
  let p = 0;
  for (const x of a) p = Math.max(p, Math.abs(x));
  return p;
}

/** One oscillator sample for phase 0..1. Noise is handled by the caller. */
function osc(wave: Exclude<Wave, 'noise'>, phase: number, duty: number): number {
  switch (wave) {
    case 'square': return phase < duty ? 1 : -1;
    case 'triangle': return phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase;
    case 'saw': return 2 * phase - 1;
    case 'sine': return Math.sin(2 * Math.PI * phase);
  }
}

/** Add one voice into `out`, starting at sample `start` (wrapping past the end when `wrap` is set). */
export function addVoice(out: Float32Array, v: Voice, sampleRate: number, start: number, wrap = false, seed = 1): void {
  const n = Math.max(1, Math.round((v.ms / 1000) * sampleRate));
  const attack = Math.max(1, Math.round(((v.attack ?? 3) / 1000) * sampleRate));
  const curve = v.curve ?? 1.5;
  const duty = v.duty ?? 0.5;
  const from = v.from;
  const to = v.to ?? v.from;
  let phase = 0;
  let noise = 0;
  let rng = seed >>> 0 || 1;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const f = from * (to / from) ** p; // exponential slide sounds even to the ear
    const env = i < attack ? i / attack : (1 - (i - attack) / Math.max(1, n - attack)) ** curve;
    let s: number;
    if (v.wave === 'noise') {
      // A new random value each time the noise "clock" ticks (every sample when it runs faster than the rate).
      phase += f / sampleRate;
      if (i === 0 || phase >= 1) {
        phase %= 1;
        rng = (rng * 1664525 + 1013904223) >>> 0;
        noise = rng / 2 ** 31 - 1;
      }
      s = noise;
    } else {
      s = osc(v.wave, phase, duty);
      phase = (phase + f / sampleRate) % 1;
    }
    let j = start + i;
    if (j >= out.length) {
      if (!wrap) break;
      j %= out.length;
    }
    out[j]! += s * env * v.vol;
  }
}

/** Mix voices into one buffer, as long as the latest voice ends. A mix louder than 1 is scaled down. */
export function renderVoices(voices: readonly Voice[], sampleRate: number): Float32Array {
  const endMs = Math.max(...voices.map((v) => (v.at ?? 0) + v.ms));
  const out = new Float32Array(Math.ceil((endMs / 1000) * sampleRate));
  voices.forEach((v, k) => addVoice(out, v, sampleRate, Math.round(((v.at ?? 0) / 1000) * sampleRate), false, k + 1));
  const p = peak(out);
  if (p > 1) for (let i = 0; i < out.length; i++) out[i]! /= p;
  return out;
}
```

- [ ] **Step 4: Run every check.** Run `npm test` and `npx tsc --noEmit`.

- [ ] **Step 5: Commit.** Message: `feat(audio): chiptune synth (square, triangle, saw, sine, noise)`.

---

### Task 2: Music: composer and loop renderer

**Files:**
- Create: `src/audio/music.ts`
- Test: `tests/audio/music.test.ts`

- [ ] **Step 1: Write the failing tests.**

```ts
import { describe, expect, it } from 'vitest';
import { composeSong, loopSeconds, renderSong, SONGS, type TrackId } from '../../src/audio/music';
import { peak } from '../../src/audio/synth';

const SR = 8000; // low rate keeps the tests fast; the game uses 22050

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
```

- [ ] **Step 2: Run the tests and check that they fail.**

- [ ] **Step 3: Implement `src/audio/music.ts`.**

```ts
import { addVoice, midiHz, peak, type Voice, type Wave } from './synth';

/** Original music: each track is composed from a chord progression by a seeded generator. */
export type TrackId = 'day' | 'night' | 'gate' | 'boss';

interface Part { wave: Wave; vol: number; duty?: number }
export interface SongSpec {
  bpm: number;
  /** MIDI note of the key's tonic, in the bass octave. */
  root: number;
  scale: 'major' | 'minor';
  /** Scale degree (0 = tonic) of the chord for each bar, one per bar. */
  chords: number[];
  seed: number;
  lead: Part & { density: number };
  bass: Part & { pattern: 'root' | 'pulse' | 'walk' };
  arp: (Part & { rate: 8 | 16 }) | null;
  drums: { vol: number; pattern: 'calm' | 'drive' } | null;
}

export const SONGS: Record<TrackId, SongSpec> = {
  day: {
    bpm: 112, root: 48, scale: 'major', chords: [0, 4, 5, 3, 0, 4, 3, 4], seed: 11,
    lead: { wave: 'square', vol: 0.16, duty: 0.5, density: 0.55 },
    bass: { wave: 'triangle', vol: 0.3, pattern: 'walk' },
    arp: { wave: 'square', vol: 0.05, duty: 0.25, rate: 16 },
    drums: { vol: 0.16, pattern: 'calm' },
  },
  night: {
    bpm: 84, root: 45, scale: 'minor', chords: [0, 5, 3, 4, 0, 5, 3, 0], seed: 23,
    lead: { wave: 'triangle', vol: 0.2, density: 0.35 },
    bass: { wave: 'triangle', vol: 0.24, pattern: 'root' },
    arp: { wave: 'triangle', vol: 0.07, rate: 8 },
    drums: null,
  },
  gate: {
    bpm: 96, root: 38, scale: 'minor', chords: [0, 0, 5, 4, 0, 0, 3, 4], seed: 37,
    lead: { wave: 'square', vol: 0.11, duty: 0.125, density: 0.3 },
    bass: { wave: 'triangle', vol: 0.3, pattern: 'pulse' },
    arp: null,
    drums: { vol: 0.14, pattern: 'calm' },
  },
  boss: {
    bpm: 144, root: 40, scale: 'minor', chords: [0, 5, 3, 4, 0, 5, 6, 4], seed: 53,
    lead: { wave: 'square', vol: 0.14, duty: 0.5, density: 0.75 },
    bass: { wave: 'saw', vol: 0.14, pattern: 'pulse' },
    arp: { wave: 'square', vol: 0.045, duty: 0.25, rate: 16 },
    drums: { vol: 0.22, pattern: 'drive' },
  },
};

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

export interface NoteEvent { t: number; dur: number; part: 'lead' | 'bass' | 'arp' | 'drum'; voice: Voice }

export const loopSeconds = (s: SongSpec): number => (s.chords.length * 4 * 60) / s.bpm;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** MIDI note for a scale degree (any integer; 7 = an octave up) in the song's key. */
function degree(s: SongSpec, d: number, octave = 0): number {
  const sc = SCALES[s.scale];
  const o = Math.floor(d / 7);
  return s.root + 12 * (o + octave) + sc[((d % 7) + 7) % 7]!;
}

/** Every note of the loop, in seconds from its start. */
export function composeSong(s: SongSpec): NoteEvent[] {
  const r = rng(s.seed);
  const beat = 60 / s.bpm;
  const eighth = beat / 2;
  const out: NoteEvent[] = [];
  const tone = (t: number, dur: number, part: NoteEvent['part'], p: Part, midi: number) =>
    out.push({ t, dur, part, voice: { wave: p.wave, from: midiHz(midi), ms: dur * 1000, vol: p.vol, duty: p.duty, attack: 4, curve: 0.6 } });

  // A two-bar rhythm motif for the lead, reused through the song so it sounds like a tune.
  const motif: boolean[] = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? r() < 0.9 : r() < s.lead.density));
  let leadDeg = 7; // around the middle of the lead range

  s.chords.forEach((c, bar) => {
    const t0 = bar * 4 * beat;
    // Bass: one note per beat.
    for (let b = 0; b < 4; b++) {
      const d = s.bass.pattern === 'walk' ? c + [0, 2, 4, 2][b]! : s.bass.pattern === 'pulse' ? c + (b % 2) * 4 : c;
      tone(t0 + b * beat, beat * 0.9, 'bass', s.bass, degree(s, d));
    }
    // Arpeggio over the chord tones.
    if (s.arp) {
      const step = s.arp.rate === 16 ? beat / 4 : beat / 2;
      const tones = [0, 2, 4, 7];
      for (let k = 0; k < 4 * beat / step - 0.001; k++) tone(t0 + k * step, step * 0.8, 'arp', s.arp, degree(s, c + tones[k % 4]!, 2));
    }
    // Lead: chord tones on beats, steps between them, ending the loop on the tonic.
    const slots = motif.slice((bar % 2) * 8, (bar % 2) * 8 + 8);
    slots.forEach((on, k) => {
      if (!on) return;
      let len = 1;
      while (k + len < 8 && !slots[k + len] && len < 4) len++;
      const last = bar === s.chords.length - 1 && k === slots.lastIndexOf(true);
      if (last) leadDeg = 7;
      else if (k % 2 === 0) {
        const chordTones = [c, c + 2, c + 4, c + 7, c + 9].filter((d) => d >= 3 && d <= 12);
        leadDeg = chordTones.reduce((best, d) => (Math.abs(d - leadDeg) < Math.abs(best - leadDeg) ? d : best), chordTones[0] ?? 7);
      } else leadDeg = Math.max(3, Math.min(12, leadDeg + (r() < 0.5 ? -1 : 1)));
      tone(t0 + k * eighth, len * eighth * 0.85, 'lead', s.lead, degree(s, leadDeg, 1));
    });
    // Drums.
    if (s.drums) {
      const v = s.drums.vol;
      const kick = (t: number) => out.push({ t, dur: 0.09, part: 'drum', voice: { wave: 'sine', from: 140, to: 45, ms: 90, vol: v * 1.6, curve: 1 } });
      const snare = (t: number) => out.push({ t, dur: 0.12, part: 'drum', voice: { wave: 'noise', from: 6000, ms: 120, vol: v, curve: 2 } });
      const hat = (t: number) => out.push({ t, dur: 0.03, part: 'drum', voice: { wave: 'noise', from: 16000, ms: 30, vol: v * 0.45, curve: 2 } });
      for (let b = 0; b < 4; b++) {
        const tb = t0 + b * beat;
        if (s.drums.pattern === 'drive' || b % 2 === 0) kick(tb);
        if (s.drums.pattern === 'drive' && b % 2 === 1) snare(tb);
        hat(tb + eighth);
        if (s.drums.pattern === 'drive') hat(tb);
      }
    }
  });
  return out;
}

/** The loop as mono samples. Notes running past the end wrap to the start, so it loops without a seam. */
export function renderSong(s: SongSpec, sampleRate: number): Float32Array {
  const out = new Float32Array(Math.round(loopSeconds(s) * sampleRate));
  composeSong(s).forEach((e, k) => addVoice(out, e.voice, sampleRate, Math.round(e.t * sampleRate), true, k + 1));
  // Soften the square waves a little (one-pole low-pass, about 5 kHz), then keep within -1..1.
  const a = 1 - Math.exp((-2 * Math.PI * 5000) / sampleRate);
  let y = 0;
  for (let i = 0; i < out.length; i++) out[i] = y += a * (out[i]! - y);
  const p = peak(out);
  if (p > 0.95) for (let i = 0; i < out.length; i++) out[i]! *= 0.95 / p;
  return out;
}
```

- [ ] **Step 4: Run every check.** Run `npm test` and `npx tsc --noEmit`.

- [ ] **Step 5: Commit.** Message: `feat(audio): seeded chiptune composer and seamless loops (day, night, gate, boss)`.

---

### Task 3: Effects, settings and choices

**Files:**
- Create: `src/audio/sounds.ts`, `src/audio/settings.ts`, `src/audio/choose.ts`
- Test: `tests/audio/sounds.test.ts`, `tests/audio/settings.test.ts`, `tests/audio/choose.test.ts`

- [ ] **Step 1: Write the failing tests.**

`tests/audio/sounds.test.ts`:

```ts
import { expect, it } from 'vitest';
import { SOUNDS, type SfxId } from '../../src/audio/sounds';
import { peak, renderVoices } from '../../src/audio/synth';

it.each(Object.keys(SOUNDS) as SfxId[])('%s renders short, audible and within range', (id) => {
  const a = renderVoices(SOUNDS[id], 22050);
  expect(a.length / 22050).toBeLessThan(2);
  expect(peak(a)).toBeGreaterThan(0.05);
  expect(peak(a)).toBeLessThanOrEqual(1);
});
```

`tests/audio/settings.test.ts`:

```ts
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
```

`tests/audio/choose.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { noticeSound, pickTrack } from '../../src/audio/choose';

describe('pickTrack', () => {
  it('chooses by place and danger', () => {
    expect(pickTrack({ inGate: false, bossNear: false, night: false, dead: false })).toBe('day');
    expect(pickTrack({ inGate: false, bossNear: false, night: true, dead: false })).toBe('night');
    expect(pickTrack({ inGate: true, bossNear: false, night: true, dead: false })).toBe('gate');
    expect(pickTrack({ inGate: true, bossNear: true, night: false, dead: false })).toBe('boss');
    expect(pickTrack({ inGate: true, bossNear: true, night: false, dead: true })).toBeNull();
  });
});

describe('noticeSound', () => {
  it('maps notices to sounds, rarer loot to the shinier one', () => {
    expect(noticeSound({ type: 'levelUp', level: 2 } as never)).toBe('levelUp');
    expect(noticeSound({ type: 'rankUp', rank: 'D' } as never)).toBe('rankUp');
    expect(noticeSound({ type: 'skillUnlocked' } as never)).toBe('skillNew');
    expect(noticeSound({ type: 'gearGained', gear: { rarity: 'common' } } as never)).toBe('loot');
    expect(noticeSound({ type: 'gearGained', gear: { rarity: 'rare' } } as never)).toBe('lootRare');
    expect(noticeSound({ type: 'tomeGained', tome: { tier: 1 } } as never)).toBe('loot');
    expect(noticeSound({ type: 'tomeGained', tome: { tier: 2 } } as never)).toBe('lootRare');
    expect(noticeSound({ type: 'gateOpened' } as never)).toBe('gateOpen');
    expect(noticeSound({ type: 'xp' } as never)).toBeNull();
  });
});
```

- [ ] **Step 2: Run the tests and check that they fail.**

- [ ] **Step 3: Implement.**

`src/audio/sounds.ts`: every sound effect as voices. Volumes are chosen so that effects sit just under the music.

```ts
import type { Voice } from './synth';

export type SfxId =
  | 'swing' | 'hit' | 'crit' | 'hurt' | 'roll' | 'block' | 'parry' | 'monsterDie' | 'bossDie'
  | 'mineTick' | 'oreBreak' | 'fishCast' | 'bite' | 'catch' | 'escape'
  | 'levelUp' | 'rankUp' | 'skillNew' | 'loot' | 'lootRare' | 'craft' | 'enchant' | 'attune'
  | 'gateOpen' | 'portal' | 'death' | 'wake' | 'click' | 'panelOpen' | 'panelClose'
  | 'skillArc' | 'skillCircle' | 'skillLine' | 'skillAura' | 'skillTrap';

/** Notes played one after another: [frequency Hz, start ms, length ms]. */
const seq = (wave: Voice['wave'], vol: number, notes: [number, number, number][], duty?: number): Voice[] =>
  notes.map(([from, at, ms]) => ({ wave, from, at, ms, vol, duty }));

export const SOUNDS: Record<SfxId, Voice[]> = {
  swing: [{ wave: 'noise', from: 3000, to: 1200, ms: 80, vol: 0.22 }, { wave: 'square', from: 600, to: 250, ms: 60, vol: 0.06 }],
  hit: [{ wave: 'square', from: 300, to: 110, ms: 80, vol: 0.28 }, { wave: 'noise', from: 1500, ms: 50, vol: 0.18 }],
  crit: [{ wave: 'square', from: 900, to: 260, ms: 110, vol: 0.28 }, { wave: 'noise', from: 2500, ms: 90, vol: 0.22 }, { wave: 'square', from: 1400, ms: 40, vol: 0.1, duty: 0.25 }],
  hurt: [{ wave: 'square', from: 220, to: 70, ms: 200, vol: 0.32, duty: 0.25 }, { wave: 'noise', from: 800, ms: 130, vol: 0.18 }],
  roll: [{ wave: 'noise', from: 500, to: 1400, ms: 170, vol: 0.16 }],
  block: [{ wave: 'square', from: 170, to: 140, ms: 100, vol: 0.28 }, { wave: 'noise', from: 900, ms: 70, vol: 0.22 }],
  parry: [
    { wave: 'square', from: 1320, ms: 260, vol: 0.16, curve: 0.8 },
    { wave: 'square', from: 1980, at: 10, ms: 240, vol: 0.09, duty: 0.25, curve: 0.8 },
    { wave: 'triangle', from: 2640, ms: 320, vol: 0.1, curve: 0.7 },
    { wave: 'noise', from: 6000, ms: 40, vol: 0.12 },
  ],
  monsterDie: [{ wave: 'square', from: 420, to: 60, ms: 280, vol: 0.24 }, { wave: 'noise', from: 500, ms: 220, vol: 0.14 }],
  bossDie: [
    { wave: 'noise', from: 300, ms: 1000, vol: 0.32, curve: 1.2 },
    { wave: 'square', from: 220, to: 40, ms: 900, vol: 0.24 },
    { wave: 'square', from: 330, to: 55, at: 150, ms: 750, vol: 0.16 },
  ],
  mineTick: [{ wave: 'noise', from: 2500, ms: 45, vol: 0.2 }, { wave: 'square', from: 1800, to: 1200, ms: 30, vol: 0.08 }],
  oreBreak: [{ wave: 'noise', from: 1200, ms: 220, vol: 0.26 }, { wave: 'square', from: 700, to: 200, ms: 160, vol: 0.12 }, { wave: 'triangle', from: 1046, at: 130, ms: 180, vol: 0.14 }],
  fishCast: [{ wave: 'noise', from: 2200, to: 600, ms: 230, vol: 0.1 }, { wave: 'sine', from: 650, to: 220, at: 230, ms: 90, vol: 0.22 }],
  bite: seq('square', 0.16, [[1046, 0, 70], [1046, 110, 70]], 0.25),
  catch: [...seq('triangle', 0.22, [[523, 0, 70], [659, 60, 70], [784, 120, 70], [1046, 180, 160]]), { wave: 'noise', from: 1000, ms: 200, vol: 0.1 }],
  escape: [{ wave: 'triangle', from: 523, to: 247, ms: 320, vol: 0.2 }],
  levelUp: [
    ...seq('square', 0.13, [[523, 0, 90], [659, 80, 90], [784, 160, 90], [1046, 240, 90]]),
    { wave: 'square', from: 1046, at: 320, ms: 450, vol: 0.13, curve: 0.9 },
    { wave: 'triangle', from: 1568, at: 320, ms: 450, vol: 0.09, curve: 0.9 },
  ],
  rankUp: [
    ...seq('square', 0.12, [[392, 0, 100], [523, 90, 100], [659, 180, 100], [784, 270, 100], [1046, 360, 100]]),
    ...seq('triangle', 0.1, [[1046, 460, 800], [1318, 460, 800], [1568, 460, 800]]).map((v) => ({ ...v, curve: 0.8 })),
  ],
  skillNew: [
    { wave: 'triangle', from: 784, to: 1568, ms: 260, vol: 0.18 },
    { wave: 'square', from: 1175, at: 120, ms: 320, vol: 0.08, duty: 0.25 },
    { wave: 'square', from: 1568, at: 240, ms: 420, vol: 0.08, duty: 0.25, curve: 0.9 },
  ],
  loot: seq('square', 0.12, [[988, 0, 60], [1318, 60, 130]], 0.25),
  lootRare: [
    ...seq('triangle', 0.18, [[784, 0, 100], [988, 70, 100], [1175, 140, 100], [1568, 210, 200]]),
    { wave: 'square', from: 2093, at: 280, ms: 420, vol: 0.06, duty: 0.125, curve: 0.8 },
  ],
  craft: [
    ...[0, 150, 300].map((at) => ({ wave: 'noise' as const, from: 2000, at, ms: 50, vol: 0.22 })),
    { wave: 'square', from: 1318, at: 420, ms: 260, vol: 0.1, duty: 0.25 },
  ],
  enchant: [{ wave: 'sine', from: 600, to: 1200, ms: 420, vol: 0.16 }, { wave: 'triangle', from: 1568, at: 300, ms: 320, vol: 0.1 }],
  attune: [
    ...seq('triangle', 0.14, [[523, 0, 650], [659, 100, 550], [784, 200, 500]]).map((v) => ({ ...v, curve: 0.9 })),
    { wave: 'sine', from: 1046, at: 300, ms: 650, vol: 0.1, curve: 0.9 },
  ],
  gateOpen: [
    { wave: 'square', from: 110, to: 220, ms: 520, vol: 0.13, duty: 0.125 },
    { wave: 'noise', from: 300, ms: 500, vol: 0.09 },
    { wave: 'triangle', from: 880, to: 440, at: 200, ms: 420, vol: 0.09 },
  ],
  portal: [{ wave: 'sine', from: 300, to: 900, ms: 360, vol: 0.2 }, { wave: 'triangle', from: 600, to: 1800, ms: 360, vol: 0.08 }],
  death: [
    ...seq('square', 0.16, [[392, 0, 260], [370, 250, 260], [349, 500, 260]]),
    { wave: 'square', from: 330, at: 750, ms: 800, vol: 0.16, curve: 1 },
    { wave: 'triangle', from: 98, at: 750, ms: 1000, vol: 0.26, curve: 1 },
  ],
  wake: seq('triangle', 0.15, [[392, 0, 400], [523, 150, 400], [784, 300, 500]]),
  click: [{ wave: 'square', from: 1500, ms: 25, vol: 0.08, duty: 0.25 }],
  panelOpen: [{ wave: 'triangle', from: 600, to: 900, ms: 70, vol: 0.12 }],
  panelClose: [{ wave: 'triangle', from: 900, to: 600, ms: 70, vol: 0.12 }],
  skillArc: [{ wave: 'noise', from: 4000, to: 1500, ms: 170, vol: 0.18 }, { wave: 'square', from: 700, to: 350, ms: 120, vol: 0.08 }],
  skillCircle: [{ wave: 'sine', from: 200, to: 70, ms: 320, vol: 0.34 }, { wave: 'noise', from: 800, ms: 260, vol: 0.18 }],
  skillLine: [{ wave: 'square', from: 400, to: 1600, ms: 190, vol: 0.12, duty: 0.25 }, { wave: 'noise', from: 3000, ms: 130, vol: 0.09 }],
  skillAura: [{ wave: 'triangle', from: 330, to: 660, ms: 420, vol: 0.15 }, { wave: 'triangle', from: 495, to: 990, ms: 420, vol: 0.09 }],
  skillTrap: [...seq('square', 0.11, [[1200, 0, 40], [900, 60, 40]], 0.25), { wave: 'noise', from: 2000, at: 100, ms: 60, vol: 0.09 }],
};
```

`src/audio/settings.ts`:

```ts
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
```

`src/audio/choose.ts`:

```ts
import type { Notice } from '../core/notices';
import type { TrackId } from './music';
import type { SfxId } from './sounds';

export function pickTrack(o: { inGate: boolean; bossNear: boolean; night: boolean; dead: boolean }): TrackId | null {
  if (o.dead) return null;
  if (o.inGate) return o.bossNear ? 'boss' : 'gate';
  return o.night ? 'night' : 'day';
}

const RARE = ['rare', 'epic', 'legendary'];

/** The sound a System notice makes, if any. */
export function noticeSound(n: Notice): SfxId | null {
  switch (n.type) {
    case 'levelUp': return 'levelUp';
    case 'rankUp': return 'rankUp';
    case 'skillUnlocked': return 'skillNew';
    case 'gearGained': return RARE.includes(n.gear.rarity) ? 'lootRare' : 'loot';
    case 'tomeGained': return n.tome.tier >= 2 ? 'lootRare' : 'loot';
    case 'gateOpened': return 'gateOpen';
    default: return null;
  }
}
```

(Match the real `Notice` field names if they differ.)

- [ ] **Step 4: Run every check.** Run `npm test` and `npx tsc --noEmit`.

- [ ] **Step 5: Commit.** Message: `feat(audio): sound effects, volume settings, track and notice choices`.

---

### Task 4: Play it: the browser audio player and the game hooks

**Files:**
- Create: `src/audio/player.ts`
- Modify: `src/scenes/BootScene.ts`, `src/scenes/ArenaScene.ts`, `src/scenes/WorldScene.ts`, `src/scenes/DungeonScene.ts`, `src/scenes/UIScene.ts`, `src/i18n/en.ts`, `src/i18n/zh.ts`, `src/i18n/ja.ts`

- [ ] **Step 1: The player (`src/audio/player.ts`).**

```ts
import { renderSong, SONGS, type TrackId } from './music';
import { DEFAULT_AUDIO, type AudioSettings } from './settings';
import { SOUNDS, type SfxId } from './sounds';
import { renderVoices } from './synth';

/**
 * The game's only Web Audio code. Silent until the first click or key press (browsers block sound
 * before that). Sounds are rendered into buffers the first time they are needed.
 */
const MUSIC_RATE = 22050;
const MIN_GAP_MS = 50;
const MAX_VOICES = 12;
const FADE_S = 1;

let ctx: AudioContext | null = null;
let musicGain: GainNode;
let sfxGain: GainNode;
let settings: AudioSettings = { ...DEFAULT_AUDIO };
const buffers = new Map<string, AudioBuffer>();
const lastPlayed = new Map<SfxId, number>();
let playing = 0;
let wanted: TrackId | null = null;
let current: { id: TrackId; src: AudioBufferSourceNode; gain: GainNode } | null = null;

function buffer(key: string, make: () => Float32Array, rate: number): AudioBuffer {
  let b = buffers.get(key);
  if (!b && ctx) {
    const data = make();
    b = ctx.createBuffer(1, data.length, rate);
    b.getChannelData(0).set(data);
    buffers.set(key, b);
  }
  return b!;
}

function applyGains(): void {
  if (!ctx) return;
  const t = ctx.currentTime;
  musicGain.gain.setTargetAtTime(settings.muted ? 0 : settings.music, t, 0.05);
  sfxGain.gain.setTargetAtTime(settings.muted ? 0 : settings.sfx, t, 0.05);
}

/** Call once at boot: the first click or key press creates (or resumes) the audio context. */
export function installAudio(initial: AudioSettings): void {
  settings = initial;
  const unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain.connect(ctx.destination);
      sfxGain.connect(ctx.destination);
      applyGains();
      if (wanted) startTrack(wanted);
    }
    void ctx.resume();
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

export function setAudioSettings(a: AudioSettings): void {
  settings = a;
  applyGains();
}

export function sfx(id: SfxId): void {
  if (!ctx || ctx.state !== 'running' || settings.muted || settings.sfx === 0) return;
  const now = performance.now();
  if (now - (lastPlayed.get(id) ?? -1e9) < MIN_GAP_MS || playing >= MAX_VOICES) return;
  lastPlayed.set(id, now);
  const src = ctx.createBufferSource();
  src.buffer = buffer(`sfx:${id}`, () => renderVoices(SOUNDS[id], ctx!.sampleRate), ctx.sampleRate);
  src.connect(sfxGain);
  playing++;
  src.onended = () => { playing--; };
  src.start();
}

function startTrack(id: TrackId | null): void {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (current) {
    const old = current;
    old.gain.gain.setTargetAtTime(0, t, FADE_S / 4);
    old.src.stop(t + FADE_S * 1.5);
    current = null;
  }
  if (!id) return;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.setTargetAtTime(1, t, FADE_S / 4);
  gain.connect(musicGain);
  const src = ctx.createBufferSource();
  src.buffer = buffer(`music:${id}`, () => renderSong(SONGS[id], MUSIC_RATE), MUSIC_RATE);
  src.loop = true;
  src.connect(gain);
  src.start();
  current = { id, src, gain };
}

/** The track that should be playing (null for silence). Cheap to call every frame. */
export function setMusic(id: TrackId | null): void {
  if (id === wanted) return;
  wanted = id;
  startTrack(id);
}
```

- [ ] **Step 2: Install at boot (`BootScene.create`).**

Right after `initLang(...)`, add `installAudio(readAudio(store));`.

- [ ] **Step 3: Hook the sounds into the scenes.** `import { sfx } from '../audio/player'`.

- **`ArenaScene`:**
  - **Attacks and casts:**
    - `swing()` starts with `sfx('swing')`;
    - a successful dodge plays `sfx('roll')`;
    - `castSkill` plays one sound per `plan.shape`: `arc` → `'skillArc'`, `circle` → `'skillCircle'`, `line` → `'skillLine'`, `aura` → `'skillAura'`, `trap` → `'skillTrap'`.
  - **Hits and kills:**
    - `hitMonster` plays `sfx(o.crit ? 'crit' : 'hit')`;
    - when it reports a kill, it plays `sfx(m.def.boss ? 'bossDie' : 'monsterDie')`.
  - **Strikes on the player (`updateMonsters`):**
    - a block plays `sfx(g.parry ? 'parry' : 'block')`;
    - damage taken plays `sfx('hurt')`.
  - **Falling and waking:**
    - `fallDown()` plays `sfx('death')`;
    - `respawn()` plays `sfx('wake')`.
- **`WorldScene`:**
  - **Fishing:**
    - a cast plays `sfx('fishCast')`;
    - `out.kind === 'bite'` plays `sfx('bite')`;
    - caught plays `sfx('catch')`;
    - missed plays `sfx('escape')`.
  - **Mining:**
    - a finished vein plays `sfx('oreBreak')`;
    - while holding, play `sfx('mineTick')` each time `Math.floor(this.mining.progress * 4)` goes up (keep the last quarter in a field, and reset it on release).
  - **Shrines and gates:**
    - `attune()` plays `sfx('attune')`;
    - `enterGate()` plays `sfx('portal')`.
- **`DungeonScene`:**
  - mining is the same as in `WorldScene`;
  - `openClearPortal()` plays `sfx('portal')`;
  - `leave()` plays `sfx('portal')`, unless `how === 'GateFailed'`.
- **`UIScene`:**
  - in the notice loop, `const snd = noticeSound(n); if (snd) sfx(snd);`;
  - `toggle()` plays `sfx(this.panel === 'none' ? 'panelClose' : 'panelOpen')` after the change;
  - `button()`'s `pointerdown` plays `sfx('click')` before `onClick`;
  - a successful craft plays `sfx('craft')`, and a successful apply or combine plays `sfx('enchant')`. Find the success branches around `s.run(...)` in the anvil code.

- [ ] **Step 4: Music, mute and volume (`UIScene`).**

- **Music.** In `update()`, after `hud` is known:

```ts
    const fNow = dayFraction(s.nextDayInMs);
    setMusic(pickTrack({ inGate: !!st.world.activeGate, bossNear: !!hud.boss, night: isNight(fNow), dead: this.panel === 'death' || play.dead === true }));
```

  If `dead` is not readable on the play scene, expose a public getter. The track must go silent as soon as the player falls, not only once the death screen opens.
- **Settings.** Add the field `private audio = readAudio(session().saveStore)` (set it in `create()`), and the helper:

```ts
  private changeAudio(a: AudioSettings, note?: MsgKey): void {
    this.audio = a;
    writeAudio(session().saveStore, a);
    setAudioSettings(a);
    if (note) session().note(t(note));
    if (this.panel === 'system') this.drawPanel();
  }
```

- **Mute key.** `kb.addKey('N').on('down', () => this.changeAudio({ ...this.audio, muted: !this.audio.muted }, this.audio.muted ? 'note.unmuted' : 'note.muted'));`. Allow this even while a panel is open.
- **Controls list.** Add `['N', 'keys.mute']` to `KEY_LINES`, before `['H', 'keys.hide']`.
- **System panel.** In `drawSystem`, below the mastery rows (keep it clear of the Tomes and Essence line at `VIEW_H - 72`), add a "Sound" heading. Under it go two rows, each with `[-]` and `[+]` buttons:
  - `t('sys.music', { v: Math.round(this.audio.music * 100) })`;
  - `t('sys.sfx', { v: Math.round(this.audio.sfx * 100) })`.

  The buttons call `changeAudio({ ...this.audio, music: stepVolume(this.audio.music, ±1) })`, or the same with `sfx`. When muted, add `t('sys.muted')` after the heading.
- **i18n keys** (English / 简体中文 / 日本語):

| Key | English | 简体中文 | 日本語 |
|---|---|---|---|
| `keys.mute` | mute | 静音 | ミュート |
| `sys.sound` | Sound | 声音 | サウンド |
| `sys.music` | Music {v}% | 音乐 {v}% | 音楽 {v}% |
| `sys.sfx` | Effects {v}% | 音效 {v}% | 効果音 {v}% |
| `sys.muted` | (muted: N) | （已静音：N） | （ミュート中：N） |
| `note.muted` | Sound off. Press N to turn it on. | 声音已关闭，按 N 开启。 | サウンドをオフにした。Nでオン。 |
| `note.unmuted` | Sound on. | 声音已开启。 | サウンドをオンにした。 |

- [ ] **Step 5: Run every check.** Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 6: Commit.** Message: `feat(game): play music and sound effects; volume in the System panel, N to mute`.

---

### Task 5: Browser test and README

**Files:**
- Modify: `e2e/smoke.spec.ts`, `README.md`

- [ ] **Step 1: Extend the browser test.**

Near the language check, add:

```ts
  // N mutes (remembered in the browser) and N again unmutes.
  const muted = () => page.evaluate(() => JSON.parse(localStorage.getItem('ascent.audio') ?? '{}').muted as boolean | undefined);
  await page.keyboard.press('n');
  await expect.poll(muted).toBe(true);
  await page.keyboard.press('n');
  await expect.poll(muted).toBe(false);
```

- [ ] **Step 2: Update the README** (ASCII only). Add this after the **Languages.** bullet:

```md
- **Sound and music.** Retro chiptune made in code (no audio files): day, night, gate and boss themes that cross-fade, and a sound for every action. Music and Effects volume are in the System panel; N mutes. Sound starts after your first click or key press.
```

- [ ] **Step 3: Run every check.** Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 4: Commit.** Message: `test(game): smoke test covers mute; README`.
