# Plan 2C: Graphics and Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Ascent's shape-drawn placeholder art with Kenney pixel art, and add lighting, effects, a minimap and a full map with fog of war in gates.

**Architecture:**
- **Pure helpers, tested.** `src/world/tileArt.ts` picks a picture per tile. `src/world/mapView.ts` handles rooms and fog. `src/game/daylight.ts` handles the night curve.
- **Phaser glue.** `src/scenes/artTiles.ts`, `fx.ts`, `lighting.ts` and `mapPainter.ts`, plus `src/entities/look.ts`.
- **Collision is unchanged.** The existing kind layer stays as the collision layer, but hidden. A second tilemap layer draws the art.
- **No rules change.** Nothing in `src/core` changes.

**Tech Stack:** TypeScript 7, Phaser 3.90.0 (exact pin), Vite 8, Vitest 5, Playwright 1.66 (installed Edge, `channel: 'msedge'`).

**Spec:** `docs/superpowers/specs/2026-12-12-graphics-and-map-design.md`

**Working rules (all tasks):**
- **Where to run.** Work in `game/`, and run every command from `game/`.
- **Line endings.** Files use CRLF line endings. Edit with an editor tool, not multi-line regex or sed.
- **What not to touch.** Never touch `src/core`, and never commit anything under the repo-root `.claude/` or `.impeccable/`.
- **Checks before every commit:** `npm test` (all pass), `npx tsc --noEmit` (clean). For tasks that touch scenes, also run `npm run e2e`. It starts its own Vite on port 5199 and fails on any console error, so it catches runtime crashes. Never run `npx playwright install`.
- **Commit trailer:** `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- **Kenney frame numbers** are `row * 12 + column` in `tilemap_packed.png` (192×176, 16 px tiles). All frame numbers used are named in `TOWN` / `DUNGEON` in `tileArt.ts`.

---

### Task 1: Ship the Kenney sheets and load them

**Files:**
- Create: `game/public/art/kenney-town.png`, `game/public/art/kenney-dungeon.png`, `game/public/art/KENNEY-LICENSE.txt` (copies)
- Modify: `game/src/scenes/BootScene.ts`

- [ ] **Step 1: Copy the files**

```bash
K="C:/Users/ASUS/AppData/Local/Temp/claude/s/444012161564/scratchpad/kenney"
mkdir -p public/art
cp "$K/town/Tilemap/tilemap_packed.png" public/art/kenney-town.png
cp "$K/dungeon/Tilemap/tilemap_packed.png" public/art/kenney-dungeon.png
cp "$K/town/License.txt" public/art/KENNEY-LICENSE.txt
ls -l public/art
```

Expected: three files. The PNGs are a few KB each and the licence mentions CC0.

- [ ] **Step 2: Load the sheets in BootScene**

In `src/scenes/BootScene.ts`, add this method above `create()`:

```ts
  preload(): void {
    // Kenney "Tiny Town" and "Tiny Dungeon" (CC0), 16 px tiles, 12 per row.
    this.load.spritesheet('town', 'art/kenney-town.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('dungeon', 'art/kenney-dungeon.png', { frameWidth: 16, frameHeight: 16 });
  }
```

The path is relative (no leading `/`) because `vite.config.ts` uses `base: './'` and the hosted build is served from a sub-path.

- [ ] **Step 3: Check that both builds ship the files**

Run: `npm run build && ls dist/art`
Expected: `KENNEY-LICENSE.txt  kenney-dungeon.png  kenney-town.png`

Then run `npm test`, `npx tsc --noEmit` and `npm run e2e`. All must pass.

- [ ] **Step 4: Commit**

```bash
git add public/art src/scenes/BootScene.ts
git commit -m "feat(game): ship and load the Kenney Tiny Town and Tiny Dungeon sheets

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Pure tile-art picker

**Files:**
- Create: `game/src/world/tileArt.ts`
- Test: `game/tests/world/tileArt.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/world/tileArt.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { generateDungeon } from '../../src/core/gates/dungeon';
import { DATA } from '../../src/data';
import { buildDungeonMap } from '../../src/world/dungeonMap';
import { HOME_MAP } from '../../src/world/homeMap';
import { parseMap, tileAt, type Grid, type TileKind } from '../../src/world/map';
import {
  ART, ART_KEYS, artFor, FOAM_E, FOAM_N, FOAM_S, FOAM_W, tileHash, torchSpots, waterMask,
} from '../../src/world/tileArt';

const KIND: Record<string, TileKind> = {
  '.': 'grass', T: 'tree', '~': 'water', '=': 'bridge', '#': 'rock', ',': 'cave', o: 'ore', H: 'wall', _: 'floor', A: 'anvil',
};
const grid = (rows: string[]): Grid => ({
  width: rows[0]!.length, height: rows.length, tiles: rows.map((r) => [...r].map((c) => KIND[c]!)),
});
const allArt = (g: Grid) => g.tiles.flatMap((row, y) => row.map((_, x) => artFor(g, x, y)));
const dungeon = (seed: number) => buildDungeonMap(generateDungeon(seed, 'E', DATA.monsters));

describe('tile art', () => {
  it('gives every picture at least one drawing step', () => {
    expect(ART_KEYS.length).toBeGreaterThan(20);
    for (const k of ART_KEYS) expect(ART[k]!.length, k).toBeGreaterThan(0);
  });

  it('picks a known picture for every tile of the home map and of dungeons', () => {
    for (const m of [parseMap(HOME_MAP), dungeon(1), dungeon(2), dungeon(3)]) {
      for (const k of allArt(m)) expect(ART[k], k).toBeDefined();
    }
  });

  it('is the same every time, with some variety on grass', () => {
    const home = parseMap(HOME_MAP);
    expect(allArt(home)).toEqual(allArt(home));
    const grassArt = new Set(home.tiles.flatMap((row, y) => row.flatMap((k, x) => (k === 'grass' ? [artFor(home, x, y)] : []))));
    expect(grassArt.size).toBeGreaterThan(1);
  });

  it('hashes tiles into 0..99', () => {
    for (let x = 0; x < 40; x++) for (let y = 0; y < 40; y++) {
      const h = tileHash(x, y);
      expect(Number.isInteger(h) && h >= 0 && h < 100).toBe(true);
    }
  });

  it('shows a brick face only where open ground lies below', () => {
    const g = grid(['###', '#,#', '###']);
    expect(artFor(g, 1, 0)).toMatch(/^wall_face/); // cave floor below
    expect(artFor(g, 0, 0)).toMatch(/^wall_top/); // rock below
    expect(artFor(g, 1, 2)).toMatch(/^wall_top/); // map edge below
    expect(artFor(grid(['#', 'o']), 0, 0)).toMatch(/^wall_face/); // an ore vein sits on the floor
  });

  it('roofs house walls that stand on walls, and shows a wall face otherwise', () => {
    const g = grid(['HHH', 'H_H', 'HHH', '...']);
    expect(artFor(g, 1, 0)).toBe('house_face'); // floor below
    expect(artFor(g, 0, 0)).toBe('roof'); // wall below
    expect(artFor(g, 0, 2)).toBe('house_face'); // grass below
    expect(artFor(g, 1, 1)).toBe('planks');
  });

  it('puts foam on the land sides of water only', () => {
    const g = grid(['.~~.', '.~~.', '.==.']);
    expect(waterMask(g, 1, 1) & FOAM_W).toBe(FOAM_W); // grass to the west
    expect(waterMask(g, 1, 1) & FOAM_E).toBe(0); // water to the east
    expect(waterMask(g, 1, 1) & FOAM_S).toBe(0); // a bridge counts as water
    expect(waterMask(g, 1, 0) & FOAM_N).toBe(0); // so does the map edge
    expect(artFor(g, 2, 1)).toBe(`water${waterMask(g, 2, 1)}`);
  });

  it('places torches on plain brick faces above cave floor', () => {
    for (const m of [parseMap(HOME_MAP), dungeon(5)]) {
      const spots = torchSpots(m);
      expect(spots.length).toBeGreaterThan(0);
      for (const p of spots) {
        expect(tileAt(m, p.x, p.y)).toBe('rock');
        expect(tileAt(m, p.x, p.y + 1)).toBe('cave');
        expect(artFor(m, p.x, p.y)).toBe('wall_face');
      }
    }
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run tests/world/tileArt.test.ts`
Expected: FAIL, because `../../src/world/tileArt` cannot be resolved.

- [ ] **Step 3: Write the module**

`src/world/tileArt.ts`:

```ts
import { SOLID_KINDS, tileAt, type Grid, type Point, type TileKind } from './map';

/** One drawing step of a composed tile: a frame of a Kenney sheet, or a shape drawn in code. */
export type ArtOp =
  | { sheet: 'town' | 'dungeon'; frame: number }
  | { draw: 'water'; mask: number }
  | { draw: 'bridge' | 'planks' | 'ore' | 'rubble' };

/** Frames in Kenney's Tiny Town tilemap_packed.png (row * 12 + column). */
export const TOWN = {
  grass: 0, grassTuft: 1, grassFlower: 2, autumn: 3, pine: 4, bush: 5, oak: 16, roof: 52, woodWall: 72,
} as const;

/** Frames in Kenney's Tiny Dungeon tilemap_packed.png (row * 12 + column). */
export const DUNGEON = {
  top: 0, topRocky: 12, faceBars: 28, torch: 29, face: 40, sand: 48, sandSpeck: 49, anvil: 74,
  player: 88, knight: 96, slime: 108, cyclops: 109, beast: 123, hornedBeast: 124,
} as const;

/** Water foam sides in a water mask: set when that neighbour is land. */
export const FOAM_N = 1;
export const FOAM_E = 2;
export const FOAM_S = 4;
export const FOAM_W = 8;

const town = (frame: number): ArtOp => ({ sheet: 'town', frame });
const dungeon = (frame: number): ArtOp => ({ sheet: 'dungeon', frame });

function buildArt(): Record<string, readonly ArtOp[]> {
  const grass = town(TOWN.grass);
  const sand = dungeon(DUNGEON.sand);
  const art: Record<string, readonly ArtOp[]> = {
    grass: [grass],
    grass_tuft: [town(TOWN.grassTuft)],
    grass_flower: [town(TOWN.grassFlower)],
    // Trees and props have transparent backgrounds, so grass goes underneath.
    pine: [grass, town(TOWN.pine)],
    oak: [grass, town(TOWN.oak)],
    bush: [grass, town(TOWN.bush)],
    autumn: [grass, town(TOWN.autumn)],
    bridge: [{ draw: 'bridge' }],
    wall_top: [dungeon(DUNGEON.top)],
    wall_top_rocky: [dungeon(DUNGEON.topRocky)],
    wall_face: [dungeon(DUNGEON.face)],
    wall_face_bars: [dungeon(DUNGEON.faceBars)],
    sand: [sand],
    sand_speck: [dungeon(DUNGEON.sandSpeck)],
    ore: [sand, { draw: 'ore' }],
    ore_spent: [sand, { draw: 'rubble' }],
    house_face: [town(TOWN.woodWall)],
    roof: [town(TOWN.roof)],
    planks: [{ draw: 'planks' }],
    anvil: [{ draw: 'planks' }, dungeon(DUNGEON.anvil)],
  };
  for (let mask = 0; mask < 16; mask++) art[`water${mask}`] = [{ draw: 'water', mask }];
  return art;
}

/** Every composed tile picture, by key. Scenes bake them into one strip in ART_KEYS order. */
export const ART: Readonly<Record<string, readonly ArtOp[]>> = buildArt();
export const ART_KEYS: readonly string[] = Object.keys(ART);

/** A fixed pseudo-random number 0–99 per tile, so variants never change between visits. */
export function tileHash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 100;
}

/** Water, a bridge and the map edge never get foam against them. */
const wet = (k: TileKind | null) => k === null || k === 'water' || k === 'bridge';

/** Which sides of a water tile touch land (FOAM_N | FOAM_E | FOAM_S | FOAM_W). */
export function waterMask(g: Grid, x: number, y: number): number {
  return (wet(tileAt(g, x, y - 1)) ? 0 : FOAM_N)
    | (wet(tileAt(g, x + 1, y)) ? 0 : FOAM_E)
    | (wet(tileAt(g, x, y + 1)) ? 0 : FOAM_S)
    | (wet(tileAt(g, x - 1, y)) ? 0 : FOAM_W);
}

/** Open ground below a wall shows its brick face. An ore vein sits on the floor, so it counts. */
const openGround = (k: TileKind | null) => k !== null && (k === 'ore' || !SOLID_KINDS.has(k));

/** A wall-mounted torch: on rock above cave floor, every fifth column. */
export function isTorchSpot(g: Grid, x: number, y: number): boolean {
  return x % 5 === 2 && tileAt(g, x, y) === 'rock' && tileAt(g, x, y + 1) === 'cave';
}

export function torchSpots(g: Grid): Point[] {
  const out: Point[] = [];
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (isTorchSpot(g, x, y)) out.push({ x, y });
  return out;
}

/** The picture (an ART key) for one tile, from its kind, its neighbours and its position hash. */
export function artFor(g: Grid, x: number, y: number): string {
  const kind = tileAt(g, x, y);
  const h = tileHash(x, y);
  switch (kind) {
    case 'grass':
      return h < 6 ? 'grass_flower' : h < 16 ? 'grass_tuft' : 'grass';
    case 'tree':
      return h < 10 ? 'oak' : h < 18 ? 'bush' : h < 24 ? 'autumn' : 'pine';
    case 'water':
      return `water${waterMask(g, x, y)}`;
    case 'bridge':
      return 'bridge';
    case 'rock':
      if (openGround(tileAt(g, x, y + 1))) return h < 12 && !isTorchSpot(g, x, y) ? 'wall_face_bars' : 'wall_face';
      return h < 8 ? 'wall_top_rocky' : 'wall_top';
    case 'cave':
      return h < 20 ? 'sand_speck' : 'sand';
    case 'ore':
      return 'ore';
    case 'wall':
      return tileAt(g, x, y + 1) === 'wall' ? 'roof' : 'house_face';
    case 'floor':
      return 'planks';
    case 'anvil':
      return 'anvil';
    default:
      return 'wall_top';
  }
}
```

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npx vitest run tests/world/tileArt.test.ts`
Expected: 8 passed. Then `npm test` (all pass) and `npx tsc --noEmit` (clean).

- [ ] **Step 5: Commit**

```bash
git add src/world/tileArt.ts tests/world/tileArt.test.ts
git commit -m "feat(game): pick a pixel-art picture for each tile from its kind, neighbours and position

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Draw the world with the art

**Files:**
- Create: `game/src/scenes/artTiles.ts`
- Modify: `game/src/scenes/textures.ts`, `game/src/scenes/BootScene.ts`, `game/src/scenes/ArenaScene.ts`, `game/src/scenes/WorldScene.ts`

- [ ] **Step 1: Create `src/scenes/artTiles.ts`**

```ts
import Phaser from 'phaser';
import { ART, ART_KEYS, FOAM_E, FOAM_N, FOAM_S, FOAM_W, type ArtOp } from '../world/tileArt';

/** Texture key of the composed tile strip. Each picture is also a frame named by its ART key. */
export const ART_TEXTURE = 'art';
const SHEET_COLS = 12;
const T = 16;

/** Position of each picture in the strip; the art tilemap layer uses these as tile indices. */
export const ART_INDEX: ReadonlyMap<string, number> = new Map(ART_KEYS.map((k, i) => [k, i]));
const WATER_KEYS = ART_KEYS.filter((k) => k.startsWith('water'));

type Ctx = CanvasRenderingContext2D;

function drawWater(ctx: Ctx, x: number, mask: number, phase: number): void {
  ctx.fillStyle = '#2f6fa8';
  ctx.fillRect(x, 0, T, T);
  ctx.fillStyle = '#3a7cb6';
  ctx.fillRect(x, 6, T, 4);
  // Ripples slide sideways a little each phase, so the river shimmers.
  ctx.fillStyle = '#8cc4ec';
  for (const row of [3, 8, 12]) ctx.fillRect(x + ((row * 5 + phase * 3) % 12), row, 4, 1);
  ctx.fillStyle = '#d8eef8';
  if (mask & FOAM_N) ctx.fillRect(x, 0, T, 2);
  if (mask & FOAM_S) ctx.fillRect(x, T - 2, T, 2);
  if (mask & FOAM_W) ctx.fillRect(x, 0, 2, T);
  if (mask & FOAM_E) ctx.fillRect(x + T - 2, 0, 2, T);
}

const DRAW: Record<'bridge' | 'planks' | 'ore' | 'rubble', (ctx: Ctx, x: number) => void> = {
  bridge(ctx, x) {
    ctx.fillStyle = '#9a7445';
    ctx.fillRect(x, 0, T, T);
    ctx.fillStyle = '#6b4f2b';
    for (let i = 3; i < T; i += 4) ctx.fillRect(x + i, 0, 1, T);
    ctx.fillStyle = '#4a3420';
    ctx.fillRect(x, 0, T, 2);
    ctx.fillRect(x, T - 2, T, 2);
  },
  planks(ctx, x) {
    ctx.fillStyle = '#b08a5a';
    ctx.fillRect(x, 0, T, T);
    ctx.fillStyle = '#93704a';
    for (let row = 3; row < T; row += 4) ctx.fillRect(x, row, T, 1);
    ctx.fillRect(x + 5, 0, 1, 3);
    ctx.fillRect(x + 11, 4, 1, 3);
    ctx.fillRect(x + 3, 8, 1, 3);
    ctx.fillRect(x + 9, 12, 1, 3);
  },
  ore(ctx, x) {
    ctx.fillStyle = '#5c5c66';
    ctx.fillRect(x + 3, 5, 10, 8);
    ctx.fillRect(x + 4, 4, 8, 10);
    ctx.fillStyle = '#80808c';
    ctx.fillRect(x + 4, 5, 5, 3);
    ctx.fillStyle = '#d08a3c';
    ctx.fillRect(x + 5, 9, 2, 2);
    ctx.fillRect(x + 9, 7, 2, 2);
    ctx.fillRect(x + 10, 11, 1, 1);
    ctx.fillStyle = '#ffe0a0';
    ctx.fillRect(x + 9, 7, 1, 1);
  },
  rubble(ctx, x) {
    ctx.fillStyle = '#6a6a72';
    ctx.fillRect(x + 4, 10, 3, 2);
    ctx.fillRect(x + 9, 11, 2, 2);
    ctx.fillRect(x + 7, 8, 2, 1);
  },
};

function paint(scene: Phaser.Scene, ctx: Ctx, ops: readonly ArtOp[], x: number, phase: number): void {
  for (const op of ops) {
    if ('sheet' in op) {
      const img = scene.textures.get(op.sheet).getSourceImage() as CanvasImageSource;
      ctx.drawImage(img, (op.frame % SHEET_COLS) * T, Math.floor(op.frame / SHEET_COLS) * T, T, T, x, 0, T, T);
    } else if (op.draw === 'water') {
      drawWater(ctx, x, op.mask, phase);
    } else {
      DRAW[op.draw](ctx, x);
    }
  }
}

/** Compose every tile picture into one canvas strip. Call once, after the Kenney sheets load. */
export function bakeArtTiles(scene: Phaser.Scene): void {
  if (scene.textures.exists(ART_TEXTURE)) return;
  const tex = scene.textures.createCanvas(ART_TEXTURE, T * ART_KEYS.length, T)!;
  const ctx = tex.getContext();
  ART_KEYS.forEach((k, i) => {
    paint(scene, ctx, ART[k]!, i * T, 0);
    tex.add(k, 0, i * T, 0, T, T);
  });
  tex.refresh();
}

/** Redraw the water pictures for shimmer phase 0–2. */
export function animateWater(scene: Phaser.Scene, phase: number): void {
  const tex = scene.textures.get(ART_TEXTURE) as Phaser.Textures.CanvasTexture;
  const ctx = tex.getContext();
  for (const k of WATER_KEYS) {
    const x = ART_INDEX.get(k)! * T;
    ctx.clearRect(x, 0, T, T);
    paint(scene, ctx, ART[k]!, x, phase);
  }
  tex.refresh();
}
```

- [ ] **Step 2: Swap the procedural tile strip for a blank collision strip in `textures.ts`**

In `src/scenes/textures.ts`, make four changes:

1. Delete the `speckle` function and the whole `DRAW` record.
2. Change the import to `import { TILE_KINDS } from '../world/map';`.
3. Replace the line `bake(scene, 'tiles', 16 * TILE_KINDS.length, 16, (g) => TILE_KINDS.forEach((k, i) => DRAW[k](g, i * 16)));` with:

```ts
  // The hidden collision layer needs a tileset; its pictures are never shown.
  if (!scene.textures.exists('kinds')) scene.textures.createCanvas('kinds', 16 * TILE_KINDS.length, 16);
```

4. Delete the `bake(scene, 'depleted', ...)` block. Spent ore now uses the `ore_spent` art frame.

Keep every other bake for now: player, monsters, swing, bobber, gates, portals and trap. Task 4 replaces the character bakes.

- [ ] **Step 3: Bake the art at boot**

In `src/scenes/BootScene.ts`, import `bakeArtTiles` from `./artTiles`. In `create()`, call it right after `makeTextures(this);`:

```ts
    makeTextures(this);
    bakeArtTiles(this);
```

- [ ] **Step 4: Two tilemap layers in `ArenaScene.setupArena`**

In `src/scenes/ArenaScene.ts`:

1. Add the imports `import { artFor } from '../world/tileArt';` and `import { ART_INDEX, ART_TEXTURE } from './artTiles';`.
2. Add `tileAt` to the `../world/map` import.
3. Add these fields next to `layer!`:

```ts
  /** The visible tiles. `layer` (one index per tile kind) is hidden and only handles collision. */
  artLayer!: Phaser.Tilemaps.TilemapLayer;
  /** Bumped whenever a tile changes, so the map knows to repaint. */
  mapVersion = 0;
```

4. Replace these five lines in `setupArena`, from `const data = grid.tiles.map(...)` through `this.layer.setCollision(...)`:

```ts
    // Collision uses one tile index per kind on a hidden layer; the art layer is what you see.
    const kinds = grid.tiles.map((row) => row.map((k) => TILE_KINDS.indexOf(k)));
    const kindMap = this.make.tilemap({ data: kinds, tileWidth: TILE, tileHeight: TILE });
    const kindSet = kindMap.addTilesetImage('kinds', 'kinds', TILE, TILE, 0, 0)!;
    this.layer = kindMap.createLayer(0, kindSet, 0, 0)!.setVisible(false);
    this.layer.setCollision([...SOLID_KINDS].map((k) => TILE_KINDS.indexOf(k)));
    const art = grid.tiles.map((row, y) => row.map((_, x) => this.artIndex(x, y)));
    const artMap = this.make.tilemap({ data: art, tileWidth: TILE, tileHeight: TILE });
    const artSet = artMap.addTilesetImage(ART_TEXTURE, ART_TEXTURE, TILE, TILE, 0, 0)!;
    this.artLayer = artMap.createLayer(0, artSet, 0, 0)!.setDepth(0);
    this.mapVersion = 0;
```

5. Replace `setTile` with:

```ts
  /** Change one tile in the grid and on screen (collision follows the new kind). */
  protected setTile(x: number, y: number, kind: TileKind): void {
    this.grid.tiles[y]![x] = kind;
    this.layer.putTileAt(TILE_KINDS.indexOf(kind), x, y);
    // A wall's face and water's foam depend on their neighbours, so repaint the 3×3 around the change.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (tileAt(this.grid, x + dx, y + dy) !== null) this.artLayer.putTileAt(this.artIndex(x + dx, y + dy), x + dx, y + dy);
      }
    }
    this.mapVersion++;
  }

  private artIndex(x: number, y: number): number {
    return ART_INDEX.get(artFor(this.grid, x, y)) ?? 0;
  }
```

- [ ] **Step 5: Shimmer the river and use the rubble frame at home**

In `src/scenes/WorldScene.ts`:

1. Import `animateWater` and `ART_TEXTURE` from `./artTiles`.
2. In `create()`, right after `this.setupArena(this.map, this.map.playerSpawn);`, add:

```ts
    let phase = 0;
    this.time.addEvent({ delay: 450, loop: true, callback: () => animateWater(this, (phase = (phase + 1) % 3)) });
```

3. In `refreshOres`, replace `'depleted'` with `ART_TEXTURE, 'ore_spent'`. The image call becomes `this.add.image((node.x + 0.5) * TILE, (node.y + 0.5) * TILE, ART_TEXTURE, 'ore_spent').setDepth(1)`.

- [ ] **Step 6: Run the checks**

Run: `npm test` (all pass), `npx tsc --noEmit` (clean), `npm run e2e` (1 passed; it fails on any console error).

- [ ] **Step 7: Commit**

```bash
git add src/scenes/artTiles.ts src/scenes/textures.ts src/scenes/BootScene.ts src/scenes/ArenaScene.ts src/scenes/WorldScene.ts
git commit -m "feat(game): draw home and gates with Kenney tiles on a visible art layer; shimmering river

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Pixel-art characters with shadows and a waddle

**Files:**
- Create: `game/src/entities/look.ts`
- Modify: `game/src/entities/Player.ts`, `game/src/entities/Monster.ts`, `game/src/scenes/textures.ts`

- [ ] **Step 1: Create `src/entities/look.ts`**

```ts
import Phaser from 'phaser';

const WADDLE_DEG = 7;
const WADDLE_MS = 55;
const SHADOW_DEPTH = 1.5;

/**
 * How a character looks beyond its frame: a soft ground shadow, an optional crown, a waddle
 * while it moves, and facing the way it moves. Only rotation is used: arcade physics ignores it,
 * while scaling would resize the physics body every frame.
 */
export class Look {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly crown: Phaser.GameObjects.Image | null;
  private clock = 0;

  constructor(private readonly sprite: Phaser.Physics.Arcade.Sprite, crowned = false) {
    const s = sprite.scale;
    this.shadow = sprite.scene.add.image(sprite.x, sprite.y, 'shadow').setScale(s).setDepth(SHADOW_DEPTH);
    this.crown = crowned ? sprite.scene.add.image(sprite.x, sprite.y, 'crown').setScale(s).setDepth(sprite.depth + 0.1) : null;
  }

  update(delta: number): void {
    const sp = this.sprite;
    const body = sp.body as Phaser.Physics.Arcade.Body | null;
    const vx = body?.velocity.x ?? 0;
    const vy = body?.velocity.y ?? 0;
    const moving = vx * vx + vy * vy > 25;
    this.clock = moving ? this.clock + delta : 0;
    sp.setAngle(moving ? Math.sin(this.clock / WADDLE_MS) * WADDLE_DEG : 0);
    if (Math.abs(vx) > 1) sp.setFlipX(vx < 0);
    this.shadow.setPosition(sp.x, sp.y + 7 * sp.scale).setVisible(sp.visible);
    this.crown?.setPosition(sp.x, sp.y - 9 * sp.scale).setAngle(sp.angle);
  }

  destroy(): void {
    this.shadow.destroy();
    this.crown?.destroy();
  }
}
```

- [ ] **Step 2: Replace the character bakes in `textures.ts`**

In `src/scenes/textures.ts`, delete these bakes: `'player'`, `'slime'`, `'wolf'`, `'boar'`, `'imp'`, `'slime_king'`, `'warden'`. Add these two:

```ts
  bake(scene, 'shadow', 12, 5, (g) => {
    g.fillStyle(0x000000, 0.35).fillEllipse(6, 2.5, 12, 5);
  });
  bake(scene, 'crown', 9, 6, (g) => {
    g.fillStyle(0xffd040).fillRect(0, 2, 9, 4).fillRect(0, 0, 1, 2).fillRect(4, 0, 1, 2).fillRect(8, 0, 1, 2);
    g.fillStyle(0xd04040).fillRect(4, 3, 1, 1);
  });
```

- [ ] **Step 3: Player uses Kenney frame 88**

In `src/entities/Player.ts`:

1. Add the imports `import { DUNGEON } from '../world/tileArt';` and `import { Look } from './look';`.
2. Add the field `private look!: Look;`.
3. In the constructor, change `super(scene, x, y, 'player');` to `super(scene, x, y, 'dungeon', DUNGEON.player);`.
4. Change the body line to `(this.body as Phaser.Physics.Arcade.Body).setSize(8, 6).setOffset(4, 10);`.
5. Add `this.look = new Look(this);` as the constructor's last line.
6. In `steer`, delete the line `if (v.x !== 0) this.setFlipX(v.x < 0);`. `Look` now flips from velocity, which also covers rolls.
7. Add these two methods:

```ts
  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.look.update(delta);
  }

  destroy(fromScene?: boolean): void {
    this.look?.destroy();
    super.destroy(fromScene);
  }
