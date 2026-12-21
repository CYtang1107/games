# Hunter's Codex and three new music tracks

Date: 21 Dec 2026. A follow-up after the 13 Dec roadmap finished. Built on `claude/ascent-polish`.

## Why

- **Codex.** Players who like collecting need a list to fill. Ascent already has many monsters, bosses, shades, regions and set pieces, but nowhere to see what you have found and what is still missing. A codex with milestone rewards turns every new kill and drop into progress, which is a proven pull for this kind of game.
- **Music.** The game has four original tracks (day, night, gate, boss), but the Ashen Highlands, the Ascension Tower and the title screen reuse them. New areas feel new when they sound new.

## 1. Hunter's Codex (new System tab "Codex")

A new pure module, `game/src/core/codex.ts`. It works out progress from the save: nothing new is stored except what is listed under "Save" below.

**Sections, each with found/total and a bar:**

| Section | An entry is found when | Source of truth |
|---|---|---|
| Monsters | killed at least once | new `codex.kills` counter per monster id |
| Bosses | killed at least once | existing `bossRecord` |
| Shades | ever bound | new `codex.bound` list of monster ids |
| Sets | any piece ever owned | new `codex.sets` list of set ids |
| Regions | visited | existing `world.visited` (home counts as visited) |
| Shrines | attuned | existing `world.shrines` |

**Entries**
- Each entry shows its icon (existing icon art), its name and one short lore line, for example "Grey Wolf — hunts the valley edge in pairs."
- A not-yet-found entry shows as a dark silhouette with "???".
- Monster entries also show the kill count.

**Milestones**
- Every 25% of all entries found pays Essence: 300, 600, 1000, 1500.
- 100% unlocks the achievement **Archivist**.
- Each milestone pays once. A milestone line appears in the System log with the `lootRare` sound.

**Save**
- SAVE_VERSION +1, from whatever the branch is at.
- `codex?: { kills: Record<string, number>; bound: string[]; sets: string[]; paid: number[] }`.
- **Migration:** existing saves are back-filled where the save allows it:
  - bosses come from `bossRecord`;
  - shades from `companions` (each companion's `monsterId`);
  - sets from set pieces in the inventory or equipped;
  - each monster gets a kill count of 0, except that a monster the player has a shade of counts as killed once.
- Validation:
  - known ids only (unknown ones are dropped, not rejected);
  - counts are whole numbers 0 or more;
  - `paid` is a subset of [25, 50, 75, 100].

**UI**
- A new System tab "Codex". Check the tab row still fits in en, zh and ja: the row's spacing already adjusts itself.
- Section headers can be picked with left/right; entries scroll as a grid.
- Mouse, keys and gamepad all work through the existing panel focus code.

## 2. Three new tracks

New `SongSpec`s in `game/src/audio/music.ts`, generated like the others (original, seeded, no samples):

- **`ash`** (Ashen Highlands, day and night): minor, about 90 bpm, low triangle lead, walking bass, sparse arp. Dusty and wide.
- **`tower`** (Ascension Tower and Weekly Climb floors that are not boss floors): minor, about 120 bpm, driving drums and a 16th arp. Tense and climbing. Boss floors still use `boss`.
- **`title`** (title screen): major, about 76 bpm, soft triangle lead, no drums. Calm and hopeful.

**Wiring**
- `pickTrack` in `game/src/audio/choose.ts` gains `region` and `tower` inputs. The title scene asks for `title`.
- Prefetch keeps the slicing so the first track still starts quickly.
- The Settings music volume and mute apply as before.

## 3. Two fixes found in the polish pass

- **Weekly Climb across the Monday reset.** A run started in one week and ended after the reset is scored under its starting week. That can overwrite the newer week's local record. Fix: if the run's week is no longer the current week when it ends, keep its result out of the new week's record and leave the leaderboard alone. Test it with a fake clock.
- **Untranslated names.** Monster names (`data/monsters.ts`) and achievement names and descriptions (`core/achievements.ts`) show in English in zh and ja. Add zh and ja names through the i18n layer. Keep the ids and the English text unchanged, and use the translated name wherever these are shown: the Shades cards, the Codex, toasts, the Achievements tab and the System log. Existing achievements already have zh and ja descriptions in `ach(...)`: reuse those, and translate only what is missing.

## Text

All new text in en, zh and ja. That includes about 30 lore lines: write them short, and in an original voice.

## Tests

- Unit tests:
  - codex progress per section;
  - the back-fill migration from the previous version;
  - milestones paid once;
  - unknown ids dropped;
  - `pickTrack` for each case (home day and night, ash, gate, tower, tower boss floor, title, dead);
  - every `SongSpec` renders a non-silent buffer of the expected loop length.
- e2e `e2e/codex.spec.ts`:
  - a new game opens the Codex tab with 0 found and silhouettes;
  - after a test-hook kill, a monster entry is revealed with a count of 1;
  - the tab row fits in zh and ja.

## Out of scope

- Voice or sampled audio.
- A codex for gear affixes or skills.
- Codex-only cosmetics.
