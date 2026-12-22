import { addVoice, midiHz, peak, type Voice, type Wave } from './synth';

/** Original music: each track is composed from a chord progression by a seeded generator. */
export type TrackId = 'day' | 'night' | 'gate' | 'boss' | 'ash' | 'coast' | 'tower' | 'title';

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
  // The Ashen Highlands, day and night: dusty and wide. A low triangle lead over a walking bass, a sparse arp.
  ash: {
    bpm: 90, root: 43, scale: 'minor', chords: [0, 3, 4, 0, 5, 3, 6, 4], seed: 71,
    lead: { wave: 'triangle', vol: 0.22, density: 0.4 },
    bass: { wave: 'triangle', vol: 0.28, pattern: 'walk' },
    arp: { wave: 'triangle', vol: 0.05, rate: 8 },
    drums: { vol: 0.1, pattern: 'calm' },
  },
  // The Sunken Coast, day and night: slow and rolling like the tide. A soft lead over a held bass, a gentle
  // eighth-note arp like water on stone, and no drums.
  coast: {
    bpm: 72, root: 42, scale: 'minor', chords: [0, 5, 2, 6, 0, 3, 5, 4], seed: 131,
    lead: { wave: 'triangle', vol: 0.2, density: 0.3 },
    bass: { wave: 'triangle', vol: 0.26, pattern: 'root' },
    arp: { wave: 'square', vol: 0.04, duty: 0.125, rate: 8 },
    drums: null,
  },
  // The Ascension Tower and Weekly Climb floors (boss floors play boss): tense and climbing.
  tower: {
    bpm: 120, root: 41, scale: 'minor', chords: [0, 0, 5, 6, 0, 0, 3, 4], seed: 89,
    lead: { wave: 'square', vol: 0.12, duty: 0.25, density: 0.6 },
    bass: { wave: 'saw', vol: 0.12, pattern: 'pulse' },
    arp: { wave: 'square', vol: 0.045, duty: 0.25, rate: 16 },
    drums: { vol: 0.2, pattern: 'drive' },
  },
  // The title screen: calm and hopeful, a soft triangle lead and no drums.
  title: {
    bpm: 76, root: 50, scale: 'major', chords: [0, 5, 3, 4, 0, 3, 4, 0], seed: 101,
    lead: { wave: 'triangle', vol: 0.2, density: 0.4 },
    bass: { wave: 'triangle', vol: 0.24, pattern: 'root' },
    arp: { wave: 'triangle', vol: 0.06, rate: 8 },
    drums: null,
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
  return finishSong(out, sampleRate);
}

/**
 * The same loop as renderSong, a few milliseconds at a time: `pause` is awaited whenever a slice has
 * used `budgetMs`. A whole loop takes 50-150 ms, which in one go stalls the game for several frames
 * (and loses key presses), so the game renders music this way.
 */
export async function renderSongSliced(s: SongSpec, sampleRate: number, pause: () => Promise<void>, budgetMs = 4): Promise<Float32Array> {
  const out = new Float32Array(Math.round(loopSeconds(s) * sampleRate));
  const events = composeSong(s);
  let start = performance.now();
  for (let k = 0; k < events.length; k++) {
    const e = events[k]!;
    addVoice(out, e.voice, sampleRate, Math.round(e.t * sampleRate), true, k + 1);
    if (performance.now() - start > budgetMs) {
      await pause();
      start = performance.now();
    }
  }
  return finishSong(out, sampleRate);
}

/** Soften the square waves a little (one-pole low-pass, about 5 kHz), then keep within -1..1. */
function finishSong(out: Float32Array, sampleRate: number): Float32Array {
  const a = 1 - Math.exp((-2 * Math.PI * 5000) / sampleRate);
  let y = 0;
  for (let i = 0; i < out.length; i++) out[i] = y += a * (out[i]! - y);
  const p = peak(out);
  if (p > 0.95) for (let i = 0; i < out.length; i++) out[i]! *= 0.95 / p;
  return out;
}