```

- [ ] **Step 4: Monsters use Kenney frames, with a base tint**

In `src/entities/Monster.ts`:

1. Replace the `TEXTURE` record with:

```ts
interface MonsterLook { frame: number; tint?: number; crown?: boolean }

/** Each monster's Kenney frame. Stone monsters are tinted grey; the Slime King wears a crown. */
const LOOKS: Record<string, MonsterLook> = {
  slime: { frame: DUNGEON.slime },
  wolf: { frame: DUNGEON.hornedBeast },
  boar: { frame: DUNGEON.beast },
  stone_imp: { frame: DUNGEON.cyclops, tint: 0xb4b4c4 },
  slime_king: { frame: DUNGEON.slime, crown: true },
  stone_warden: { frame: DUNGEON.knight, tint: 0x9a9aac },
};
const FALLBACK: MonsterLook = { frame: DUNGEON.slime };
```

2. Add the imports `import { DUNGEON } from '../world/tileArt';` and `import { Look } from './look';`.
3. Add the fields `private readonly baseTint: number | null;` and `private look!: Look;`.
4. Make the constructor body:

```ts
    super(scene, x, y, 'dungeon', (LOOKS[def.id] ?? FALLBACK).frame);
    const look = LOOKS[def.id] ?? FALLBACK;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = def.hp;
    this.baseTint = look.tint ?? null;
    this.setScale(size);
    this.setDepth(4);
    (this.body as Phaser.Physics.Arcade.Body).setSize(12, 10).setOffset(2, 6);
    this.restTint();
    this.look = new Look(this, look.crown === true);
