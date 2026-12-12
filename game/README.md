# Ascent — game

A single-player 2D action RPG where skills grow from how you play.
Design: `../docs/superpowers/specs/2026-12-11-skill-leveling-rpg-design.md`.

## Status

Plan 1 (rules core) and Plan 2 (the playable game: home region, gates, skills, tomes, save data) are done.

## Commands (run in this folder)

- `npm ci` — install dev tools exactly as locked (tested with Node 25.7)
- `npm run dev` — play in the browser at the address Vite prints (usually http://localhost:5173)
- `npm run build` — type-check and build a static copy into `dist/`
- `npm run preview` — serve the built copy
- `npm test` — run all tests
- `npm run test:watch` — re-run tests on save
- `npm run typecheck` — TypeScript check

## How to play

- Move: WASD or arrow keys. Attack: Space or J. Dodge roll: Shift or K. Interact: E (hold E to mine).
- Skills: keys 1�4 (or click / tap the boxes at the bottom). Choose which skill sits on which key in the System panel.
- System panel: Tab or I. Close panels: Esc. Save data (copy, download, load) is in the System panel.
- On a touch screen: stick bottom left; ATK, ROLL, E and SYS buttons on the right; tap a hotkey box to cast.
- Fish at the river, mine in the cave to the north-east, fight in the forest, smith and work tomes at the anvil in the house.
- Gates (purple portals) open each in-game day (20 minutes of play). Inside: beat the boss and step into its light to clear the gate, or take the blue portal home with your loot. Falling in a gate loses that gate's loot.
- Reaching level 10 opens a trial gate (gold); clearing it ranks you up to D.
- The game saves every minute, when you enter or leave a gate, and when the page is hidden or closed.

## Graphics and map

- **Art.** Tiles and characters come from Kenney's [Tiny Town](https://kenney.nl/assets/tiny-town) and [Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon) packs (CC0; the licence is in `public/art/KENNEY-LICENSE.txt`). Thanks, Kenney!
- **Drawn in code.** Water, the bridge, house floors and ore veins.
- **How tiles are chosen.** `src/world/tileArt.ts` picks each tile's picture from its kind, its neighbours and its position, so the same map always looks the same.
- **Light.** Gates are dark: you, torches and portals give light. At home the day turns to night during the last part of each 20-minute day.
- **Map.** A minimap sits at the top right. **M** (or a tap on the minimap) opens the full map with a legend. Inside a gate, rooms appear on the map once you step into them, and the explored rooms are saved with the gate run.
- **Controls list.** A list of the keys sits under the minimap. **H** hides or shows it (remembered in this browser). It is not shown on touch screens, which have labelled buttons.
- **Clock.** The in-game time sits under the minimap (each 20-minute day runs 06:00 to 06:00; blue at night). It stands still inside gates.
- **Languages.** English, Simplified Chinese and Japanese. The game starts in your browser's language; switch with the Language button in the System panel (Tab). Menus and messages are translated; monster, item and skill names stay in English.
- **Zoom.** The world is drawn at 1.5� by default. The mouse wheel or **+** / **-** switches between 1�, 1.5� and 2�; the HUD and panels never zoom. The choice is kept in this browser.
- **Dying and shrines.** At 0 HP the screen fades and **YOU DIED** names what beat you. Pick an attuned shrine to wake beside it with full HP and 2 seconds of safety. Press **E** at a waystone to attune to it: the home region has Home (attuned from the start), Riverside and Cave Mouth, and future towns and villages add their own. Dying costs nothing extra; falling in a gate still loses that gate's loot.
- **Reduced motion.** With *reduce motion* switched on in the system settings, the screen does not shake and hits do not pause the game.

## Mouse and shield

- **Left-click** attacks the way you face (Space and J still work).
- **Hold right-click** (or **Q**, or the GRD touch pad) to raise a shield: you move slowly and cannot attack, roll or cast.
- A blocked hit does a quarter of its damage. Raise the shield just before a hit lands (within 0.2 s) to **parry**: no damage, and the monster reels for a second.
- Blocking builds the **Guard** behaviour (1 per block, 3 per parry), which can unlock Stone Auras and Quick Strikes.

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
