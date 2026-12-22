import { renderSongSliced, SONGS, type TrackId } from './music';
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
      prefetchSongs();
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

const songs = new Map<TrackId, Promise<AudioBuffer>>();
const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A track's loop, rendered in slices so the game keeps running; each track is rendered once. */
function songBuffer(id: TrackId): Promise<AudioBuffer> {
  let p = songs.get(id);
  if (!p) {
    p = renderSongSliced(SONGS[id], MUSIC_RATE, nextTick).then((data) => {
      const b = ctx!.createBuffer(1, data.length, MUSIC_RATE);
      b.getChannelData(0).set(data);
      return b;
    });
    songs.set(id, p);
  }
  return p;
}

/** Fade out what is playing now. */
function fadeOutCurrent(): void {
  if (!ctx || !current) return;
  const t = ctx.currentTime;
  current.gain.gain.setTargetAtTime(0, t, FADE_S / 4);
  current.src.stop(t + FADE_S * 1.5);
  current = null;
}

function startTrack(id: TrackId | null): void {
  if (!ctx) return;
  fadeOutCurrent();
  if (!id) return;
  void songBuffer(id).then((buf) => {
    // Only if this is still the track wanted once its loop is ready.
    if (!ctx || wanted !== id) return;
    fadeOutCurrent();
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.setTargetAtTime(1, t, FADE_S / 4);
    gain.connect(musicGain);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(gain);
    src.start();
    current = { id, src, gain };
  });
}

/** After the first click, render every track in the background (the wanted one first), so later changes are instant. */
function prefetchSongs(): void {
  const order = [...new Set<TrackId>([...(wanted ? [wanted] : []), 'day', 'night', 'gate', 'boss', 'ash', 'coast', 'tower', 'title'])];
  order.reduce<Promise<unknown>>((chain, id) => chain.then(() => songBuffer(id)), Promise.resolve());
}

/** The track that should be playing (null for silence). Cheap to call every frame. */
export function setMusic(id: TrackId | null): void {
  if (id === wanted) return;
  wanted = id;
  startTrack(id);
}