```

5. In `showState`, change the last branch from `else if (this.brain.state !== 'strike') this.clearTint();` to `else if (this.brain.state !== 'strike') this.restTint();`.
6. Add these methods:

```ts
  /** Back to the monster's own colour (grey for stone monsters). */
  private restTint(): void {
    if (this.baseTint === null) this.clearTint();
    else this.setTint(this.baseTint);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.look.update(delta);
  }

  destroy(fromScene?: boolean): void {
    this.look?.destroy();
    super.destroy(fromScene);
  }
```

- [ ] **Step 5: Run the checks**

Run: `npm test`, `npx tsc --noEmit`, `npm run e2e`. All must pass.

- [ ] **Step 6: Commit**

```bash
git add src/entities src/scenes/textures.ts
git commit -m "feat(game): Kenney characters with ground shadows, a waddle, a crowned Slime King and grey stone monsters

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Particles, damage numbers, shake and hit-stop

**Files:**
- Create: `game/src/scenes/fx.ts`
- Modify: `game/src/scenes/textures.ts`, `game/src/scenes/ArenaScene.ts`, `game/src/scenes/WorldScene.ts`, `game/src/scenes/DungeonScene.ts`

- [ ] **Step 1: Add the spark texture**

In `makeTextures` (`src/scenes/textures.ts`), add:

