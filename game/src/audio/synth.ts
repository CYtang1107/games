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
