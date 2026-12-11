# Ascent: death screen, respawn shrines and zoom (Plan 2D design)

Approved 12 Dec 2026. Builds on Plans 2A–2C (`game/`).

## Shrines

- **The three home shrines.** The home region has three waystone shrines, defined in `src/world/shrines.ts` as `HOME_SHRINES`:

| Shrine | Id | Tile | Active at start |
|---|---|---|---|
| Home | `home:house` | (14, 26), just right of the house door | Yes |
| Riverside | `home:riverside` | (28, 14), by the bridge | No |
| Cave Mouth | `home:cave` | (43, 14), near the cave opening | No |

- **Ids** have the form `<region>:<name>`, so future towns and villages add their own lists without clashing.
- **Attuning.** Walk up to an unattuned shrine (within 18 px) and the prompt reads "E: Attune to the Riverside shrine". Pressing E attunes it: its rune lights up and motes rise, the System log confirms, and the game saves. Attuned shrines show no prompt, so fishing and mining next to them still work.
- **Saving.** Attuned shrines are rules state in the save file (`world.shrines: string[]`), so they survive reloads and Export/Import.
  - `SAVE_VERSION` goes from 1 to 2. Migration 1 → 2 adds `world.shrines: ['home:house']`.
  - Validation needs a list of unique, well-formed ids (`/^[a-z0-9_]+:[a-z0-9_]+$/`).
  - Well-formed ids this version does not know are allowed. The game ignores shrines it has no map for.
- **Core command.** `GameCore.attuneShrine(id)` refuses an id that is malformed or already attuned.
- **Look and map.**
  - A shrine is a code-drawn stone obelisk. When attuned, its rune glows cyan with rising motes, and it gives light at night.
  - On the map, attuned shrines are cyan and unattuned ones are dim slate. Both are in the legend.

## Death

- **Knockout.** When HP reaches 0:
  - the play scene stops input and monsters;
  - the player tilts over and greys out;
  - the camera fades to near-black in about 0.7 s.
- **Cause of death.** The scene remembers the last monster that hurt the player, for the death screen.
- **At home.** WorldScene sends a `playerDied` game event with the cause, the "gate loot lost" flag and the choices.
- **In a gate.** The gate fails as before (`GateFailed`: the gate's loot is lost). The player is sent home, and the same event fires there with the "gate loot lost" flag set.
- **Choices.** `respawnChoices(attuned, shrines, from)` (pure) returns attuned shrines that exist on this map, nearest to `from` first: the player's tile, or where they entered the gate. If none are attuned, it falls back to the first shrine (Home).
- **Death screen (UIScene panel `death`).**
  - A dark overlay shows "YOU DIED", then "Defeated by Grey Wolf." (or "You fell."), and "The gate's loot is lost." when it applies.
  - Below that is a numbered list of shrines, with the first one marked "(nearest)".
  - Choose with 1–9, the arrow keys or W/S plus Enter/Space/E, or a tap.
  - The panel cannot be closed any other way. Tab, Esc, M and the minimap do nothing while it shows, and moving between scenes does not close it.
- **Respawn.** The player stands on the tile below the chosen shrine with full HP and 2 s of invulnerability. The camera fades back in, and the log says "You wake at the Riverside shrine."
- **Penalty.** No new penalty. Dying at home costs nothing, and dying in a gate loses only that gate's loot (unchanged).
- **Reload during the death screen.** You start at the map's normal start point. This is acceptable: no progress is lost.

## Zoom

- **Default.** The camera zoom defaults to 1.5×. You can switch between 1×, 1.5× and 2× with +/=, −, numpad +/−, or the mouse wheel, but only while no panel is open.
- **Storage.** The choice is kept in the browser under the key `ascent.zoom`, outside the save, like the day clock. Pure helpers live in `src/game/zoom.ts`.
- **What zooms.** Only the world cameras zoom. The HUD, minimap and panels (UIScene) stay at 1×.
- **Switching scenes.** A scene re-reads the setting when it starts or wakes, so home and gates agree.
- **Touch.** Touch players get the 1.5× default. Pinch zoom is out of scope.

## Testing

- **Core:**
  - a new game has `['home:house']`;
  - `attuneShrine` adds an id and refuses duplicates or bad ids;
  - migration 1 → 2;
  - validation rejects shrine lists that are not arrays, have duplicates or are malformed;
  - the "newer save" tests use `SAVE_VERSION + 1`.
- **World:**
  - shrines stand on grass, their respawn tiles can be reached from the start, their ids are unique and well-formed, and Home is included;
  - `respawnChoices` orders by distance, filters out unattuned and unknown shrines, and falls back to Home.
- **Zoom:** read with a default, invalid values fall back, and stepping is clamped.
- **e2e:**
  - zoom is 1.5 by default, and − / = change it;
  - with HP at 0 in a gate, the death panel appears;
  - pressing 1 respawns at Home with the gate gone and play unfrozen.
