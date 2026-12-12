# Ascent: sound and music (Plan 3 design)

Approved 12 Dec 2026. Builds on Plan 2 (`game/`, merged as PR #2).

## Making the sound

- **Generated in code.** Every sound and tune is computed as samples in the browser.
  - Waves: square (with duty), triangle, saw, sine and noise.
  - Each sound has a short attack and a decay.
  - There are no audio files and no downloads. All music is original, composed by a seeded generator from chord progressions.
- **Pure parts.** The sample generators are pure functions, so they can be unit-tested.
- **Browser glue.** A small layer of glue owns one `AudioContext`:
  - it creates the context on the first click or key press, since browsers block sound before that;
  - it renders sounds into buffers when they are first needed;
  - it plays them through a music gain and an effects gain.

## Music

- **Four looping tracks:**

| Track | When | Feel |
|---|---|---|
| day | home by day | 112 bpm, major, square lead, walking bass, light drums |
| night | home at night | 84 bpm, minor, triangle lead, no drums |
| gate | inside a gate | 96 bpm, minor, sparse lead, low pulse bass |
| boss | a boss in view | 144 bpm, minor, busy lead, driving drums |

- **Transitions.** Tracks cross-fade over 1 s.
- **Death.** The music fades out when the player falls, and the death sting plays. The music returns after waking.
- **Loops.** Each loop is a whole number of bars. Notes that run past the end wrap to the start, so the loop has no seam.

## Sound effects

| Area | Sounds |
|---|---|
| Combat | swing, hit, crit, hurt, roll, block (dull clank), parry (bright ring), monster death, boss death, one per skill shape (arc, circle, line, aura, trap) |
| Gathering | pickaxe tick (at each quarter of mining), ore break, fishing cast, bite, catch, escape |
| Progress | level up, rank up, new skill, loot (common) and lootRare (rare or better gear, tier II+ tomes), craft, enchant (apply or combine), attune |
| World and UI | gate opens, portal (enter or leave a gate, clear portal), death sting, wake, click, panel open and close |

- **Rate limit.** The same sound plays at most once per 50 ms. At most 12 sounds play at once.

## Controls

- **Volume.** The System panel gets **Music** and **Effects** volume. Each has `[-]` and `[+]` buttons that step through 0, 25, 50, 75 and 100%. The defaults are music 50% and effects 75%.
- **Mute.** **N** mutes or unmutes everything and writes a log line. The controls list gains `N  mute`.
- **Storage.** Settings are kept in the browser (`ascent.audio`), not in the save.
- **Languages.** All new text is in English, Chinese and Japanese.

## Checks

- **Unit tests:**
  - sound rendering (length, peak ≤ 1, not silent, deterministic);
  - song composing and rendering (exact loop length, events inside the loop, peak ≤ 1, deterministic);
  - every sound renders;
  - settings read, write and step;
  - track choice;
  - which notices make which sound.
- **e2e:** N writes the muted setting, and N again clears it.
- **By ear and by measurement:** levels are checked with an audio analysis tool. The player judges whether it sounds good.
