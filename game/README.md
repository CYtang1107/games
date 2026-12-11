# Ascent — game

A single-player 2D action RPG where skills grow from how you play.
Design: `../docs/superpowers/specs/2026-12-11-skill-leveling-rpg-design.md`.

## Status

Plan 1 (rules core) is done: all game rules live in `src/core` and `src/data`, with tests.
Plan 2A adds the first playable slice in Phaser (`src/scenes`, `src/entities`, `src/game`, `src/world`).

## Commands (run in this folder)

- `npm ci` — install dev tools exactly as locked (tested with Node 25.7)
- `npm run dev` — play in the browser at the address Vite prints (usually http://localhost:5173)
- `npm run build` — type-check and build a static copy into `dist/`
- `npm run preview` — serve the built copy
- `npm test` — run all tests
- `npm run test:watch` — re-run tests on save
- `npm run typecheck` — TypeScript check

## How to play (Plan 2A slice)

- Move: WASD or arrow keys. Attack: Space or J. Dodge roll: Shift or K. Interact: E (hold E to mine).
- System panel: Tab or I. Close panels: Esc.
- On a touch screen: stick bottom left; ATK, ROLL, E and SYS buttons on the right.
- Fish at the river, mine in the cave to the north-east, fight in the forest, smith at the anvil in the house.
- The game saves every minute and when the page is hidden or closed.

## How it fits together

- `src/data/` — tables: affixes, gear, recipes, fish, ores, monsters, tag rules, skill parts,
  unique skills, and `balance.ts` for most tunable numbers. Add content here.
- `src/core/GameCore.ts` — the only thing the game layer talks to:
  - `handle(event)` for things that happen in the world (kills, dodges, catches, gates) and
    `advanceDay(spawnPointIds)` return `Notice[]` for the System window
  - commands for UI actions (`craft`, `applyTome`, `combineTomes`, `salvageTome`, `buyTome`,
    `equip`, `setHotkey`, `allocateStat`, `dungeonFor`) return a `Result`: on failure
    `{ ok: false, reason }`, on success `{ ok: true, value, notices }`
  - read helpers: `state` (read-only view), `snapshot()` (deep copy for saving), `derivedStats()`,
    `luck(activity)`, `gearBonuses()`
- `src/core/save.ts`:
  - `writeSave(localStorage, core.snapshot())` alternates two slots; `loadSave(localStorage)` returns
    `{ state, notices }`. If `state` is null and there are notices (damaged saves, or a save from a
    newer game version), show the warning and let the player choose; do not call `writeSave` first.
  - `exportSave(state)` gives a JSON string; `importSave(text)` returns a `Result` and rejects files that
    are not valid saves.

Note: if a command that removes gear is ever added, it must unequip that gear first. Loading a save
repairs dangling equipped ids, but the rules should never create them.