```ts
  bake(scene, 'spark', 2, 2, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
  });
```

- [ ] **Step 2: Create `src/scenes/fx.ts`**

```ts
import Phaser from 'phaser';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type EmitterConfig = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

/** True when the system asks for less motion: then there is no screen shake and no hit-stop. */
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

const FONT = { fontFamily: 'monospace', stroke: '#000000', strokeThickness: 2, resolution: 2 };

/** One-shot effects for a play scene: particles, floating numbers, shake and hit-stop. */
export class Fx {
  /** Scene-clock time until which the arena holds still (hit-stop). */
  stopUntil = 0;
  private readonly calm = reducedMotion();
  private readonly sparks: Emitter;
  private readonly dustCloud: Emitter;
  private readonly drops: Emitter;
  private readonly chipsOut: Emitter;
  private readonly flare: Emitter;
  private readonly smoke: Emitter;

  constructor(private readonly scene: Phaser.Scene) {
    const make = (cfg: EmitterConfig) => scene.add.particles(0, 0, 'spark', { emitting: false, ...cfg }).setDepth(8);
    this.sparks = make({ lifespan: 260, speed: { min: 40, max: 110 }, scale: { start: 1.2, end: 0 }, tint: [0xffffff, 0xffe066] });
    this.dustCloud = make({ lifespan: 420, speed: { min: 8, max: 28 }, scale: { start: 1.6, end: 0.4 }, alpha: { start: 0.6, end: 0 }, tint: 0xc8b490 });
    this.drops = make({ lifespan: 520, speed: { min: 30, max: 70 }, angle: { min: -150, max: -30 }, gravityY: 220, scale: { start: 1.2, end: 0.6 }, tint: 0x9ad0ff });
    this.chipsOut = make({ lifespan: 460, speed: { min: 40, max: 90 }, angle: { min: -160, max: -20 }, gravityY: 260, tint: [0x80808c, 0xd08a3c] });
    this.flare = make({ lifespan: 520, speed: { min: 60, max: 140 }, scale: { start: 1.5, end: 0 }, alpha: { start: 1, end: 0 } });
    this.smoke = make({ lifespan: 520, speed: { min: 10, max: 40 }, scale: { start: 2.2, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: 0xd0d0d8 });
  }

  hit(x: number, y: number, crit: boolean): void {
    this.sparks.explode(crit ? 10 : 5, x, y);
  }

  dust(x: number, y: number): void {
    this.dustCloud.explode(6, x, y + 6);
  }

  splash(x: number, y: number, count = 8): void {
    this.drops.explode(count, x, y);
  }

  chips(x: number, y: number): void {
    this.chipsOut.explode(7, x, y);
  }

  /** An element-coloured burst for a skill. */
  burst(x: number, y: number, color: number): void {
    this.flare.setParticleTint(color);
    this.flare.explode(16, x, y);
  }

  /** A monster falls. */
  puff(x: number, y: number): void {
    this.smoke.explode(10, x, y);
  }

  levelUp(x: number, y: number): void {
    this.burst(x, y, 0xffd040);
    this.floatText(x, y - 14, 'LEVEL UP', '#ffd040', '10px', 1100);
  }

  /** A floating number: white for damage dealt, big yellow for a critical hit, red for damage taken. */
  number(x: number, y: number, amount: number, kind: 'dealt' | 'crit' | 'taken'): void {
    const color = kind === 'crit' ? '#ffe066' : kind === 'taken' ? '#ff7070' : '#ffffff';
    this.floatText(x, y - 8, String(amount), color, kind === 'crit' ? '11px' : '8px', 650);
  }

  shake(strong = false): void {
    if (!this.calm) this.scene.cameras.main.shake(strong ? 180 : 110, strong ? 0.008 : 0.004);
  }

  hitStop(ms: number): void {
    if (!this.calm) this.stopUntil = Math.max(this.stopUntil, this.scene.time.now + ms);
  }

  /** Rising motes over a gate or portal, until the returned emitter is destroyed. */
  motes(x: number, y: number, color: number): Emitter {
    return this.scene.add.particles(x, y, 'spark', {
      frequency: 160, lifespan: 1100, speedY: { min: -22, max: -8 }, speedX: { min: -4, max: 4 },
      x: { min: -6, max: 6 }, alpha: { start: 0.9, end: 0 }, scale: { start: 1, end: 0.3 }, tint: color,
    }).setDepth(3);
  }

  private floatText(x: number, y: number, text: string, color: string, size: string, ms: number): void {
    const t = this.scene.add.text(x, y, text, { ...FONT, fontSize: size, color }).setOrigin(0.5).setDepth(9);
    this.scene.tweens.add({ targets: t, y: y - 16, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }
}
```

- [ ] **Step 3: Use Fx in `ArenaScene`**

In `src/scenes/ArenaScene.ts`:

