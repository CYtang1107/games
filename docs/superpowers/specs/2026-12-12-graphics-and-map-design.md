# Ascent: graphics and map (Plan 2C design)

Approved 12 Dec 2026. Builds on Plan 2A and 2B (`game/`). Up to now, every image in the game was drawn from shapes in code. This plan adds pixel art, lighting, effects and a map. No rules (`src/core`) change.

## Art

- **Source.** Kenney *Tiny Town* and *Tiny Dungeon*. Both are CC0, so crediting is optional; we credit Kenney in the README anyway.
- **Files.** Each pack's `Tilemap/tilemap_packed.png` (192×176, 12 columns of 16 px tiles) is copied to `game/public/art/` as `kenney-town.png` and `kenney-dungeon.png`, with the licence as `KENNEY-LICENSE.txt`. Vite copies `public/` into both builds, so the hosted link ships the same files.
- **Loading.** BootScene loads both sheets as spritesheets (16×16 frames). A frame number is `row * 12 + col`.
- **No water tiles.** Neither pack has water, so water, the bridge, the house floor and ore veins are drawn in code.

## World tiles

- **Choosing a tile picture.** A pure module `src/world/tileArt.ts` picks one picture per tile from:
  - the tile's kind;
  - its neighbours: walls show a brick face when floor lies below, and water gets foam where it meets land;
  - a fixed position hash, for variants.

  The same map always looks the same.
- **Baking.** Each picture is a list of steps: Kenney frames stacked, or a shape drawn in code. At boot they are baked into one canvas strip, texture `art`. Water frames are redrawn every 450 ms so the river shimmers.
- **Collision stays as it is.** The existing kind layer still handles collision but is hidden. A second, visible tilemap layer shows the art. Changing a tile updates both layers and repaints the 3×3 around it.
- **Picks:**

| Tile | Picture |
|---|---|
| Grass | Town 0, with tufts (1) and flowers (2) on about 16% of tiles |
| Trees on grass | Pine 4 mostly; oak 16, bush 5 and autumn 3 as variants |
| Rock (cave walls, dungeon walls) | Brick face 40 (28 with bars as a variant) when the tile below is open; otherwise dark top 0 (12 rocky) |
| Cave floor | Sand 48 (49 speckled) |
| Ore | Sand with a code-drawn copper vein; spent ore shows rubble |
| House walls | Wood wall face 72 when not above another wall; otherwise red roof 52 |
| House floor | Code-drawn planks |
| Anvil | Planks with dungeon 74 |
| Torches | Dungeon 29 on some brick faces above cave floor, at every x where `x % 5 === 2` |

## Characters

| Character | Dungeon frame |
|---|---|
| Player | 88 |
| Slime | 108 |
| Wolf | 124 |
| Boar | 123 |
| Stone imp | 109, tinted grey |
| Slime King | 108 at ×2, with a code-drawn crown |
| Stone Warden | 96 at ×2, tinted grey |

- **Motion.** Every character gets a soft ground shadow, a waddle (a small rotation) while moving, and faces where it moves. Rotation is used because arcade physics ignores it. Scaling would resize the physics body every frame.
- **Tint.** A monster's state tint (flash, telegraph, slow, alert) returns to its base tint, not to none.

## Effects

- **Particles.**
  - Hit sparks, bigger on crits.
  - Dust when rolling.
  - A splash when fishing.
  - Chips when mining.
  - Element-coloured bursts for skills.
  - A puff when a monster dies.
  - A gold burst and "LEVEL UP".
  - Rising motes over gates and portals.
- **Damage numbers.** They float up and fade. Crits are bigger and yellow; damage taken is red.
- **Impact.** The screen shakes when the player is hit. Crits and boss hits cause a 40–70 ms hit-stop: the scene skips updates and physics pauses.
- **Reduced motion.** With `prefers-reduced-motion`, there is no shake and no hit-stop.
- **Lighting.** A screen-sized render texture is filled with darkness, and soft lights are erased from it.
  - In dungeons it is always dark (0.82). The lights are the player, flickering torches and the portals.
  - At home, darkness follows the 20-minute day: day for the first 60%, dusk until 75%, night (0.55) until 95%, then dawn. The lights are the player, gates and torches.
  - Torches also get a warm additive glow.

## Map

- **Minimap.** A 96×64 box at the top right. Terrain is painted 1 px per tile into a canvas texture and scaled to fit. It is repainted only when the scene changes, a tile changes or a room is revealed.
- **Markers.** Drawn every frame:
  - you (blinking white);
  - gates (violet; gold for the trial gate);
  - the anvil;
  - ore (copper, or grey while spent);
  - portals;
  - the boss, once its room has been seen.
- **Full map.** On M (or a MAP touch pad), the same texture is shown large with a legend. It pauses play like the other panels. The SYS touch pad moves down to make room.
- **Fog of war in gates.** A room is revealed when you step into its cell (`roomAt` in `src/world/mapView.ts`). Unrevealed tiles are dark. Revealed rooms are saved in the gate run (`GateRun.visited`), so a reload keeps them. Older saved runs without the field load with nothing revealed.

## Testing

- Unit tests:
  - `tileArt`: deterministic, every key exists, wall-face and roof rules, water foam mask, torch spots;
  - `daylight`: the curve;
  - `mapView`: `roomAt` and `revealed`;
  - Session: `GateRun.visited` round trip and old-run fallback.
- The Playwright smoke test also checks that the art loads with no failed requests, that M opens and closes the map, and that a gate reveals its first room.
- A manual play-test in the browser, then the hosted link is republished.