1. Add `import { Fx } from './fx';`.
2. Add the fields `fx!: Fx;` and `private lastLevel = 0;`.
3. Add `crit?: boolean` to `HitOptions`. Add `color: number` to the `Trap` interface.
4. In `setupArena`, just before `setPlayScene(this);`, add:

```ts
    this.fx = new Fx(this);
    this.lastLevel = session().core.state.player.level;
    this.physics.world.resume(); // in case the scene left during a hit-stop
```

5. At the top of `update`, right after `if (!this.ready) return;`, add:

```ts
    // Hit-stop: hold everything still for a few frames after a heavy blow.
    if (this.time.now < this.fx.stopUntil) {
      if (!this.physics.world.isPaused) this.physics.world.pause();
      return;
    }
    if (this.physics.world.isPaused) this.physics.world.resume();
```

6. Change `if (input.dodge) this.player.tryDodge(now, stats);` to:

```ts
      if (input.dodge && this.player.tryDodge(now, stats)) this.fx.dust(this.player.x, this.player.y);
```

7. After `if (!this.ready) return; // interact() may have started leaving the scene`, add:

```ts
    const level = s.core.state.player.level;
    if (level > this.lastLevel) this.fx.levelUp(this.player.x, this.player.y);
    this.lastLevel = level;
```

8. In `swing`, pass the crit: `this.hitMonster(m, damage(stats.attack, 0, crit), { slow, crit }, stats);`.
9. In `hitMonster`, replace the last line `if (m.hp <= 0) this.onMonsterDied(m);` with:

```ts
    this.fx.hit(m.x, m.y, o.crit === true);
    this.fx.number(m.x, m.y - 6 * m.size, dealt, o.crit ? 'crit' : 'dealt');
    if (o.crit) this.fx.hitStop(70);
    else if (m.def.boss) this.fx.hitStop(40);
    if (m.hp <= 0) {
      this.fx.puff(m.x, m.y);
      this.onMonsterDied(m);
    }
```

10. In `updateMonsters`, change `if (taken > 0) session().send({ type: 'DamageTaken', amount: taken });` to:

```ts
        if (taken > 0) {
          session().send({ type: 'DamageTaken', amount: taken });
          this.fx.shake();
          this.fx.number(this.player.x, this.player.y - 10, taken, 'taken');
        }
```

11. In `castSkill`, add a burst to each shape:
    - `arc`: add `this.fx.burst(cx, cy, color);` after `flashShape`.
    - `circle`: add `this.fx.burst(px, py, color);` after `flashShape`.
    - `line`: add `this.fx.burst(ex, ey, color);` after `flashShape`.
    - `aura`: add `this.fx.burst(px, py, color);` before the `break`.
    - `trap`: add `color` to the pushed object: `this.traps.push({ x, y, until: now + plan.durationMs, plan, sprite, skillId: id, counted: false, color });`.
12. In `updateEffects`, inside `if (sprung) {`, add `this.fx.burst(t.x, t.y, t.color);`.

- [ ] **Step 4: Effects in WorldScene**

In `src/scenes/WorldScene.ts`:

1. Add the field `private gateMotes = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();`. Reset it in `create()` next to `this.gateSprites = new Map();`.
2. In `interact`, replace the bite/caught handling. Change `if (out.kind === 'bite') this.bobber?.setY(this.bobber.y + 2);` to:

```ts
      if (out.kind === 'bite' && this.bobber) {
        this.bobber.setY(this.bobber.y + 2);
        this.fx.splash(this.bobber.x, this.bobber.y, 4);
      }
```

   Change `if (out.kind === 'caught' || out.kind === 'missed') this.bobber?.destroy();` to:

```ts
      if (out.kind === 'caught' && this.bobber) this.fx.splash(this.bobber.x, this.bobber.y, 12);
      if (out.kind === 'caught' || out.kind === 'missed') this.bobber?.destroy();
```

3. After `this.ores.deplete(node.id, now);`, add `this.fx.chips((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);`.
4. In `refreshGates`, destroy old motes next to the container cleanup, and add motes per gate:

```ts
    for (const e of this.gateMotes.values()) e.destroy();
    this.gateMotes.clear();
```

   Put that after the loop that destroys `gateSprites`. Inside the `for (const g of gates)` loop, after `this.gateSprites.set(g.id, c);`, add:

```ts
      this.gateMotes.set(g.id, this.fx.motes(c.x, c.y + 4, g.trial ? 0xffe08a : 0xc080ff));
```

- [ ] **Step 5: Effects in DungeonScene**

In `src/scenes/DungeonScene.ts`:

1. After `this.run?.mined.push(`${t.x},${t.y}`);`, add `this.fx.chips((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);`.
2. In `create()`, after the line that adds the `portal_home` image, add `this.fx.motes((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE + 4, 0x7fd0ff);`.
3. In `openClearPortal`, after the tween line, add `this.fx.motes(img.x, img.y + 4, 0xffe08a);`.

- [ ] **Step 6: Run the checks**

Run: `npm test`, `npx tsc --noEmit`, `npm run e2e`. All must pass.

- [ ] **Step 7: Commit**

```bash
git add src/scenes
git commit -m "feat(game): hit sparks, damage numbers, dust, splashes, ore chips, skill bursts, level-up, portal motes, shake and hit-stop

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Lighting: dark gates, torches and day/night at home

**Files:**
- Create: `game/src/game/daylight.ts`, `game/tests/game/daylight.test.ts`, `game/src/scenes/lighting.ts`
- Modify: `game/src/scenes/textures.ts`, `game/src/scenes/ArenaScene.ts`, `game/src/scenes/WorldScene.ts`, `game/src/scenes/DungeonScene.ts`

- [ ] **Step 1: Write the failing test**

`tests/game/daylight.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { dayFraction, MAX_NIGHT, nightDarkness } from '../../src/game/daylight';
import { DAY_MS } from '../../src/game/tuning';

describe('nightDarkness', () => {
  it('is full day for the first 60% of the day', () => {
    expect(nightDarkness(0)).toBe(0);
    expect(nightDarkness(0.3)).toBe(0);
    expect(nightDarkness(0.6)).toBe(0);
  });

  it('darkens through dusk, holds at night, and lifts at dawn', () => {
    expect(nightDarkness(0.675)).toBeCloseTo(MAX_NIGHT / 2);
    expect(nightDarkness(0.8)).toBe(MAX_NIGHT);
    expect(nightDarkness(0.94)).toBe(MAX_NIGHT);
    expect(nightDarkness(0.975)).toBeCloseTo(MAX_NIGHT / 2);
    expect(nightDarkness(1)).toBeCloseTo(0);
  });

  it('only gets darker through dusk', () => {
    let last = 0;
    for (let f = 0.6; f <= 0.75; f += 0.01) {
      expect(nightDarkness(f)).toBeGreaterThanOrEqual(last);
      last = nightDarkness(f);
    }
  });

  it('clamps out-of-range input', () => {
    expect(nightDarkness(-1)).toBe(0);
    expect(nightDarkness(2)).toBeCloseTo(0);
  });
});

describe('dayFraction', () => {
  it('turns the time left in the day into how far through it we are', () => {
    expect(dayFraction(DAY_MS)).toBe(0);
    expect(dayFraction(DAY_MS / 4)).toBe(0.75);
    expect(dayFraction(0)).toBe(1);
    expect(dayFraction(DAY_MS * 2)).toBe(0);
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run tests/game/daylight.test.ts`
Expected: FAIL, because the module is not found.

- [ ] **Step 3: Write `src/game/daylight.ts`**

```ts
import { DAY_MS } from './tuning';

/** Darkness of the deepest night at home (0 = none, 1 = black). */
export const MAX_NIGHT = 0.55;
/** Darkness inside every gate. */
export const DUNGEON_DARKNESS = 0.82;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** How far through the day we are (0 = morning, 1 = the next day starts), from the time left. */
export function dayFraction(nextDayInMs: number): number {
  return 1 - clamp01(nextDayInMs / DAY_MS);
}

/** Home darkness: day until 60%, dusk to 75%, night to 95%, then dawn as the new day nears. */
export function nightDarkness(fraction: number): number {
  const f = clamp01(fraction);
  if (f <= 0.6) return 0;
  if (f < 0.75) return (MAX_NIGHT * (f - 0.6)) / 0.15;
  if (f < 0.95) return MAX_NIGHT;
  return (MAX_NIGHT * (1 - f)) / 0.05;
}
```

- [ ] **Step 4: Run the test to make sure it passes**

Run: `npx vitest run tests/game/daylight.test.ts`
Expected: 5 passed.

- [ ] **Step 5: Add the light texture**

In `makeTextures` (`src/scenes/textures.ts`), add:

```ts
  // A soft white disc. Lighting erases it from the darkness; torches also add it in orange as a glow.
  if (!scene.textures.exists('light')) {
    const tex = scene.textures.createCanvas('light', 64, 64)!;
    const ctx = tex.getContext();
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    tex.refresh();
  }
```

- [ ] **Step 6: Create `src/scenes/lighting.ts`**

```ts
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../game/tuning';

export interface Light {
  x: number;
  y: number;
  radius: number;
}

const LIGHT_SIZE = 64; // the 'light' texture's width

/** A screen-sized layer of darkness with soft holes erased where lights are. */
export class Lighting {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly stamp: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene, private readonly color: number) {
    this.rt = scene.add.renderTexture(0, 0, VIEW_W, VIEW_H).setOrigin(0).setScrollFactor(0).setDepth(20);
    this.stamp = scene.make.image({ key: 'light', add: false });
  }

  /** Redraw for this frame. Darkness 0 hides the layer. Lights are in world pixels. */
  draw(darkness: number, lights: readonly Light[]): void {
    const on = darkness > 0.01;
    this.rt.setVisible(on);
    if (!on) return;
    const view = this.scene.cameras.main.worldView;
    this.rt.clear().fill(this.color, darkness);
    for (const l of lights) {
      const sx = l.x - view.x;
      const sy = l.y - view.y;
      if (sx < -l.radius || sy < -l.radius || sx > VIEW_W + l.radius || sy > VIEW_H + l.radius) continue;
      this.stamp.setScale((l.radius * 2) / LIGHT_SIZE);
      this.rt.erase(this.stamp, sx, sy);
    }
  }
}
```

- [ ] **Step 7: Torches and lighting in `ArenaScene`**

In `src/scenes/ArenaScene.ts`:

1. Add the imports `import { Lighting, type Light } from './lighting';` and `import { DUNGEON, torchSpots } from '../world/tileArt';`. Merge the second into the existing `artFor` import from `../world/tileArt`.
2. Add the fields:

```ts
  private lighting!: Lighting;
  private torches: { x: number; y: number; glow: Phaser.GameObjects.Image }[] = [];
```

3. In `setupArena`, after `this.auraRing = ...`, add:

```ts
    this.lighting = new Lighting(this, this.darkColor());
    this.torches = torchSpots(grid).map((p) => {
      const x = (p.x + 0.5) * TILE;
      const y = (p.y + 0.5) * TILE;
      this.add.image(x, y, 'dungeon', DUNGEON.torch).setDepth(1);
      const glow = this.add.image(x, y + 4, 'light').setTint(0xffa040).setBlendMode(Phaser.BlendModes.ADD).setDepth(21);
      return { x, y, glow };
    });
```

4. Add these methods, next to `bossForHud`:

```ts
  /** How dark this place is right now (0 = full light). */
  protected darkness(): number {
    return 0;
  }

  /** The colour of the dark. */
  protected darkColor(): number {
    return 0x05040a;
  }

  /** Light sources this frame, in world pixels: the player and flickering torches. */
  protected lights(): Light[] {
    const t = this.time.now;
    return [
      { x: this.player.x, y: this.player.y, radius: 84 },
      ...this.torches.map((tc, i) => ({ x: tc.x, y: tc.y + 6, radius: 44 + Math.sin(t / 110 + i * 1.7) * 3 })),
    ];
  }

  private updateLighting(): void {
    const dark = this.darkness();
    const t = this.time.now;
    // Torch glow flickers, and shows more as it gets darker.
    const strength = Math.min(1, 0.25 + dark * 1.5);
    this.torches.forEach((tc, i) => tc.glow.setAlpha((0.16 + Math.sin(t / 90 + i * 2.3) * 0.05) * strength));
    this.lighting.draw(dark, this.lights());
  }
```

5. In `update`, change the end to:

```ts
    this.updateEffects(now, stats);
    this.updateLighting();
    if (this.player.hp <= 0) this.onKnockedOut();
```

- [ ] **Step 8: Night at home**

In `src/scenes/WorldScene.ts`:

1. Add the imports `import { dayFraction, nightDarkness } from '../game/daylight';` and `import type { Light } from './lighting';`.
2. Add these overrides:

```ts
  protected darkness(): number {
    return nightDarkness(dayFraction(session().nextDayInMs));
  }

  protected darkColor(): number {
    return 0x0a1030;
  }

  /** Open gates glow at night too. */
  protected lights(): Light[] {
    const gates = session().core.state.world.gates.flatMap((g) => {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      return sp ? [{ x: (sp.x + 0.5) * TILE, y: (sp.y + 0.5) * TILE, radius: 40 }] : [];
    });
    return [...super.lights(), ...gates];
  }
```

- [ ] **Step 9: Darkness in gates**

In `src/scenes/DungeonScene.ts`:

1. Add the imports `import { DUNGEON_DARKNESS } from '../game/daylight';` and `import type { Light } from './lighting';`.
2. Add these overrides:

```ts
  protected darkness(): number {
    return DUNGEON_DARKNESS;
  }

  /** Portals light their surroundings. */
  protected lights(): Light[] {
    const at = (p: Point, radius: number): Light => ({ x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, radius });
    return [...super.lights(), at(this.homePortal, 40), ...(this.clearPortal ? [at(this.clearPortal, 56)] : [])];
  }
```

- [ ] **Step 10: Run the checks**

Run: `npm test`, `npx tsc --noEmit`, `npm run e2e`. All must pass.

- [ ] **Step 11: Commit**

```bash
git add src/game/daylight.ts tests/game/daylight.test.ts src/scenes
git commit -m "feat(game): dark gates lit by the player, torches and portals; day and night at home

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Map helpers and saved fog of war

**Files:**
- Create: `game/src/world/mapView.ts`, `game/tests/world/mapView.test.ts`
- Modify: `game/src/game/session.ts`, `game/tests/game/session.test.ts`

- [ ] **Step 1: Write the failing map test**

`tests/world/mapView.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { generateDungeon } from '../../src/core/gates/dungeon';
import { DATA } from '../../src/data';
import { buildDungeonMap, CELL_H, CELL_W } from '../../src/world/dungeonMap';
import { TILE_KINDS } from '../../src/world/map';
import { MAP_COLORS, revealed, roomAt } from '../../src/world/mapView';

const m = buildDungeonMap(generateDungeon(11, 'E', DATA.monsters));

describe('roomAt', () => {
  it('finds each room from its centre', () => {
    for (const r of m.rooms) expect(roomAt(m, r.center.x, r.center.y)).toBe(r.id);
  });

  it("counts a room's walls as part of it", () => {
    for (const r of m.rooms) {
      const ox = Math.floor(r.center.x / CELL_W) * CELL_W;
      const oy = Math.floor(r.center.y / CELL_H) * CELL_H;
      expect(roomAt(m, ox, oy)).toBe(r.id);
      expect(roomAt(m, ox + CELL_W - 1, oy + CELL_H - 1)).toBe(r.id);
    }
  });

  it('is null outside the map and in cells without a room', () => {
    expect(roomAt(m, -1, 0)).toBeNull();
    expect(roomAt(m, m.width, 0)).toBeNull();
    expect(roomAt(m, 0, m.height)).toBeNull();
    for (let cy = 0; cy < m.height / CELL_H; cy++) {
      for (let cx = 0; cx < m.width / CELL_W; cx++) {
        const used = m.rooms.some((r) => Math.floor(r.center.x / CELL_W) === cx && Math.floor(r.center.y / CELL_H) === cy);
        if (!used) expect(roomAt(m, cx * CELL_W + 1, cy * CELL_H + 1)).toBeNull();
      }
    }
  });
});

describe('revealed', () => {
  it('shows only tiles in visited rooms', () => {
    const [a, b] = m.rooms;
    expect(revealed(m, [a!.id], a!.center.x, a!.center.y)).toBe(true);
    expect(revealed(m, [a!.id], b!.center.x, b!.center.y)).toBe(false);
    expect(revealed(m, [], a!.center.x, a!.center.y)).toBe(false);
  });
});

describe('MAP_COLORS', () => {
  it('has a colour for every tile kind', () => {
    for (const k of TILE_KINDS) expect(MAP_COLORS[k]).toBeTypeOf('number');
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run tests/world/mapView.test.ts`
Expected: FAIL, because the module is not found.

- [ ] **Step 3: Write `src/world/mapView.ts`**

```ts
import { CELL_H, CELL_W, type DungeonMap } from './dungeonMap';
import type { TileKind } from './map';

/** Map colour of each tile kind. */
export const MAP_COLORS: Readonly<Record<TileKind, number>> = {
  grass: 0x4c8a3c, tree: 0x24502a, water: 0x2f6fa8, bridge: 0x9a7445, rock: 0x4a3a34,
  cave: 0xc8955c, ore: 0xd08a3c, wall: 0x7a5a3a, floor: 0xb08a5a, anvil: 0xff9a40,
};

/** Colour of map tiles not yet seen. */
export const FOG_COLOR = 0x0a0a12;

/** The room whose cell holds this tile (its walls and doors included), or null. */
export function roomAt(m: DungeonMap, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= m.width || y >= m.height) return null;
  const cx = Math.floor(x / CELL_W);
  const cy = Math.floor(y / CELL_H);
  const room = m.rooms.find((r) => Math.floor(r.center.x / CELL_W) === cx && Math.floor(r.center.y / CELL_H) === cy);
  return room ? room.id : null;
}

/** Is this tile in a room the player has entered? */
export function revealed(m: DungeonMap, visited: readonly number[], x: number, y: number): boolean {
  const r = roomAt(m, x, y);
  return r !== null && visited.includes(r);
}
```

- [ ] **Step 4: Run the test to make sure it passes**

Run: `npx vitest run tests/world/mapView.test.ts`
Expected: 5 passed.

- [ ] **Step 5: Write the failing Session tests**

In `tests/game/session.test.ts`, inside `describe('Session gate run', ...)`:

1. Update the four existing `toEqual` expectations to include `visited`:
   - `expect(again).toEqual({ gateId: 'g1', killed: ['r1m0'], mined: ['3,4'], hp: 12, visited: [] });`
   - Every `{ gateId: ..., killed: [], mined: [], hp: null }` becomes `{ gateId: ..., killed: [], mined: [], hp: null, visited: [] }`.
2. Add these tests at the end of the describe:

```ts
  it('keeps the rooms already explored', () => {
    const store = memoryStore();
    const s = make(store);
    s.gateRun('g1').visited.push(0, 2);
    s.save();
    expect(make(store).gateRun('g1').visited).toEqual([0, 2]);
  });

  it('loads a run saved before rooms were tracked, with nothing explored', () => {
    const store = memoryStore();
    store.setItem(GATE_RUN_KEY, JSON.stringify({ gateId: 'g1', killed: ['r1m0'], mined: [], hp: 5 }));
    expect(make(store).gateRun('g1')).toEqual({ gateId: 'g1', killed: ['r1m0'], mined: [], hp: 5, visited: [] });
  });

  it('ignores explored rooms that are not whole numbers', () => {
    const store = memoryStore();
    store.setItem(GATE_RUN_KEY, JSON.stringify({ gateId: 'g1', killed: [], mined: [], hp: null, visited: ['x', 1.5] }));
    expect(make(store).gateRun('g1').visited).toEqual([]);
  });
```

The file already imports `GATE_RUN_KEY` and `memoryStore`.

Run: `npx vitest run tests/game/session.test.ts`
Expected: FAIL. The `toEqual` checks miss `visited`, and `visited` is undefined.

- [ ] **Step 6: Add `visited` to `GateRun`**

In `src/game/session.ts`:

1. Add this field to the `GateRun` interface:

```ts
  /** Ids of rooms the player has entered (the map's fog of war). */
  visited: number[];
```

2. In `gateRun`, make the fresh run `{ gateId, killed: [], mined: [], hp: null, visited: [] }`.
3. In `loadRun`, after the `hp` line, add:

```ts
      // Runs saved before rooms were tracked have no list: nothing explored yet.
      const visited = Array.isArray(r.visited) && r.visited.every((v) => Number.isInteger(v)) ? (r.visited as number[]) : [];
```

   Make it return `{ gateId, killed: r.killed, mined: r.mined, hp, visited }`.

- [ ] **Step 7: Run the tests to make sure they pass**

Run: `npm test` (all pass) and `npx tsc --noEmit` (clean).

- [ ] **Step 8: Commit**

```bash
git add src/world/mapView.ts tests/world/mapView.test.ts src/game/session.ts tests/game/session.test.ts
git commit -m "feat(game): map colours, rooms by cell, and explored rooms saved with the gate run

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Minimap, full map (M) and fog of war in gates

**Files:**
- Create: `game/src/scenes/mapPainter.ts`
- Modify: `game/src/game/runtime.ts`, `game/src/game/touch.ts`, `game/src/scenes/ArenaScene.ts`, `game/src/scenes/WorldScene.ts`, `game/src/scenes/DungeonScene.ts`, `game/src/scenes/UIScene.ts`

- [ ] **Step 1: Map types in `runtime.ts`**

In `src/game/runtime.ts`, add `import type { Grid, Point } from '../world/map';` at the top. Then add:

```ts
export interface MapMarker {
  x: number;
  y: number;
  kind: 'gate' | 'trial' | 'anvil' | 'ore' | 'spent' | 'portal' | 'clear' | 'boss';
}

/** What the map shows of the scene the player is in. All positions are in tiles. */
export interface MapView {
  grid: Grid;
  /** Changes whenever the terrain or the explored area changes, so the UI knows to repaint. */
  version: number;
  /** Is this tile shown? (Inside gates, only explored rooms are.) */
  known(x: number, y: number): boolean;
  player: Point;
  markers: MapMarker[];
  title: string;
}
```

Add `mapView(): MapView;` to the `PlayScene` interface.

- [ ] **Step 2: Add `mapPressed` to `touch.ts`**

Add `mapPressed: false,` after `systemPressed: false,`.

- [ ] **Step 3: Base map view in `ArenaScene`**

In `src/scenes/ArenaScene.ts`, add `MapMarker` and `MapView` to the `../game/runtime` import, then add these methods after `hud()`:

```ts
  mapView(): MapView {
    return {
      grid: this.grid,
      version: this.mapVersion,
      known: (x, y) => this.isKnown(x, y),
      player: { x: this.player.x / TILE, y: this.player.y / TILE },
      markers: this.mapMarkers(),
      title: this.mapTitle(),
    };
  }

  /** Is this tile shown on the map? Everything is, unless a scene hides unexplored parts. */
  protected isKnown(_x: number, _y: number): boolean {
    return true;
  }

  protected mapMarkers(): MapMarker[] {
    return [];
  }

  protected mapTitle(): string {
    return 'Map';
  }
```

- [ ] **Step 4: Home map markers in `WorldScene`**

Import `type MapMarker` from `../game/runtime` and add:

```ts
  protected mapTitle(): string {
    return `Home region, day ${session().core.state.world.day}`;
  }

  protected mapMarkers(): MapMarker[] {
    const s = session();
    const out: MapMarker[] = [{ x: this.map.anvil.x, y: this.map.anvil.y, kind: 'anvil' }];
    for (const o of this.map.oreNodes) out.push({ x: o.x, y: o.y, kind: this.ores.available(o.id, s.time) ? 'ore' : 'spent' });
    for (const g of s.core.state.world.gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (sp) out.push({ x: sp.x, y: sp.y, kind: g.trial ? 'trial' : 'gate' });
    }
    return out;
  }
```

- [ ] **Step 5: Fog of war and markers in `DungeonScene`**

1. Import `revealed` and `roomAt` from `../world/mapView`, and `type MapMarker` from `../game/runtime`.
2. In `interact`, right after `if (this.run) this.run.hp = this.player.hp; // ...`, add `this.revealRoom();`.
3. Add:

```ts
  /** Entering a room reveals it on the map; the run saves the list. */
  private revealRoom(): void {
    const t = this.playerTile();
    const room = roomAt(this.dmap, t.x, t.y);
    if (!this.run || room === null || this.run.visited.includes(room)) return;
    this.run.visited.push(room);
    this.mapVersion++;
  }

  protected isKnown(x: number, y: number): boolean {
    return revealed(this.dmap, this.run?.visited ?? [], x, y);
  }

  protected mapTitle(): string {
    const gate = session().core.state.world.gates.find((g) => g.id === this.gateId);
    return gate ? `${gate.trial ? 'Trial gate' : 'Gate'}, rank ${gate.rank}` : 'Gate';
  }

  protected mapMarkers(): MapMarker[] {
    const out: MapMarker[] = [{ ...this.homePortal, kind: 'portal' }];
    if (this.clearPortal) out.push({ ...this.clearPortal, kind: 'clear' });
    if (this.boss?.active) out.push({ ...this.dmap.boss, kind: 'boss' });
    for (const room of this.dmap.rooms) {
      for (const p of room.oreSpots) if (tileAt(this.dmap, p.x, p.y) === 'ore') out.push({ ...p, kind: 'ore' });
    }
    // Only what the player has seen.
    return out.filter((m) => this.isKnown(m.x, m.y));
  }
```

- [ ] **Step 6: Create `src/scenes/mapPainter.ts`**

```ts
import Phaser from 'phaser';
import type { MapMarker, MapView } from '../game/runtime';
import { FOG_COLOR, MAP_COLORS } from '../world/mapView';

export const MARKER_COLORS: Readonly<Record<MapMarker['kind'], number>> = {
  gate: 0xc080ff, trial: 0xffe08a, anvil: 0xff9a40, ore: 0xe0a050, spent: 0x707070,
  portal: 0x7fd0ff, clear: 0xfff0a0, boss: 0xff4040,
};

/**
 * Paint the terrain at one pixel per tile, with unexplored tiles in fog, and return the texture key.
 * Each map size gets its own canvas, so an image showing one map never sees another's texture removed.
 */
export function paintMap(scene: Phaser.Scene, view: MapView): string {
  const { grid } = view;
  const key = `map-${grid.width}x${grid.height}`;
  const tex = (scene.textures.exists(key)
    ? scene.textures.get(key)
    : scene.textures.createCanvas(key, grid.width, grid.height)) as Phaser.Textures.CanvasTexture;
  const ctx = tex.getContext();
  const img = ctx.createImageData(grid.width, grid.height);
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const c = view.known(x, y) ? MAP_COLORS[grid.tiles[y]![x]!] : FOG_COLOR;
      const i = (y * grid.width + x) * 4;
      img.data[i] = (c >> 16) & 255;
      img.data[i + 1] = (c >> 8) & 255;
      img.data[i + 2] = c & 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return key;
}

/** Draw the markers and the blinking player dot over a map drawn at (ox, oy), `scale` px per tile. */
export function drawMarkers(
  g: Phaser.GameObjects.Graphics, view: MapView, ox: number, oy: number, scale: number, time: number, dot: number,
): void {
  for (const m of view.markers) {
    g.fillStyle(MARKER_COLORS[m.kind]).fillRect(ox + (m.x + 0.5) * scale - dot / 2, oy + (m.y + 0.5) * scale - dot / 2, dot, dot);
  }
  const blink = 0.55 + 0.45 * Math.sin(time / 160);
  g.fillStyle(0xffffff, blink).fillRect(ox + view.player.x * scale - dot / 2, oy + view.player.y * scale - dot / 2, dot + 1, dot + 1);
}
```

- [ ] **Step 7: Minimap and full map in `UIScene`**

In `src/scenes/UIScene.ts`:

1. Add the imports `import { drawMarkers, MARKER_COLORS, paintMap } from './mapPainter';`. Add `type MapMarker` to the `../game/runtime` import.
2. Below the `hkX` constant, add:

```ts
const MM_W = 96;
const MM_H = 64;
const MM_X = VIEW_W - MM_W - 6;
const MM_Y = 6;
```

3. Change `type Panel = 'none' | 'system' | 'anvil';` to `type Panel = 'none' | 'system' | 'anvil' | 'map';`.
4. Add the fields:

```ts
  private minimap!: Phaser.GameObjects.Image;
  private mapMarks!: Phaser.GameObjects.Graphics;
  private bigMarks!: Phaser.GameObjects.Graphics;
  private mapVersion = -1;
  private mapPlay: PlayScene | null = null;
  private bigMap: { x: number; y: number; scale: number } | null = null;
```

5. In `create()`, after `this.lastPlay = null;`, add:

```ts
    this.mapVersion = -1;
    this.mapPlay = null;
    this.bigMap = null;
```

   After the `this.panelLayer = ...` line, add:

```ts
    // Minimap, top right. Clicking or tapping it opens the full map.
    this.add.rectangle(MM_X - 1, MM_Y - 1, MM_W + 2, MM_H + 2, 0x05080f, 0.75).setOrigin(0).setStrokeStyle(1, 0x7fd0ff, 0.6);
    this.minimap = this.add.image(MM_X, MM_Y, '__DEFAULT').setOrigin(0).setVisible(false);
    this.mapMarks = this.add.graphics();
    this.bigMarks = this.add.graphics().setDepth(12);
    this.add.zone(MM_X, MM_Y, MM_W, MM_H).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggle('map'));
```

   After the `kb.addKey('I')` line, add `kb.addKey('M').on('down', () => this.toggle('map'));`.

6. In `update`, just before `this.promptText.setText(...)`, add `this.updateMap(play, time);`. After the `touch.systemPressed` block, add:

```ts
    if (touch.mapPressed) {
      touch.mapPressed = false;
      this.toggle('map');
    }
```

7. Add these methods after `bar(...)`:

```ts
  private updateMap(play: PlayScene, time: number): void {
    const view = play.mapView();
    if (play !== this.mapPlay || view.version !== this.mapVersion) {
      this.mapPlay = play;
      this.mapVersion = view.version;
      const key = paintMap(this, view);
      const sc = Math.min(MM_W / view.grid.width, MM_H / view.grid.height);
      this.minimap.setTexture(key).setScale(sc).setVisible(true)
        .setPosition(MM_X + (MM_W - view.grid.width * sc) / 2, MM_Y + (MM_H - view.grid.height * sc) / 2);
      if (this.panel === 'map') this.drawPanel();
    }
    this.mapMarks.clear();
    drawMarkers(this.mapMarks, view, this.minimap.x, this.minimap.y, this.minimap.scaleX, time, 2);
    this.bigMarks.clear();
    if (this.panel === 'map' && this.bigMap) drawMarkers(this.bigMarks, view, this.bigMap.x, this.bigMap.y, this.bigMap.scale, time, 4);
  }

  /** The full map: the same painted terrain, large, with a legend. */
  private drawMapPanel(): void {
    const play = playScene();
    if (!play?.player) return;
    const view = play.mapView();
    const key = paintMap(this, view);
    const w = view.grid.width;
    const h = view.grid.height;
    const scale = Math.min((VIEW_W - 60) / w, (VIEW_H - 92) / h);
    const x = Math.round(VIEW_W / 2 - (w * scale) / 2);
    const y = 38;
    this.text(28, 24, view.title, '#ffe08a'); // text() adds itself to panelLayer
    this.panelLayer.add(this.add.image(x, y, key).setOrigin(0).setScale(scale));
    this.bigMap = { x, y, scale };

    const legend: [MapMarker['kind'] | 'you', string][] = [
      ['you', 'You'], ['gate', 'Gate'], ['trial', 'Trial gate'], ['anvil', 'Anvil'], ['ore', 'Ore'],
      ['spent', 'Spent ore'], ['portal', 'Portal home'], ['clear', 'Clear portal'], ['boss', 'Boss'],
    ];
    const g = this.add.graphics();
    this.panelLayer.add(g);
    let lx = 28;
    let ly = VIEW_H - 50;
    for (const [kind, label] of legend) {
      const t = this.text(0, ly, label);
      if (lx + 8 + t.width > VIEW_W - 28) {
        lx = 28;
        ly += 11;
        t.setY(ly);
      }
      g.fillStyle(kind === 'you' ? 0xffffff : MARKER_COLORS[kind]).fillRect(lx, ly + 2, 5, 5);
      t.setX(lx + 8);
      lx += t.width + 18;
    }
  }
```

   `this.text(x, y, s, color)` is the existing helper: it creates the text and adds it to `panelLayer`.

8. In `drawPanel`:
   - Set `this.bigMap = null;` right after `this.panelLayer.removeAll(true);`.
   - Change the branch to:

```ts
    if (this.panel === 'system') this.drawSystem();
    else if (this.panel === 'map') this.drawMapPanel();
    else this.drawAnvil();
```

9. In `addTouchControls`, change the SYS pad line to these two pads:

```ts
    pad(VIEW_W - 30, 96, 'SYS', () => { touch.systemPressed = true; });
    pad(VIEW_W - 72, 96, 'MAP', () => { touch.mapPressed = true; });
```

- [ ] **Step 8: Run the checks**

Run: `npm test`, `npx tsc --noEmit`, `npm run e2e`. All must pass.

- [ ] **Step 9: Commit**

```bash
git add src/game/runtime.ts src/game/touch.ts src/scenes
git commit -m "feat(game): minimap, full map on M with a legend, and fog of war in gates

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Smoke test, README and builds

**Files:**
- Modify: `game/e2e/smoke.spec.ts`, `game/README.md`

- [ ] **Step 1: Extend the smoke test**

In `e2e/smoke.spec.ts`:

1. After the two existing `page.on(...)` lines, add:

```ts
  const failed: string[] = [];
  page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
```

2. After `await page.locator('canvas').click();`, add:

```ts
  // The Kenney sheets loaded and the composed tile strip exists.
  expect(await inWorld(page, "['town', 'dungeon', 'art'].every((k) => w.textures.exists(k))")).toBe(true);
```

3. After the Tab/Escape checks, add:

```ts
  await page.keyboard.press('m');
  expect(await inWorld(page, 'w.uiOpen')).toBe(true);
  await page.keyboard.press('Escape');
  expect(await inWorld(page, 'w.uiOpen')).toBe(false);
```

4. After `await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('dungeon'));` (the first one, before the reload), add:

```ts
  // Standing in the entrance room reveals it on the map.
  await page.waitForFunction(() => ((globalThis as any).ascentGame.scene.getScene('dungeon').run?.visited.length ?? 0) > 0);
```

5. Just before the final `expect(errors).toEqual([]);`, add:

```ts
  const visited = await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('dungeon').run.visited.length as number);
  expect(visited).toBeGreaterThan(0); // the explored room survived the reload
  expect(failed).toEqual([]);
```

Run: `npm run e2e`
Expected: 1 passed.

- [ ] **Step 2: README**

In `game/README.md`, add this section just before `## How it fits together`:

```markdown
## Graphics and map

- **Art.** Tiles and characters come from Kenney's [Tiny Town](https://kenney.nl/assets/tiny-town) and [Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon) packs (CC0; the licence is in `public/art/KENNEY-LICENSE.txt`). Thanks, Kenney!
- **Drawn in code.** Water, the bridge, house floors and ore veins.
- **How tiles are chosen.** `src/world/tileArt.ts` picks each tile's picture from its kind, its neighbours and its position, so the same map always looks the same.
- **Light.** Gates are dark: you, torches and portals give light. At home the day turns to night during the last part of each 20-minute day.
- **Map.** A minimap sits at the top right. **M** (or a tap on the minimap) opens the full map with a legend. Inside a gate, rooms appear on the map once you step into them, and the explored rooms are saved with the gate run.
- **Reduced motion.** With *reduce motion* switched on in the system settings, the screen does not shake and hits do not pause the game.
```

- [ ] **Step 3: Full checks and both builds**

```bash
npm test
npx tsc --noEmit
npm run e2e
npm run build:cdn
ls dist-cdn dist-cdn/art
```

Expected: all tests pass, typecheck is clean, e2e reports 1 passed, and `dist-cdn/art` holds both PNGs and the licence.

- [ ] **Step 4: Commit**

```bash
git add e2e/smoke.spec.ts README.md
git commit -m "test(game): smoke test checks the art loads, the map opens and gates reveal rooms; README credits Kenney

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
