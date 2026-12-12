# Ascent — Plan 2A: Playable Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser game you can play: walk the home region, fight slimes and wolves, fish the river, mine ore, smith gear at the anvil, and watch the System level you up and hand out skills, with saves that survive a reload.

**Architecture:**
- **Phaser layer.** A thin Phaser 3 layer (`src/scenes`, `src/entities`) sits on top of the finished rules core (`src/core`, `GameCore`).
- **Pure helpers.** Every piece of game-layer logic that can be pure lives in `src/world` and `src/game`, with Vitest tests. That covers:
  - map parsing;
  - the session bridge to `GameCore`, including timing and autosave;
  - fishing and mining state;
  - combat maths and the monster state machine;
  - notice text.
- **Phaser glue.** The Phaser classes only wire input, sprites and physics to those helpers.
- **No asset files.** All art is generated at runtime from shapes.

**Tech Stack:** Phaser 3.90.0, Vite 8, TypeScript 7, Vitest 5. Node 25.7.

**Scope.** Not in 2A; Plan 2B adds these:
- gate dungeons and daily gates;
- tome apply/combine/salvage and the Essence shop UI;
- casting skills from hotkeys;
- Export/Import buttons;
- the Playwright smoke test.

---

## Conventions (read first)

- **Where to work.** All work is in `game/`. Run every `npm`/`npx` command from `game/`. Never touch the Flask app at the repo root.
- **Commits.** End every commit message with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **TypeScript settings.** `noUncheckedIndexedAccess` stays off.
- **`.impeccable/`** at the repo root is untracked. Leave it alone and never commit it.
- **Rules core is read-only.** `src/core` and `src/data` are finished. Do not change them in this plan. If something seems to need a change there, stop and report it.
- **Reaching the rules.** Game-layer code reaches the rules only through `GameCore` (via `Session`) and the read-only data in `src/data`.
- **Randomness:**
  - Rules randomness stays inside `GameCore`.
  - The game layer may use `Math.random` only for presentation: the bite delay, crit rolls, and the new-game seed. Pass a `roll` function into pure helpers so tests can fix it.
- **Tile size is 16 px.** The view is 480×270, scaled to fit the window.

## File map

| File | Responsibility |
|---|---|
| `game/package.json` | add `phaser`, `vite`; scripts `dev`, `build`, `preview` |
| `game/vite.config.ts` | Vite config, `base: './'` so the build runs from any folder |
| `game/index.html` | page shell with `#game` |
| `game/src/main.ts` | creates the Phaser game |
| `game/src/game/tuning.ts` | game-layer numbers (speeds, timings, ranges) |
| `game/src/world/homeMap.ts` | the home region as ASCII rows |
| `game/src/world/map.ts` | parse the ASCII map; tile lookups; reachability |
| `game/src/game/storage.ts` | `safeStore()` (localStorage, or memory if unavailable) |
| `game/src/game/session.ts` | `Session`: wraps `GameCore`, game clock, kill timing, autosave, notice queue |
| `game/src/game/runtime.ts` | holds the current `Session` for scenes |
| `game/src/game/fishing.ts` | fishing bite/reel state machine |
| `game/src/game/mining.ts` | hold-to-mine progress; ore respawn timers |
| `game/src/game/combat.ts` | damage formula; monster brain state machine |
| `game/src/game/noticeText.ts` | turns `Notice`s into System log lines |
| `game/src/game/touch.ts` | shared touch-control state |
| `game/src/scenes/textures.ts` | draws all placeholder textures |
| `game/src/scenes/controls.ts` | keyboard + touch → one input snapshot per frame |
| `game/src/scenes/BootScene.ts` | textures, load save, damaged-save choice screen |
| `game/src/scenes/WorldScene.ts` | home region, player, monsters, fishing, mining, anvil trigger |
| `game/src/scenes/UIScene.ts` | HUD, System log, prompt, System panel, anvil panel, touch buttons |
| `game/src/entities/Player.ts` | player sprite: move, attack, dodge roll, hits taken |
| `game/src/entities/Monster.ts` | monster sprite: brain, hp, first-strike tracking |
| `game/tests/world/map.test.ts` etc. | tests for every pure helper |

---

### Task 1: Vite + Phaser tooling

**Files:**
- Modify: `game/package.json`, `game/tsconfig.json`, `game/README.md`
- Create: `game/vite.config.ts`, `game/index.html`, `game/src/main.ts`

- [ ] **Step 1: Install the libraries**

Run in `game/`:
```bash
npm install phaser@3.90.0
npm install -D vite@^8.4.2
```
Expected: `package.json` gains `"dependencies": { "phaser": "3.90.0" }` and `vite` in `devDependencies`. `package-lock.json` is updated.

- [ ] **Step 2: Add the scripts**

In `game/package.json`, replace the `"scripts"` object with:
```json
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
```

- [ ] **Step 3: Create `game/vite.config.ts`**

```ts
import { defineConfig } from 'vite';

// base './' makes the built files work from any folder or host.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
});
```

- [ ] **Step 4: Include it in `game/tsconfig.json`**

Change the `"include"` line to:
```json
  "include": ["src", "tests", "vitest.config.ts", "vite.config.ts"]
```

- [ ] **Step 5: Create `game/index.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ascent</title>
<meta name="claude:search" content="Ascent is a small top-down pixel action RPG played in the browser. Walk a home region, fight slimes and wolves, fish the river, mine ore and smith gear while a System window levels you up and unlocks skills based on how you play. Keyboard or touch controls.">
<style>
  html, body { margin: 0; height: 100%; background: #0f1a12; overflow: hidden; }
  #game { width: 100%; height: 100%; }
</style>
</head>
<body>
<div id="game"></div>
<script type="module" src="./src/main.ts"></script>
</body>
</html>
```

- [ ] **Step 6: Create a temporary `game/src/main.ts`**

Task 7 replaces this file.

```ts
import Phaser from 'phaser';

class Hello extends Phaser.Scene {
  create(): void {
    this.add.text(16, 16, 'Ascent', { fontFamily: 'monospace', fontSize: '16px', color: '#e8f5e0' });
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: '#1d2b1f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Hello],
});
```

- [ ] **Step 7: Verify the build**

Run `npm run build`.
Expected: `tsc` prints nothing, and Vite prints `✓ built in …`. `game/dist/index.html` and `game/dist/assets/index-*.js` exist.

Then run `npm test`.
Expected: all existing tests still pass (169).

- [ ] **Step 8: Update the README commands**

In `game/README.md`, under `## Commands (run in this folder)`, add these lines after the `npm ci` line:
```markdown
- `npm run dev` — play in the browser at the address Vite prints (usually http://localhost:5173)
- `npm run build` — type-check and build a static copy into `dist/`
- `npm run preview` — serve the built copy
```
Change the `## Status` paragraph to:
```markdown
Plan 1 (rules core) is done: all game rules live in `src/core` and `src/data`, with tests.
Plan 2A adds the first playable slice in Phaser (`src/scenes`, `src/entities`, `src/game`, `src/world`).
```

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts index.html src/main.ts README.md
git commit -m "build(game): add Vite and Phaser 3.90"
```

---

### Task 2: Home map and map helpers

**Files:**
- Create: `game/src/world/homeMap.ts`, `game/src/world/map.ts`
- Test: `game/tests/world/map.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { HOME_MAP } from '../../src/world/homeMap';
import { isSolid, parseMap, reachable, tileAt, touches } from '../../src/world/map';

describe('parseMap', () => {
  const m = parseMap(HOME_MAP);

  it('reads the home region', () => {
    expect(m.width).toBe(48);
    expect(m.height).toBe(32);
    expect(m.playerSpawn).toEqual({ x: 8, y: 29 });
    expect(m.anvil).toEqual({ x: 6, y: 22 });
    expect(m.oreNodes).toHaveLength(5);
    expect(m.oreNodes[0]).toEqual({ id: 'ore1', x: 37, y: 3 });
    expect(m.gateSpawns.map((g) => g.id)).toEqual(['gate_spawn1', 'gate_spawn2', 'gate_spawn3']);
    expect(m.monsterSpawns).toHaveLength(7);
  });

  it('turns marker characters into walkable ground', () => {
    expect(tileAt(m, 8, 29)).toBe('grass');
    expect(tileAt(m, 6, 4)).toBe('grass');
    expect(tileAt(m, 6, 22)).toBe('anvil');
  });

  it('knows what blocks movement', () => {
    expect(isSolid(m, 30, 5)).toBe(true);   // river
    expect(isSolid(m, 30, 15)).toBe(false); // bridge
    expect(isSolid(m, 37, 3)).toBe(true);   // ore node
    expect(isSolid(m, -1, 0)).toBe(true);   // outside the map
    expect(tileAt(m, 99, 99)).toBeNull();
  });

  it('finds neighbouring tiles of a kind', () => {
    expect(touches(m, 29, 5, 'water')).toBe(true);
    expect(touches(m, 20, 20, 'water')).toBe(false);
  });

  it('can reach every point of interest from the player spawn', () => {
    const r = reachable(m, m.playerSpawn);
    const besideReachable = (x: number, y: number) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => r[y + dy]?.[x + dx]);
    for (const p of [...m.gateSpawns, ...m.monsterSpawns]) expect(r[p.y][p.x]).toBe(true);
    for (const o of m.oreNodes) expect(besideReachable(o.x, o.y)).toBe(true);
    expect(besideReachable(m.anvil.x, m.anvil.y)).toBe(true);
    expect(besideReachable(29, 5)).toBe(true); // a fishing spot by the river
  });

  it('rejects broken maps with a clear message', () => {
    expect(() => parseMap([])).toThrow('Map has no rows');
    expect(() => parseMap(['PA', 'x.'])).toThrow('Unknown map character "x" at 0,1');
    expect(() => parseMap(['PA.', '..'])).toThrow('Map row 1 has 2 columns, expected 3');
    expect(() => parseMap(['A.'])).toThrow('Map needs exactly one P');
    expect(() => parseMap(['P.'])).toThrow('Map needs exactly one A');
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run `npx vitest run tests/world/map.test.ts`.
Expected: FAIL, because the modules `homeMap`/`map` cannot be found.

- [ ] **Step 3: Create `game/src/world/homeMap.ts`**

Each row must be exactly 48 characters.

```ts
/**
 * The home region, one character per 16 px tile.
 * . grass  T tree  ~ river  = bridge  # rock  , cave floor  o ore node
 * H house wall  _ house floor  A anvil  P player start  m monster spawn  G gate spawn
 */
export const HOME_MAP: readonly string[] = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'T.............................~~...############T',
  'T...T....T....T....T..........~~...#,,,,,,,,,,#T',
  'T.....T....T....T....T........~~...#,o,,,,,,,,#T',
  'T..T..m.T....T....T...........~~...#,,,,,,,o,,#T',
  'T....T....T....T....T.........~~...#,,,,,,,,,,#T',
  'T.T....T....T....T..G.........~~...#,,,,,,,,,,#T',
  'T...T....T....T....T..........~~...#,,,o,,,,,,#T',
  'T.....T....T..m.T....T........~~...#,,,,,,,,,,#T',
  'T..T....T....T....T...........~~...#,,,,,,,,o,#T',
  'T....T....T....T....T.........~~...#,o,,,,,,,,#T',
  'T.T....T....T....T.m..........~~...#,,,,,,,,,,#T',
  'T...T....Tm...T....T..........~~...#####,,#####T',
  'T.....T....T....T....T........~~...............T',
  'T.............................~~...............T',
  'T.............................==...............T',
  'T.............................==...............T',
  'T.............................~~...............T',
  'T.............................~~......m........T',
  'T.............................~~...............T',
  'T...HHHHHHHHH...........m.....~~...............T',
  'T...H_______H.................~~...............T',
  'T...H_A_____H.................~~........G......T',
  'T...H_______H.................~~...............T',
  'T...H_______H.................~~...............T',
  'T...H_______H.................~~...............T',
  'T...H_______H...........G.....~~............m..T',
  'T...HHHH_HHHH.................~~...............T',
  'T.............................~~...............T',
  'T.......P.....................~~...............T',
  'T.............................~~...............T',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
];
```

- [ ] **Step 4: Create `game/src/world/map.ts`**

```ts
export type TileKind =
  | 'grass' | 'tree' | 'water' | 'bridge' | 'rock' | 'cave' | 'ore' | 'wall' | 'floor' | 'anvil';

/** Index order of the tileset texture drawn in scenes/textures.ts. */
export const TILE_KINDS: readonly TileKind[] = [
  'grass', 'tree', 'water', 'bridge', 'rock', 'cave', 'ore', 'wall', 'floor', 'anvil',
];

export const SOLID_KINDS: ReadonlySet<TileKind> = new Set<TileKind>(['tree', 'water', 'rock', 'ore', 'wall', 'anvil']);

export interface Point { x: number; y: number }
export interface NamedPoint extends Point { id: string }

export interface WorldMap {
  width: number;
  height: number;
  tiles: TileKind[][];
  playerSpawn: Point;
  anvil: Point;
  gateSpawns: NamedPoint[];
  oreNodes: NamedPoint[];
  monsterSpawns: NamedPoint[];
}

const LEGEND: Record<string, TileKind> = {
  '.': 'grass', T: 'tree', '~': 'water', '=': 'bridge', '#': 'rock', ',': 'cave', o: 'ore',
  H: 'wall', _: 'floor', A: 'anvil', P: 'grass', m: 'grass', G: 'grass',
};

export function parseMap(rows: readonly string[]): WorldMap {
  if (rows.length === 0) throw new Error('Map has no rows');
  const width = rows[0].length;
  const tiles: TileKind[][] = [];
  const players: Point[] = [];
  const anvils: Point[] = [];
  const gateSpawns: NamedPoint[] = [];
  const oreNodes: NamedPoint[] = [];
  const monsterSpawns: NamedPoint[] = [];
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`Map row ${y} has ${row.length} columns, expected ${width}`);
    const line: TileKind[] = [];
    [...row].forEach((ch, x) => {
      const kind = LEGEND[ch];
      if (!kind) throw new Error(`Unknown map character "${ch}" at ${x},${y}`);
      line.push(kind);
      if (ch === 'P') players.push({ x, y });
      if (ch === 'A') anvils.push({ x, y });
      if (ch === 'G') gateSpawns.push({ id: `gate_spawn${gateSpawns.length + 1}`, x, y });
      if (ch === 'o') oreNodes.push({ id: `ore${oreNodes.length + 1}`, x, y });
      if (ch === 'm') monsterSpawns.push({ id: `spawn${monsterSpawns.length + 1}`, x, y });
    });
    tiles.push(line);
  });
  if (players.length !== 1) throw new Error('Map needs exactly one P');
  if (anvils.length !== 1) throw new Error('Map needs exactly one A');
  return {
    width, height: rows.length, tiles,
    playerSpawn: players[0], anvil: anvils[0], gateSpawns, oreNodes, monsterSpawns,
  };
}

export function tileAt(m: WorldMap, x: number, y: number): TileKind | null {
  if (x < 0 || y < 0 || x >= m.width || y >= m.height) return null;
  return m.tiles[y][x];
}

/** Outside the map counts as solid. */
export function isSolid(m: WorldMap, x: number, y: number): boolean {
  const t = tileAt(m, x, y);
  return t === null || SOLID_KINDS.has(t);
}

const STEPS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** True when one of the four neighbouring tiles is of this kind. */
export function touches(m: WorldMap, x: number, y: number, kind: TileKind): boolean {
  return STEPS.some(([dx, dy]) => tileAt(m, x + dx, y + dy) === kind);
}

/** Which tiles can be walked to from `from` (4-way, through non-solid tiles). */
export function reachable(m: WorldMap, from: Point): boolean[][] {
  const seen = m.tiles.map((row) => row.map(() => false));
  const queue: Point[] = [from];
  seen[from.y][from.x] = true;
  while (queue.length > 0) {
    const p = queue.shift()!;
    for (const [dx, dy] of STEPS) {
      const x = p.x + dx;
      const y = p.y + dy;
      if (isSolid(m, x, y) || seen[y][x]) continue;
      seen[y][x] = true;
      queue.push({ x, y });
    }
  }
  return seen;
}
```

- [ ] **Step 5: Run the test and see it pass**

Run `npx vitest run tests/world/map.test.ts`.
Expected: PASS (6 tests).

- [ ] **Step 6: Commit**

```bash
git add src/world tests/world
git commit -m "feat(world): add the home region map and map helpers"
```

---

### Task 3: Tuning, storage and the Session bridge

**Files:**
- Create: `game/src/game/tuning.ts`, `game/src/game/storage.ts`, `game/src/game/session.ts`, `game/src/game/runtime.ts`
- Test: `game/tests/game/storage.test.ts`, `game/tests/game/session.test.ts`

- [ ] **Step 1: Create `game/src/game/tuning.ts`**

This file is constants only, so it has no test of its own.

```ts
/** Game-layer numbers (feel and timing). Rules numbers live in src/data/balance.ts. */
export const TILE = 16;
export const VIEW_W = 480;
export const VIEW_H = 270;

export const PLAYER_SPEED = 90;        // px per second at moveSpeed 1
export const ATTACK_COOLDOWN_MS = 450; // divided by attackSpeed
export const ATTACK_REACH = 14;        // px from the player's centre to the swing's centre
export const ATTACK_RADIUS = 14;       // px radius of the swing
export const DODGE_MS = 240;
export const DODGE_SPEED = 240;
export const PERFECT_DODGE_MS = 160;   // a strike this soon after the roll starts is a perfect dodge
export const HIT_INVULN_MS = 600;
export const LOW_HP = 0.3;             // fraction of max HP that counts as "low HP"
export const CRIT_MULT = 1.5;

export const MONSTER_AGGRO = 90;       // px
export const MONSTER_REACH = 20;       // px
export const MONSTER_SPEED = 45;       // px per second
export const TELEGRAPH_MS = 450;
export const STRIKE_MS = 120;
export const RECOVER_MS = 700;
export const MONSTER_RESPAWN_MS = 30_000;

export const BITE_MIN_MS = 1500;
export const BITE_MAX_MS = 5000;
export const BITE_WINDOW_MS = 700;
export const MINE_HOLD_MS = 1200;
export const ORE_RESPAWN_MS = 45_000;

export const AUTOSAVE_MS = 60_000;
```

- [ ] **Step 2: Write the failing tests**

`game/tests/game/storage.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { safeStore } from '../../src/game/storage';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => { m.delete(k); },
    setItem: (k: string, v: string) => { m.set(k, v); },
  };
}

describe('safeStore', () => {
  it('uses localStorage when it works', () => {
    const ls = fakeStorage();
    const { store, persistent } = safeStore(() => ls);
    expect(persistent).toBe(true);
    store.setItem('k', 'v');
    expect(ls.getItem('k')).toBe('v');
    expect(ls.getItem('__ascent_probe__')).toBeNull();
  });

  it('falls back to memory when localStorage is missing or throws', () => {
    expect(safeStore(() => undefined).persistent).toBe(false);
    const throwing = () => { throw new Error('SecurityError'); };
    const broken = { ...fakeStorage(), setItem: throwing } as unknown as Storage;
    const { store, persistent } = safeStore(() => broken);
    expect(persistent).toBe(false);
    store.setItem('k', 'v');
    expect(store.getItem('k')).toBe('v');
    expect(safeStore(throwing).persistent).toBe(false);
  });
});
```

`game/tests/game/session.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { SAVE_KEYS, memoryStore, writeSave } from '../../src/core/save';
import { GameCore } from '../../src/core/GameCore';
import { Session } from '../../src/game/session';
import { AUTOSAVE_MS } from '../../src/game/tuning';

describe('Session.boot', () => {
  it('starts and saves a new game when there is no save', () => {
    const store = memoryStore();
    const boot = Session.boot(store, 42);
    expect(boot.kind).toBe('ready');
    expect(store.getItem(SAVE_KEYS.latest)).not.toBeNull();
  });

  it('loads the existing save', () => {
    const store = memoryStore();
    const core = GameCore.newGame(7);
    const state = core.snapshot();
    state.player.level = 4;
    writeSave(store, state);
    const boot = Session.boot(store, 1);
    if (boot.kind !== 'ready') throw new Error('expected ready');
    expect(boot.session.core.state.player.level).toBe(4);
  });

  it('asks the player when only an unreadable or newer save exists', () => {
    const store = memoryStore();
    const state = GameCore.newGame(3).snapshot();
    store.setItem(SAVE_KEYS.a, JSON.stringify({ ...state, version: 999 }));
    store.setItem(SAVE_KEYS.latest, 'a');
    const boot = Session.boot(store, 1);
    expect(boot.kind).toBe('choice');
    if (boot.kind === 'choice') expect(boot.notices.some((n) => n.type === 'warning')).toBe(true);
  });
});

describe('Session', () => {
  const make = () => new Session(GameCore.newGame(11), memoryStore());

  it('sends the time since the last kill, infinite for the first one', () => {
    const s = make();
    const spy = vi.spyOn(s.core, 'handle');
    s.kill('slime', false, false);
    s.update(1500);
    s.kill('slime', false, false);
    expect(spy.mock.calls[0][0]).toMatchObject({ type: 'Kill', sinceLastKillMs: Number.POSITIVE_INFINITY });
    expect(spy.mock.calls[1][0]).toMatchObject({ type: 'Kill', sinceLastKillMs: 1500 });
  });

  it('queues notices from events and commands until drained', () => {
    const s = make();
    s.kill('slime', true, false);
    const failed = s.run(s.core.allocateStat('str'));
    expect(failed.ok).toBe(false);
    const drained = s.drain();
    expect(drained.some((n) => n.type === 'xp')).toBe(true);
    expect(drained.some((n) => n.type === 'warning')).toBe(true);
    expect(s.drain()).toEqual([]);
  });

  it('autosaves once the autosave interval has passed', () => {
    const store = memoryStore();
    const setItem = vi.spyOn(store, 'setItem');
    const s = new Session(GameCore.newGame(5), store);
    s.update(AUTOSAVE_MS - 1);
    expect(setItem).not.toHaveBeenCalled();
    s.update(1);
    expect(setItem).toHaveBeenCalled();
  });

  it('ignores bad frame times', () => {
    const s = make();
    s.update(Number.NaN);
    s.update(-5);
    expect(s.time).toBe(0);
  });

  it('reports a save that fails instead of throwing', () => {
    const store = memoryStore();
    store.setItem = () => { throw new Error('QuotaExceededError'); };
    const s = new Session(GameCore.newGame(5), store);
    expect(s.save()).toBe(false);
    expect(s.drain()).toEqual([{ type: 'warning', message: 'Could not save the game. Storage may be full.' }]);
  });

  it('adds plain warnings with note()', () => {
    const s = make();
    s.note('Hello');
    expect(s.drain()).toEqual([{ type: 'warning', message: 'Hello' }]);
  });
});
```

- [ ] **Step 3: Run them and see them fail**

Run `npx vitest run tests/game`.
Expected: FAIL, because the modules `storage`/`session` cannot be found.

- [ ] **Step 4: Create `game/src/game/storage.ts`**

```ts
import { memoryStore, type SaveStore } from '../core/save';

/**
 * localStorage when the browser allows it, otherwise an in-memory store.
 * `persistent` is false when saves will not survive closing the page.
 */
export function safeStore(
  get: () => Storage | undefined = () => globalThis.localStorage,
): { store: SaveStore; persistent: boolean } {
  try {
    const ls = get();
    if (!ls) return { store: memoryStore(), persistent: false };
    const probe = '__ascent_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return {
      store: { getItem: (k) => ls.getItem(k), setItem: (k, v) => ls.setItem(k, v) },
      persistent: true,
    };
  } catch {
    return { store: memoryStore(), persistent: false };
  }
}
```

- [ ] **Step 5: Create `game/src/game/session.ts`**

```ts
import type { ActionEvent } from '../core/events';
import { GameCore } from '../core/GameCore';
import type { Notice, Result } from '../core/notices';
import { loadSave, writeSave, type SaveStore } from '../core/save';
import { AUTOSAVE_MS } from './tuning';

export type BootResult =
  | { kind: 'ready'; session: Session }
  | { kind: 'choice'; notices: Notice[] };

/**
 * The game layer's single link to GameCore. It keeps game time (unpaused ms),
 * times kills, autosaves, and queues notices for the UI.
 */
export class Session {
  private elapsed = 0;
  private lastKillAt: number | null = null;
  private sinceSave = 0;
  private queue: Notice[] = [];

  constructor(readonly core: GameCore, private readonly store: SaveStore, notices: Notice[] = []) {
    this.queue.push(...notices);
  }

  /**
   * Load the save. Returns 'choice' when saves exist but none could be loaded:
   * the player must choose before anything is written.
   */
  static boot(store: SaveStore, seed: number): BootResult {
    const { state, notices } = loadSave(store);
    if (state) return { kind: 'ready', session: new Session(new GameCore(state), store, notices) };
    if (notices.length > 0) return { kind: 'choice', notices };
    return { kind: 'ready', session: Session.fresh(store, seed) };
  }

  /** Start a new game and save it at once. */
  static fresh(store: SaveStore, seed: number): Session {
    const s = new Session(GameCore.newGame(seed), store);
    s.save();
    return s;
  }

  /** Game time in ms since this session started (frames only, so pauses don't count). */
  get time(): number {
    return this.elapsed;
  }

  send(e: ActionEvent): Notice[] {
    const notices = this.core.handle(e);
    this.queue.push(...notices);
    return notices;
  }

  kill(monsterId: string, firstStrike: boolean, lowHp: boolean): Notice[] {
    const since = this.lastKillAt === null ? Number.POSITIVE_INFINITY : this.elapsed - this.lastKillAt;
    this.lastKillAt = this.elapsed;
    return this.send({ type: 'Kill', monsterId, firstStrike, lowHp, sinceLastKillMs: since });
  }

  /** Queue a command's notices, or its refusal reason as a warning. Returns the result unchanged. */
  run<T>(r: Result<T>): Result<T> {
    if (r.ok) this.queue.push(...r.notices);
    else this.queue.push({ type: 'warning', message: r.reason });
    return r;
  }

  note(message: string): void {
    this.queue.push({ type: 'warning', message });
  }

  /** Call once per frame with the frame time. */
  update(dtMs: number): void {
    if (!(dtMs > 0)) return;
    this.elapsed += dtMs;
    this.sinceSave += dtMs;
    if (this.sinceSave >= AUTOSAVE_MS) this.save();
  }

  save(): boolean {
    this.sinceSave = 0;
    try {
      writeSave(this.store, this.core.snapshot());
      return true;
    } catch {
      this.note('Could not save the game. Storage may be full.');
      return false;
    }
  }

  drain(): Notice[] {
    const out = this.queue;
    this.queue = [];
    return out;
  }
}
```

- [ ] **Step 6: Create `game/src/game/runtime.ts`**

This is glue code, so it has no test.

```ts
import type { Session } from './session';

let current: Session | null = null;

export function setSession(s: Session): void {
  current = s;
}

/** The running session. Scenes call this after BootScene has set it. */
export function session(): Session {
  if (!current) throw new Error('The game session has not started yet.');
  return current;
}
```

- [ ] **Step 7: Run the tests and see them pass**

Run `npx vitest run tests/game`.
Expected: PASS (2 + 9 = 11 tests). If the "loads the existing save" test fails, read `src/core/save.ts` `loadSave` and report it. Do not change the core.

- [ ] **Step 8: Commit**

```bash
git add src/game tests/game
git commit -m "feat(game): add tuning, safe storage and the Session bridge"
```

---

### Task 4: Fishing and mining state

**Files:**
- Create: `game/src/game/fishing.ts`, `game/src/game/mining.ts`
- Test: `game/tests/game/fishing.test.ts`, `game/tests/game/mining.test.ts`

- [ ] **Step 1: Write the failing tests**

`game/tests/game/fishing.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { Fishing } from '../../src/game/fishing';
import { BITE_MAX_MS, BITE_MIN_MS, BITE_WINDOW_MS } from '../../src/game/tuning';

describe('Fishing', () => {
  it('bites after the rolled delay and is caught by reeling in time', () => {
    const f = new Fishing(() => 0); // shortest delay
    f.cast(1000);
    expect(f.update(1000 + BITE_MIN_MS - 1)).toEqual({ kind: 'none' });
    expect(f.update(1000 + BITE_MIN_MS)).toEqual({ kind: 'bite' });
    expect(f.reel(1000 + BITE_MIN_MS + 100)).toEqual({ kind: 'caught', waitMs: BITE_MIN_MS });
    expect(f.phase).toBe('idle');
  });

  it('rolls the delay between the min and max', () => {
    const f = new Fishing(() => 0.999);
    f.cast(0);
    expect(f.update(BITE_MAX_MS - 10)).toEqual({ kind: 'bite' });
  });

  it('misses when reeling too early or too late', () => {
    const early = new Fishing(() => 0);
    early.cast(0);
    expect(early.reel(100)).toEqual({ kind: 'missed' });

    const late = new Fishing(() => 0);
    late.cast(0);
    late.update(BITE_MIN_MS);
    expect(late.update(BITE_MIN_MS + BITE_WINDOW_MS + 1)).toEqual({ kind: 'missed' });
    expect(late.phase).toBe('idle');
  });

  it('does nothing when idle or after cancelling', () => {
    const f = new Fishing(() => 0);
    expect(f.reel(0)).toEqual({ kind: 'none' });
    f.cast(0);
    f.cancel();
    expect(f.update(BITE_MAX_MS)).toEqual({ kind: 'none' });
  });
});
```

`game/tests/game/mining.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { Mining, OreField } from '../../src/game/mining';
import { MINE_HOLD_MS, ORE_RESPAWN_MS } from '../../src/game/tuning';

describe('Mining', () => {
  it('mines after holding long enough on one node', () => {
    const m = new Mining();
    expect(m.hold('ore1', MINE_HOLD_MS / 2)).toBe(false);
    expect(m.progress).toBeCloseTo(0.5);
    expect(m.hold('ore1', MINE_HOLD_MS / 2)).toBe(true);
    expect(m.progress).toBe(0);
  });

  it('starts over when the node changes or the key is released', () => {
    const m = new Mining();
    m.hold('ore1', MINE_HOLD_MS - 10);
    expect(m.hold('ore2', 20)).toBe(false);
    m.release();
    expect(m.progress).toBe(0);
  });
});

describe('OreField', () => {
  it('makes a mined node unavailable until it respawns', () => {
    const f = new OreField();
    expect(f.available('ore1', 0)).toBe(true);
    f.deplete('ore1', 1000);
    expect(f.available('ore1', 1000 + ORE_RESPAWN_MS - 1)).toBe(false);
    expect(f.available('ore1', 1000 + ORE_RESPAWN_MS)).toBe(true);
    expect(f.available('ore2', 1000)).toBe(true);
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run `npx vitest run tests/game/fishing.test.ts tests/game/mining.test.ts`.
Expected: FAIL, because the modules cannot be found.

- [ ] **Step 3: Create `game/src/game/fishing.ts`**

```ts
import { BITE_MAX_MS, BITE_MIN_MS, BITE_WINDOW_MS } from './tuning';

export type FishingPhase = 'idle' | 'waiting' | 'bite';
export type FishingOutcome =
  | { kind: 'none' }
  | { kind: 'bite' }
  | { kind: 'caught'; waitMs: number }
  | { kind: 'missed' };

/**
 * Cast, wait for a bite, reel inside the bite window.
 * The bite delay is presentation timing, so it may use Math.random; tests pass a fixed roll.
 */
export class Fishing {
  phase: FishingPhase = 'idle';
  private castAt = 0;
  private biteAt = 0;

  constructor(private readonly roll: () => number = Math.random) {}

  cast(now: number): void {
    this.phase = 'waiting';
    this.castAt = now;
    this.biteAt = now + BITE_MIN_MS + Math.floor(this.roll() * (BITE_MAX_MS - BITE_MIN_MS));
  }

  /** Call every frame while fishing. */
  update(now: number): FishingOutcome {
    if (this.phase === 'waiting' && now >= this.biteAt) {
      this.phase = 'bite';
      return { kind: 'bite' };
    }
    if (this.phase === 'bite' && now > this.biteAt + BITE_WINDOW_MS) {
      this.phase = 'idle';
      return { kind: 'missed' };
    }
    return { kind: 'none' };
  }

  /** The player pressed reel. */
  reel(now: number): FishingOutcome {
    if (this.phase === 'bite') {
      this.phase = 'idle';
      return { kind: 'caught', waitMs: this.biteAt - this.castAt };
    }
    if (this.phase === 'waiting') {
      this.phase = 'idle';
      return { kind: 'missed' };
    }
    void now;
    return { kind: 'none' };
  }

  /** Walked away: no catch, no miss. */
  cancel(): void {
    this.phase = 'idle';
  }
}
```

- [ ] **Step 4: Create `game/src/game/mining.ts`**

```ts
import { MINE_HOLD_MS, ORE_RESPAWN_MS } from './tuning';

/** Hold the mine key on one ore node for MINE_HOLD_MS. */
export class Mining {
  private heldMs = 0;
  private target: string | null = null;

  /** Returns true once, on the frame the ore is mined. */
  hold(nodeId: string, dtMs: number): boolean {
    if (this.target !== nodeId) {
      this.target = nodeId;
      this.heldMs = 0;
    }
    this.heldMs += dtMs;
    if (this.heldMs >= MINE_HOLD_MS) {
      this.release();
      return true;
    }
    return false;
  }

  release(): void {
    this.target = null;
    this.heldMs = 0;
  }

  get progress(): number {
    return this.target ? Math.min(1, this.heldMs / MINE_HOLD_MS) : 0;
  }
}

/** Mined nodes come back after ORE_RESPAWN_MS of game time. */
export class OreField {
  private depletedUntil = new Map<string, number>();

  available(id: string, now: number): boolean {
    return (this.depletedUntil.get(id) ?? 0) <= now;
  }

  deplete(id: string, now: number): void {
    this.depletedUntil.set(id, now + ORE_RESPAWN_MS);
  }
}
```

- [ ] **Step 5: Run the tests and see them pass**

Run `npx vitest run tests/game/fishing.test.ts tests/game/mining.test.ts`.
Expected: PASS (4 + 3 = 7 tests).

- [ ] **Step 6: Commit**

```bash
git add src/game/fishing.ts src/game/mining.ts tests/game/fishing.test.ts tests/game/mining.test.ts
git commit -m "feat(game): add fishing and mining state"
```

---

### Task 5: Combat maths and the monster brain

**Files:**
- Create: `game/src/game/combat.ts`
- Test: `game/tests/game/combat.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { alert, damage, newBrain, stepBrain } from '../../src/game/combat';
import { MONSTER_AGGRO, MONSTER_REACH, RECOVER_MS, STRIKE_MS, TELEGRAPH_MS } from '../../src/game/tuning';

describe('damage', () => {
  it('subtracts half the defense, multiplies crits and never goes below 1', () => {
    expect(damage(20, 10, false)).toBe(15);
    expect(damage(20, 10, true)).toBe(25);
    expect(damage(5, 100, false)).toBe(1);
  });
});

describe('stepBrain', () => {
  it('notices the player inside aggro range and chases', () => {
    const b = newBrain();
    stepBrain(b, MONSTER_AGGRO + 1, 16);
    expect(b.state).toBe('idle');
    stepBrain(b, MONSTER_AGGRO, 16);
    expect(b).toMatchObject({ state: 'chase', noticed: true });
  });

  it('telegraphs, strikes once, then recovers and chases again', () => {
    const b = newBrain();
    stepBrain(b, MONSTER_REACH, 16); // idle -> chase
    stepBrain(b, MONSTER_REACH, 16); // chase -> telegraph
    expect(b.state).toBe('telegraph');
    expect(stepBrain(b, MONSTER_REACH, TELEGRAPH_MS - 1).strikes).toBe(false);
    expect(stepBrain(b, MONSTER_REACH, 1).strikes).toBe(true);
    expect(b.state).toBe('strike');
    expect(stepBrain(b, MONSTER_REACH, STRIKE_MS).strikes).toBe(false);
    expect(b.state).toBe('recover');
    stepBrain(b, MONSTER_REACH, RECOVER_MS);
    expect(b.state).toBe('chase');
  });

  it('gives up the chase when the player gets far away', () => {
    const b = newBrain();
    stepBrain(b, 10, 16);
    stepBrain(b, MONSTER_AGGRO * 2, 16);
    expect(b.state).toBe('idle');
    expect(b.noticed).toBe(true);
  });
});

describe('alert', () => {
  it('reports whether the monster was unaware, and makes it chase', () => {
    const b = newBrain();
    expect(alert(b)).toBe(true);
    expect(b).toMatchObject({ state: 'chase', noticed: true });
    expect(alert(b)).toBe(false);
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run `npx vitest run tests/game/combat.test.ts`.
Expected: FAIL, because the module cannot be found.

- [ ] **Step 3: Create `game/src/game/combat.ts`**

```ts
import { CRIT_MULT, MONSTER_AGGRO, MONSTER_REACH, RECOVER_MS, STRIKE_MS, TELEGRAPH_MS } from './tuning';

export function damage(attack: number, defense: number, crit: boolean): number {
  return Math.max(1, Math.round(attack * (crit ? CRIT_MULT : 1) - defense * 0.5));
}

export type BrainState = 'idle' | 'chase' | 'telegraph' | 'strike' | 'recover';

export interface Brain {
  state: BrainState;
  timer: number;
  /** Has this monster ever noticed the player? Kills of unaware monsters are first strikes. */
  noticed: boolean;
}

export const newBrain = (): Brain => ({ state: 'idle', timer: 0, noticed: false });

/** Advance a monster's state machine. `strikes` is true on the frame its attack lands. */
export function stepBrain(b: Brain, distToPlayer: number, dtMs: number): { strikes: boolean } {
  b.timer -= dtMs;
  switch (b.state) {
    case 'idle':
      if (distToPlayer <= MONSTER_AGGRO) {
        b.state = 'chase';
        b.noticed = true;
      }
      return { strikes: false };
    case 'chase':
      if (distToPlayer > MONSTER_AGGRO * 1.5) b.state = 'idle';
      else if (distToPlayer <= MONSTER_REACH) {
        b.state = 'telegraph';
        b.timer = TELEGRAPH_MS;
      }
      return { strikes: false };
    case 'telegraph':
      if (b.timer <= 0) {
        b.state = 'strike';
        b.timer = STRIKE_MS;
        return { strikes: true };
      }
      return { strikes: false };
    case 'strike':
      if (b.timer <= 0) {
        b.state = 'recover';
        b.timer = RECOVER_MS;
      }
      return { strikes: false };
    case 'recover':
      if (b.timer <= 0) b.state = 'chase';
      return { strikes: false };
  }
}

/** The monster was hit. Returns true if it had not noticed the player yet. */
export function alert(b: Brain): boolean {
  const unaware = !b.noticed;
  b.noticed = true;
  if (b.state === 'idle') b.state = 'chase';
  return unaware;
}
```

- [ ] **Step 4: Run the test and see it pass**

Run `npx vitest run tests/game/combat.test.ts`.
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/game/combat.ts tests/game/combat.test.ts
git commit -m "feat(game): add combat maths and the monster brain"
```

---

### Task 6: Notice text for the System log

**Files:**
- Create: `game/src/game/noticeText.ts`
- Test: `game/tests/game/noticeText.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import type { Gear, Skill } from '../../src/core/types';
import { noticeText } from '../../src/game/noticeText';

const skill: Skill = {
  id: 's1', name: 'Quick Shadow Dash', source: 'generated', action: 'Dash',
  element: 'Shadow', modifier: 'Quick', uses: 0, level: 1,
};
const gear: Gear = { id: 'g1', baseId: 'copper_sword', name: 'Copper Sword', slot: 'weapon', rarity: 'rare', affixes: [] };

describe('noticeText', () => {
  it('writes System lines for the notices players care about', () => {
    expect(noticeText({ type: 'levelUp', level: 3 })).toBe('Level up! You are level 3. +3 stat points.');
    expect(noticeText({ type: 'masteryUp', activity: 'fishing', level: 2 })).toBe('Fishing mastery 2.');
    expect(noticeText({ type: 'trialAvailable', rank: 'D' })).toBe('A rank D trial gate is waiting for you.');
    expect(noticeText({ type: 'rankUp', rank: 'D' })).toBe('Rank up! You are now rank D.');
    expect(noticeText({ type: 'skillUnlocked', skill })).toBe('New skill: Quick Shadow Dash.');
    expect(noticeText({ type: 'skillEmpowered', skill })).toBe('Quick Shadow Dash grew stronger.');
    expect(noticeText({ type: 'skillLevelUp', skill })).toBe('Quick Shadow Dash reached level 1.');
    expect(noticeText({ type: 'hint', uniqueId: 'x', text: 'Something stirs.' })).toBe('Something stirs.');
    expect(noticeText({ type: 'gearGained', gear, pending: false })).toBe('Got Copper Sword (rare).');
    expect(noticeText({ type: 'gearGained', gear, pending: true })).toBe('Got Copper Sword (rare). Leave the gate safely to keep it.');
    expect(noticeText({ type: 'tomeGained', tome: { id: 't1', affixId: 'keen', tier: 2 }, pending: false })).toBe('Got a tome: Keen II.');
    expect(noticeText({ type: 'materialGained', materialId: 'copper', qty: 1, pending: false })).toBe('+1 Copper Ore');
    expect(noticeText({ type: 'gateLootLost' })).toBe("You fell. The gate's loot is lost.");
    expect(noticeText({ type: 'warning', message: 'Not enough Essence.' })).toBe('Not enough Essence.');
  });

  it('stays quiet for XP ticks', () => {
    expect(noticeText({ type: 'xp', activity: 'combat', amount: 10 })).toBeNull();
  });

  it('falls back to the raw id for unknown materials and affixes', () => {
    expect(noticeText({ type: 'materialGained', materialId: 'mystery', qty: 2, pending: false })).toBe('+2 mystery');
    expect(noticeText({ type: 'tomeGained', tome: { id: 't2', affixId: 'gone', tier: 1 }, pending: false })).toBe('Got a tome: gone I.');
  });
});
```

Before you run it, check the tome line. Open `src/data/affixes.ts` and confirm an affix with id `keen` exists, and note its display `name`. If the id or name differs, use a real affix id and its real name in the test.

- [ ] **Step 2: Run it and see it fail**

Run `npx vitest run tests/game/noticeText.test.ts`.
Expected: FAIL, because the module cannot be found.

- [ ] **Step 3: Create `game/src/game/noticeText.ts`**

```ts
import type { Notice } from '../core/notices';
import { BALANCE } from '../data/balance';
import { DATA } from '../data';

const ROMAN = ['', 'I', 'II', 'III'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function materialName(id: string): string {
  return [...DATA.fish, ...DATA.ores].find((c) => c.id === id)?.name ?? id;
}

function affixName(id: string): string {
  return DATA.affixes.find((a) => a.id === id)?.name ?? id;
}

/** One System log line for a notice, or null for notices the log skips. */
export function noticeText(n: Notice): string | null {
  switch (n.type) {
    case 'xp': return null;
    case 'levelUp': return `Level up! You are level ${n.level}. +${BALANCE.statPointsPerLevel} stat points.`;
    case 'masteryUp': return `${cap(n.activity)} mastery ${n.level}.`;
    case 'trialAvailable': return `A rank ${n.rank} trial gate is waiting for you.`;
    case 'rankUp': return `Rank up! You are now rank ${n.rank}.`;
    case 'skillUnlocked': return `New skill: ${n.skill.name}.`;
    case 'skillEmpowered': return `${n.skill.name} grew stronger.`;
    case 'skillLevelUp': return `${n.skill.name} reached level ${n.skill.level}.`;
    case 'hint': return n.text;
    case 'gearGained':
      return `Got ${n.gear.name} (${n.gear.rarity}).${n.pending ? ' Leave the gate safely to keep it.' : ''}`;
    case 'tomeGained': return `Got a tome: ${affixName(n.tome.affixId)} ${ROMAN[n.tome.tier]}.`;
    case 'materialGained': return `+${n.qty} ${materialName(n.materialId)}`;
    case 'gateOpened': return `A rank ${n.gate.rank} ${n.gate.trial ? 'trial ' : ''}gate opened.`;
    case 'gateLootLost': return "You fell. The gate's loot is lost.";
    case 'warning': return n.message;
  }
}
```

If `src/data/index.ts` does not export `DATA` from `'../data'` (check the path), import it from `'../data/index'`.

- [ ] **Step 4: Run the test and see it pass**

Run `npx vitest run tests/game/noticeText.test.ts`.
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/game/noticeText.ts tests/game/noticeText.test.ts
git commit -m "feat(game): write System log lines for notices"
```

---

### Task 7: Textures, controls, boot flow and the game shell

Phaser code is checked by `npm run build` (which type-checks) and by playing. It has no unit tests.

**Files:**
- Create: `game/src/scenes/textures.ts`, `game/src/game/touch.ts`, `game/src/scenes/controls.ts`, `game/src/scenes/BootScene.ts`
- Create (stubs, completed in Tasks 8 and 11): `game/src/scenes/WorldScene.ts`, `game/src/scenes/UIScene.ts`
- Replace: `game/src/main.ts`

- [ ] **Step 1: Create `game/src/scenes/textures.ts`**

```ts
import Phaser from 'phaser';
import { TILE_KINDS, type TileKind } from '../world/map';

type G = Phaser.GameObjects.Graphics;

function speckle(g: G, ox: number, color: number, seed: number): void {
  g.fillStyle(color);
  for (let i = 0; i < 6; i++) {
    const x = (seed * 7 + i * 5) % 15;
    const y = (seed * 3 + i * 11) % 15;
    g.fillRect(ox + x, y, 1, 1);
  }
}

const DRAW: Record<TileKind, (g: G, ox: number) => void> = {
  grass: (g, ox) => { g.fillStyle(0x4c8a3c).fillRect(ox, 0, 16, 16); speckle(g, ox, 0x63a34f, 1); },
  tree: (g, ox) => {
    g.fillStyle(0x4c8a3c).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x6b4a2b).fillRect(ox + 7, 10, 2, 5);
    g.fillStyle(0x24502a).fillCircle(ox + 8, 7, 7);
    g.fillStyle(0x3a7a3a).fillCircle(ox + 6, 5, 3);
  },
  water: (g, ox) => {
    g.fillStyle(0x2f6fa8).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x5a9ad0).fillRect(ox + 2, 4, 5, 1).fillRect(ox + 9, 11, 5, 1);
  },
  bridge: (g, ox) => {
    g.fillStyle(0x8a6a3e).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x6b4f2b);
    for (let y = 3; y < 16; y += 4) g.fillRect(ox, y, 16, 1);
  },
  rock: (g, ox) => { g.fillStyle(0x4a4a52).fillRect(ox, 0, 16, 16); speckle(g, ox, 0x60606a, 2); },
  cave: (g, ox) => { g.fillStyle(0x3a3530).fillRect(ox, 0, 16, 16); speckle(g, ox, 0x4a443d, 3); },
  ore: (g, ox) => {
    g.fillStyle(0x3a3530).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x6c6c74).fillCircle(ox + 8, 9, 6);
    g.fillStyle(0xd08a3c).fillRect(ox + 5, 7, 2, 2).fillRect(ox + 9, 10, 2, 2).fillRect(ox + 8, 5, 1, 1);
  },
  wall: (g, ox) => {
    g.fillStyle(0x7a5a3a).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x5e4329).fillRect(ox, 7, 16, 1).fillRect(ox + 7, 0, 1, 7).fillRect(ox + 3, 8, 1, 8);
  },
  floor: (g, ox) => { g.fillStyle(0xb08a5a).fillRect(ox, 0, 16, 16); g.fillStyle(0x9c784b).fillRect(ox, 15, 16, 1); },
  anvil: (g, ox) => {
    g.fillStyle(0xb08a5a).fillRect(ox, 0, 16, 16);
    g.fillStyle(0x30323a).fillRect(ox + 2, 5, 12, 4).fillRect(ox + 6, 9, 4, 4).fillRect(ox + 4, 13, 8, 2);
  },
};

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** Draw every placeholder texture once. Tile order matches TILE_KINDS. */
export function makeTextures(scene: Phaser.Scene): void {
  bake(scene, 'tiles', 16 * TILE_KINDS.length, 16, (g) => TILE_KINDS.forEach((k, i) => DRAW[k](g, i * 16)));
  bake(scene, 'player', 12, 14, (g) => {
    g.fillStyle(0x2b3a67).fillRect(2, 6, 8, 7);
    g.fillStyle(0xf1c27d).fillRect(3, 1, 6, 5);
    g.fillStyle(0x1b1b1b).fillRect(4, 3, 1, 1).fillRect(7, 3, 1, 1);
    g.fillStyle(0x9ad0ff).fillRect(2, 6, 8, 1);
  });
  bake(scene, 'slime', 14, 10, (g) => {
    g.fillStyle(0x58c05a).fillEllipse(7, 6, 14, 9);
    g.fillStyle(0xa8f0a0).fillRect(4, 3, 2, 1);
    g.fillStyle(0x10301a).fillRect(4, 5, 1, 2).fillRect(9, 5, 1, 2);
  });
  bake(scene, 'wolf', 16, 11, (g) => {
    g.fillStyle(0x8a8f98).fillRect(2, 3, 11, 6).fillRect(11, 1, 5, 5);
    g.fillStyle(0x6a6f78).fillRect(2, 9, 2, 2).fillRect(10, 9, 2, 2).fillRect(0, 3, 3, 2);
    g.fillStyle(0xffe066).fillRect(14, 2, 1, 1);
  });
  bake(scene, 'swing', 20, 20, (g) => {
    g.lineStyle(2, 0xffffff, 0.9).beginPath().arc(10, 10, 8, -1.2, 1.2).strokePath();
  });
  bake(scene, 'bobber', 4, 4, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 4, 2);
    g.fillStyle(0xe04040).fillRect(0, 2, 4, 2);
  });
  bake(scene, 'depleted', 16, 16, (g) => {
    g.fillStyle(0x3a3530).fillRect(0, 0, 16, 16);
    g.fillStyle(0x55555c).fillCircle(8, 10, 4);
  });
}
```

- [ ] **Step 2: Create `game/src/game/touch.ts`**

```ts
/** Touch-control state, written by UIScene's on-screen controls and read by Controls. */
export const touch = {
  active: false,
  moveX: 0,
  moveY: 0,
  interactHeld: false,
  attackPressed: false,
  dodgePressed: false,
  interactPressed: false,
  systemPressed: false,
};
```

- [ ] **Step 3: Create `game/src/scenes/controls.ts`**

```ts
import Phaser from 'phaser';
import { touch } from '../game/touch';

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  attack: boolean;
  dodge: boolean;
  interact: boolean;
  interactHeld: boolean;
}

type KeyName = 'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SPACE' | 'J' | 'SHIFT' | 'K' | 'E';

/** Keyboard plus touch, read once per frame. Pressed flags are true on one frame only. */
export class Controls {
  private keys: Record<KeyName, Phaser.Input.Keyboard.Key>;

  constructor(scene: Phaser.Scene) {
    this.keys = scene.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,J,SHIFT,K,E') as Record<KeyName, Phaser.Input.Keyboard.Key>;
  }

  read(): InputSnapshot {
    const k = this.keys;
    let moveX = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let moveY = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (moveX === 0 && moveY === 0) {
      moveX = touch.moveX;
      moveY = touch.moveY;
    }
    const just = Phaser.Input.Keyboard.JustDown;
    const snap: InputSnapshot = {
      moveX,
      moveY,
      attack: just(k.SPACE) || just(k.J) || touch.attackPressed,
      dodge: just(k.SHIFT) || just(k.K) || touch.dodgePressed,
      interact: just(k.E) || touch.interactPressed,
      interactHeld: k.E.isDown || touch.interactHeld,
    };
    touch.attackPressed = false;
    touch.dodgePressed = false;
    touch.interactPressed = false;
    return snap;
  }
}
```

- [ ] **Step 4: Create stub scenes so the game builds**

`game/src/scenes/WorldScene.ts` (Task 8 replaces this):
```ts
import Phaser from 'phaser';

export class WorldScene extends Phaser.Scene {
  constructor() {
    super('world');
  }
}
```

`game/src/scenes/UIScene.ts` (Task 11 replaces this):
```ts
import Phaser from 'phaser';

export class UIScene extends Phaser.Scene {
  constructor() {
    super('ui');
  }
}
```

- [ ] **Step 5: Create `game/src/scenes/BootScene.ts`**

```ts
import Phaser from 'phaser';
import { noticeText } from '../game/noticeText';
import { setSession } from '../game/runtime';
import { Session } from '../game/session';
import { safeStore } from '../game/storage';
import { VIEW_W } from '../game/tuning';
import { makeTextures } from './textures';

const TEXT = { fontFamily: 'monospace', fontSize: '10px', color: '#e8f5e0', resolution: 2 };

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    makeTextures(this);
    const { store, persistent } = safeStore();
    const seed = Math.floor(Math.random() * 2_000_000_000) + 1;
    const boot = Session.boot(store, seed);
    if (boot.kind === 'ready') {
      this.begin(boot.session, persistent);
      return;
    }
    // Saves exist but none could be loaded. Show why, and write nothing until the player chooses.
    const lines = boot.notices.map(noticeText).filter((t): t is string => t !== null);
    this.add.text(16, 16, ['[SYSTEM]', ...lines].join('\n'), { ...TEXT, wordWrap: { width: VIEW_W - 32 } });
    const button = this.add
      .text(16, 200, '[ Start a new game ]', { ...TEXT, fontSize: '12px', color: '#ffe08a' })
      .setInteractive({ useHandCursor: true });
    button.on('pointerdown', () => this.begin(Session.fresh(store, seed), persistent));
  }

  private begin(s: Session, persistent: boolean): void {
    if (!persistent) s.note('This browser is not keeping saves. Progress lasts until the page closes.');
    setSession(s);
    const saveNow = () => s.save();
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveNow();
    });
    this.scene.start('world');
    this.scene.launch('ui');
  }
}
```

- [ ] **Step 6: Replace `game/src/main.ts`**

```ts
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './game/tuning';
import { BootScene } from './scenes/BootScene';
import { UIScene } from './scenes/UIScene';
import { WorldScene } from './scenes/WorldScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  pixelArt: true,
  backgroundColor: '#1d2b1f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { activePointers: 3 },
  scene: [BootScene, WorldScene, UIScene],
});
```

- [ ] **Step 7: Verify**

Run `npm run build` and `npm test`.
Expected: the build passes and all tests pass.

- [ ] **Step 8: Commit**

```bash
git add src/main.ts src/scenes src/game/touch.ts
git commit -m "feat(game): add textures, controls and the boot flow"
```

---

### Task 8: The home region and the player

**Files:**
- Create: `game/src/entities/Player.ts`
- Replace: `game/src/scenes/WorldScene.ts`

- [ ] **Step 1: Create `game/src/entities/Player.ts`**

```ts
import Phaser from 'phaser';
import type { DerivedStats } from '../core/GameCore';
import {
  ATTACK_COOLDOWN_MS, DODGE_MS, DODGE_SPEED, HIT_INVULN_MS, PERFECT_DODGE_MS, PLAYER_SPEED,
} from '../game/tuning';
import type { InputSnapshot } from '../scenes/controls';

export class Player extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly facing = new Phaser.Math.Vector2(0, 1);
  private attackReadyAt = 0;
  private dodgeReadyAt = 0;
  private dodgeStartedAt = 0;
  private dodgeUntil = 0;
  private dodgeOpen = false;
  private dodgeAvoided = false;
  private invulnUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, maxHp: number) {
    super(scene, x, y, 'player');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = maxHp;
    this.setDepth(5);
    this.setCollideWorldBounds(true);
    (this.body as Phaser.Physics.Arcade.Body).setSize(10, 7).setOffset(1, 7);
  }

  dodging(now: number): boolean {
    return now < this.dodgeUntil;
  }

  /** Move from input. While rolling, keep the roll's velocity. */
  steer(input: InputSnapshot, stats: DerivedStats, now: number, frozen: boolean): void {
    if (this.dodging(now)) return;
    const v = new Phaser.Math.Vector2(frozen ? 0 : input.moveX, frozen ? 0 : input.moveY);
    if (v.lengthSq() > 0) {
      v.normalize();
      this.facing.copy(v);
    }
    v.scale(PLAYER_SPEED * stats.moveSpeed);
    this.setVelocity(v.x, v.y);
    if (v.x !== 0) this.setFlipX(v.x < 0);
  }

  tryAttack(now: number, stats: DerivedStats): boolean {
    if (now < this.attackReadyAt || this.dodging(now)) return false;
    this.attackReadyAt = now + ATTACK_COOLDOWN_MS / Math.max(0.1, stats.attackSpeed);
    return true;
  }

  tryDodge(now: number, stats: DerivedStats): boolean {
    if (now < this.dodgeReadyAt) return false;
    this.dodgeStartedAt = now;
    this.dodgeUntil = now + DODGE_MS;
    this.dodgeReadyAt = now + stats.dodgeCooldownMs;
    this.dodgeOpen = true;
    this.dodgeAvoided = false;
    this.setVelocity(this.facing.x * DODGE_SPEED, this.facing.y * DODGE_SPEED);
    this.setAlpha(0.5);
    return true;
  }

  /** A monster's strike reached the player. Returns the damage actually taken (0 when avoided). */
  struck(now: number, amount: number): number {
    if (this.dodging(now)) {
      if (now - this.dodgeStartedAt <= PERFECT_DODGE_MS) this.dodgeAvoided = true;
      return 0;
    }
    if (now < this.invulnUntil) return 0;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnUntil = now + HIT_INVULN_MS;
    this.setTint(0xff6060);
    this.scene.time.delayedCall(120, () => this.clearTint());
    return amount;
  }

  /** After a roll ends, report it once: perfect when a strike was avoided early in the roll. */
  finishedDodge(now: number): { perfect: boolean } | null {
    if (!this.dodgeOpen || this.dodging(now)) return null;
    this.dodgeOpen = false;
    this.setAlpha(1);
    return { perfect: this.dodgeAvoided };
  }
}
```

- [ ] **Step 2: Replace `game/src/scenes/WorldScene.ts` with the map and player**

Task 9 adds monsters and Task 10 adds fishing and mining to this same file.

```ts
import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { session } from '../game/runtime';
import { TILE } from '../game/tuning';
import { HOME_MAP } from '../world/homeMap';
import { parseMap, SOLID_KINDS, TILE_KINDS, type WorldMap } from '../world/map';
import { Controls, type InputSnapshot } from './controls';

export interface HudState {
  hp: number;
  maxHp: number;
  prompt: string;
}

export class WorldScene extends Phaser.Scene {
  map!: WorldMap;
  player!: Player;
  layer!: Phaser.Tilemaps.TilemapLayer;
  controls!: Controls;
  prompt = '';
  /** True while a UI panel is open: the player stops and ignores game keys. */
  uiOpen = false;

  constructor() {
    super('world');
  }

  create(): void {
    this.map = parseMap(HOME_MAP);
    const data = this.map.tiles.map((row) => row.map((k) => TILE_KINDS.indexOf(k)));
    const tilemap = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = tilemap.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.layer = tilemap.createLayer(0, tileset, 0, 0)!;
    this.layer.setCollision([...SOLID_KINDS].map((k) => TILE_KINDS.indexOf(k)));

    const w = this.map.width * TILE;
    const h = this.map.height * TILE;
    this.physics.world.setBounds(0, 0, w, h);
    const spawn = this.map.playerSpawn;
    this.player = new Player(this, (spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE, session().core.derivedStats().maxHp);
    this.physics.add.collider(this.player, this.layer);
    this.cameras.main.setBounds(0, 0, w, h).startFollow(this.player, true, 0.15, 0.15);

    this.controls = new Controls(this);
    session().note('Click the game, then move with WASD or the arrow keys.');
  }

  update(_time: number, delta: number): void {
    const s = session();
    s.update(delta);
    const now = s.time;
    const stats = s.core.derivedStats();
    const input: InputSnapshot = this.controls.read();
    this.player.steer(input, stats, now, this.uiOpen);
    this.prompt = '';
  }

  /** The tile the player stands on (feet). */
  playerTile(): { x: number; y: number } {
    return { x: Math.floor(this.player.x / TILE), y: Math.floor((this.player.y + 4) / TILE) };
  }

  /** The tile in front of the player. */
  facingTile(): { x: number; y: number } {
    const t = this.playerTile();
    const f = this.player.facing;
    const dx = Math.abs(f.x) >= Math.abs(f.y) ? Math.sign(f.x) : 0;
    const dy = dx === 0 ? Math.sign(f.y) : 0;
    return { x: t.x + dx, y: t.y + dy };
  }

  hud(): HudState {
    return { hp: this.player.hp, maxHp: session().core.derivedStats().maxHp, prompt: this.prompt };
  }
}
```

- [ ] **Step 3: Verify**

Run `npm run build`. Expected: the build passes.

Run `npm run dev` and open the address it prints. Expected: the home region is drawn with the forest, river, house and mine. The player walks with WASD, collides with trees, water and walls, crosses the bridge, and the camera follows.

If you cannot open a browser, say so in your report. Do not claim it works.

- [ ] **Step 4: Commit**

```bash
git add src/entities/Player.ts src/scenes/WorldScene.ts
git commit -m "feat(game): draw the home region and move the player"
```

---

### Task 9: Monsters and combat

**Files:**
- Create: `game/src/entities/Monster.ts`
- Modify: `game/src/scenes/WorldScene.ts`

- [ ] **Step 1: Create `game/src/entities/Monster.ts`**

```ts
import Phaser from 'phaser';
import { newBrain, type Brain } from '../game/combat';
import type { MonsterDef } from '../data/monsters';
import type { NamedPoint } from '../world/map';

export class Monster extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly brain: Brain = newBrain();
  /** Set on the first hit: was the monster still unaware of the player? */
  firstHitUnaware: boolean | null = null;

  constructor(scene: Phaser.Scene, readonly def: MonsterDef, readonly spawn: NamedPoint, x: number, y: number) {
    super(scene, x, y, def.id === 'wolf' ? 'wolf' : 'slime');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = def.hp;
    this.setDepth(4);
  }

  /** Show the telegraph wind-up as a yellow tint. */
  showState(): void {
    if (this.brain.state === 'telegraph') this.setTint(0xffe066);
    else if (this.brain.state !== 'strike') this.clearTint();
  }
}
```

- [ ] **Step 2: Add monsters and combat to `WorldScene.ts`**

Add these imports:
```ts
import { Monster } from '../entities/Monster';
import { alert, damage, stepBrain } from '../game/combat';
import {
  ATTACK_REACH, ATTACK_RADIUS, LOW_HP, MONSTER_REACH, MONSTER_RESPAWN_MS, MONSTER_SPEED,
} from '../game/tuning';
```
Add a field:
```ts
  monsters!: Phaser.Physics.Arcade.Group;
```
At the end of `create()`, add:
```ts
    this.monsters = this.physics.add.group();
    this.physics.add.collider(this.monsters, this.layer);
    this.map.monsterSpawns.forEach((sp, i) => this.spawnMonster(sp, i % 2 === 0 ? 'slime' : 'wolf'));
```
Replace `update()` with:
```ts
  update(_time: number, delta: number): void {
    const s = session();
    s.update(delta);
    const now = s.time;
    const stats = s.core.derivedStats();
    const input: InputSnapshot = this.controls.read();
    this.prompt = '';
    this.player.steer(input, stats, now, this.uiOpen);

    if (!this.uiOpen) {
      if (input.dodge && this.player.tryDodge(now, stats)) { /* roll started */ }
      if (input.attack && this.player.tryAttack(now, stats)) this.swing(stats);
    }
    const dodge = this.player.finishedDodge(now);
    if (dodge) s.send({ type: 'Dodge', perfect: dodge.perfect });

    this.updateMonsters(delta, now, stats.defense);
    if (this.player.hp <= 0) this.knockedOut();
  }
```
Add these methods to the class:
```ts
  private spawnMonster(sp: { id: string; x: number; y: number }, monsterId: string): void {
    const def = session().core.data.monsters.find((m) => m.id === monsterId);
    if (!def) return;
    const m = new Monster(this, def, sp, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE);
    this.monsters.add(m);
  }

```
And add these methods too:
```ts
  private swing(stats: import('../core/GameCore').DerivedStats): void {
    const s = session();
    const f = this.player.facing;
    const cx = this.player.x + f.x * ATTACK_REACH;
    const cy = this.player.y + f.y * ATTACK_REACH;
    const fx = this.add.image(cx, cy, 'swing').setDepth(6).setRotation(Math.atan2(f.y, f.x));
    this.time.delayedCall(90, () => fx.destroy());

    for (const obj of this.monsters.getChildren()) {
      const m = obj as Monster;
      if (!m.active || Phaser.Math.Distance.Between(cx, cy, m.x, m.y) > ATTACK_RADIUS + 6) continue;
      const crit = Math.random() < stats.critChance;
      if (crit) s.send({ type: 'CriticalHit' });
      const unaware = alert(m.brain);
      if (m.firstHitUnaware === null) m.firstHitUnaware = unaware;
      m.hp -= damage(stats.attack, 0, crit);
      m.setTint(0xffffff);
      this.time.delayedCall(80, () => m.active && m.clearTint());
      if (m.hp <= 0) this.monsterDied(m, stats.maxHp);
    }
  }

  private monsterDied(m: Monster, maxHp: number): void {
    const lowHp = this.player.hp / maxHp < LOW_HP;
    session().kill(m.def.id, m.firstHitUnaware === true, lowHp);
    const { spawn, def } = m;
    m.destroy();
    this.time.delayedCall(MONSTER_RESPAWN_MS, () => this.spawnMonster(spawn, def.id));
  }

  private updateMonsters(delta: number, now: number, defense: number): void {
    for (const obj of this.monsters.getChildren()) {
      const m = obj as Monster;
      if (!m.active) continue;
      const dist = Phaser.Math.Distance.Between(m.x, m.y, this.player.x, this.player.y);
      const { strikes } = stepBrain(m.brain, dist, delta);
      if (m.brain.state === 'chase') this.physics.moveToObject(m, this.player, MONSTER_SPEED);
      else m.setVelocity(0, 0);
      m.showState();
      if (strikes && dist <= MONSTER_REACH + 6) {
        const taken = this.player.struck(now, damage(m.def.damage, defense, false));
        if (taken > 0) session().send({ type: 'DamageTaken', amount: taken });
      }
    }
  }

  private knockedOut(): void {
    const s = session();
    const spawn = this.map.playerSpawn;
    this.player.setPosition((spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE);
    this.player.hp = s.core.derivedStats().maxHp;
    s.note('You were knocked out and woke up at home.');
  }
```

- [ ] **Step 3: Verify**

Run `npm run build` and `npm test`. Expected: both pass.

Run `npm run dev`. Expected:
- Slimes and wolves stand at their spawn points.
- Walking close makes them chase. They flash yellow before they strike.
- Space swings: a white arc, and hit monsters flash.
- Shift rolls: the player turns half transparent and passes through strikes.
- A kill gives XP (the log shows level-ups later, after Task 11).
- At 0 HP the player wakes at home.
- Killed monsters come back after 30 s.

- [ ] **Step 4: Commit**

```bash
git add src/entities/Monster.ts src/scenes/WorldScene.ts
git commit -m "feat(game): add monsters, melee attacks and dodge rolls"
```

---

### Task 10: Fishing, mining and the anvil trigger

**Files:**
- Modify: `game/src/scenes/WorldScene.ts`

- [ ] **Step 1: Add the imports and fields**

Imports:
```ts
import { Fishing } from '../game/fishing';
import { Mining, OreField } from '../game/mining';
import { tileAt } from '../world/map';
```
Fields:
```ts
  private fishing = new Fishing();
  private mining = new Mining();
  private ores = new OreField();
  private bobber?: Phaser.GameObjects.Image;
  private mineBar!: Phaser.GameObjects.Graphics;
  private depleted = new Map<string, Phaser.GameObjects.Image>();
```
At the end of `create()`:
```ts
    this.mineBar = this.add.graphics().setDepth(7);
```

- [ ] **Step 2: Call the activities from `update()`**

In `update()`, directly before `this.updateMonsters(...)`, add:
```ts
    this.updateActivities(input, delta, now);
```

- [ ] **Step 3: Add the activity methods**

```ts
  private updateActivities(input: InputSnapshot, delta: number, now: number): void {
    const s = session();
    this.mineBar.clear();
    this.refreshOres(now);

    // Fishing continues until caught, missed or the player moves.
    if (this.fishing.phase !== 'idle') {
      const moving = input.moveX !== 0 || input.moveY !== 0;
      if (moving || this.uiOpen) {
        this.fishing.cancel();
        this.bobber?.destroy();
        return;
      }
      const out = input.interact ? this.fishing.reel(now) : this.fishing.update(now);
      if (out.kind === 'bite') this.bobber?.setY(this.bobber.y + 2);
      if (out.kind === 'caught') s.send({ type: 'FishCaught', waitMs: out.waitMs });
      if (out.kind === 'missed') {
        s.send({ type: 'BiteMissed' });
        s.note('It got away.');
      }
      if (out.kind === 'caught' || out.kind === 'missed') this.bobber?.destroy();
      this.prompt = this.fishing.phase === 'bite' ? 'Bite! Press E!' : 'Waiting for a bite...';
      return;
    }

    if (this.uiOpen) return;
    const t = this.facingTile();
    const kind = tileAt(this.map, t.x, t.y);

    if (kind === 'water') {
      this.prompt = 'E: Fish';
      if (input.interact) {
        this.fishing.cast(now);
        this.bobber = this.add.image((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, 'bobber').setDepth(3);
      }
    } else if (kind === 'ore') {
      const node = this.map.oreNodes.find((o) => o.x === t.x && o.y === t.y);
      if (!node) return;
      if (!this.ores.available(node.id, now)) {
        this.prompt = 'This vein is spent. It will return.';
        this.mining.release();
        return;
      }
      this.prompt = 'Hold E: Mine';
      if (input.interactHeld) {
        if (this.mining.hold(node.id, delta)) {
          s.send({ type: 'OreMined' });
          this.ores.deplete(node.id, now);
        }
        const p = this.mining.progress;
        this.mineBar.fillStyle(0x000000, 0.6).fillRect(t.x * TILE, t.y * TILE - 5, TILE, 3);
        this.mineBar.fillStyle(0xd08a3c).fillRect(t.x * TILE, t.y * TILE - 5, TILE * p, 3);
      } else {
        this.mining.release();
      }
    } else if (kind === 'anvil') {
      this.prompt = 'E: Use the anvil';
      if (input.interact) this.events.emit('openAnvil');
    } else {
      this.mining.release();
    }
  }

  /** Cover spent ore nodes, and uncover them when they return. */
  private refreshOres(now: number): void {
    for (const node of this.map.oreNodes) {
      const spent = !this.ores.available(node.id, now);
      const cover = this.depleted.get(node.id);
      if (spent && !cover) {
        this.depleted.set(node.id, this.add.image((node.x + 0.5) * TILE, (node.y + 0.5) * TILE, 'depleted').setDepth(1));
      } else if (!spent && cover) {
        cover.destroy();
        this.depleted.delete(node.id);
      }
    }
  }
```

- [ ] **Step 4: Verify**

Run `npm run build` and `npm test`. Expected: both pass.

Run `npm run dev`. Expected:
- Facing the river shows "E: Fish". E casts a bobber, the bite comes after 1.5–5 s, and E in time catches the fish.
- In the mine, holding E on an ore node fills a bar, mines it, and greys the node out for 45 s.
- Facing the anvil shows "E: Use the anvil". Nothing opens yet; Task 11 adds the panel.

- [ ] **Step 5: Commit**

```bash
git add src/scenes/WorldScene.ts
git commit -m "feat(game): add fishing, mining and the anvil trigger"
```

---

### Task 11: HUD, System log, System panel, anvil panel and touch controls

**Files:**
- Replace: `game/src/scenes/UIScene.ts`

- [ ] **Step 1: Replace `game/src/scenes/UIScene.ts`**

```ts
import Phaser from 'phaser';
import { xpToNext } from '../core/progression';
import { STATS, type StatId } from '../core/types';
import { noticeText } from '../game/noticeText';
import { session } from '../game/runtime';
import { touch } from '../game/touch';
import { VIEW_H, VIEW_W } from '../game/tuning';
import type { WorldScene } from './WorldScene';

const FONT = { fontFamily: 'monospace', fontSize: '9px', color: '#e8f5e0', resolution: 2 };
const LOG_LINES = 6;
const LOG_LIFE_MS = 9000;

type Panel = 'none' | 'system' | 'anvil';

export class UIScene extends Phaser.Scene {
  private world!: WorldScene;
  private bars!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private log: { text: string; at: number }[] = [];
  private panel: Panel = 'none';
  private panelLayer!: Phaser.GameObjects.Container;
  private panelDirty = false;

  constructor() {
    super('ui');
  }

  create(): void {
    this.world = this.scene.get('world') as WorldScene;
    this.bars = this.add.graphics();
    this.status = this.add.text(8, 22, '', FONT);
    this.promptText = this.add.text(VIEW_W / 2, VIEW_H - 40, '', { ...FONT, fontSize: '10px', color: '#ffe08a' }).setOrigin(0.5);
    this.logText = this.add.text(8, VIEW_H - 92, '', { ...FONT, wordWrap: { width: 300 } });
    this.panelLayer = this.add.container(0, 0).setDepth(10);

    const kb = this.input.keyboard!;
    kb.addKey('TAB').on('down', () => this.toggle('system'));
    kb.addKey('I').on('down', () => this.toggle('system'));
    kb.addKey('ESC').on('down', () => this.toggle('none'));
    this.world.events.on('openAnvil', () => this.toggle('anvil'));

    this.addTouchControls();
  }

  update(time: number): void {
    if (!this.world.player) return; // the world scene has not finished create() yet
    const s = session();
    for (const n of s.drain()) {
      const line = noticeText(n);
      if (line) this.log.push({ text: `[SYSTEM] ${line}`, at: time });
      if (n.type !== 'xp') this.panelDirty = true;
    }
    this.log = this.log.filter((l) => time - l.at < LOG_LIFE_MS).slice(-LOG_LINES);
    this.logText.setText(this.log.map((l) => l.text).join('\n'));

    const p = s.core.state.player;
    const hud = this.world.hud();
    this.bars.clear();
    this.bar(8, 8, 120, 6, hud.hp / hud.maxHp, 0xd04040);
    this.bar(8, 16, 120, 3, p.xp / xpToNext(p.level), 0x7fd0ff);
    this.status.setText(`Lv ${p.level}  Rank ${p.rank}  HP ${Math.ceil(hud.hp)}/${hud.maxHp}${p.statPoints > 0 ? '  +' + p.statPoints + ' points (Tab)' : ''}`);
    this.promptText.setText(this.panel === 'none' ? hud.prompt : '');

    if (this.panelDirty && this.panel !== 'none') this.drawPanel();
    this.panelDirty = false;
    if (touch.systemPressed) {
      touch.systemPressed = false;
      this.toggle('system');
    }
  }

  private bar(x: number, y: number, w: number, h: number, frac: number, color: number): void {
    this.bars.fillStyle(0x000000, 0.6).fillRect(x, y, w, h);
    this.bars.fillStyle(color).fillRect(x, y, w * Phaser.Math.Clamp(frac, 0, 1), h);
  }

  private toggle(p: Panel): void {
    this.panel = this.panel === p ? 'none' : p;
    this.world.uiOpen = this.panel !== 'none';
    this.drawPanel();
  }

  private drawPanel(): void {
    this.panelLayer.removeAll(true);
    if (this.panel === 'none') return;
    const bg = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W - 40, VIEW_H - 40, 0x0c1424, 0.92).setStrokeStyle(1, 0x7fd0ff);
    this.panelLayer.add(bg);
    if (this.panel === 'system') this.drawSystem();
    else this.drawAnvil();
    this.panelLayer.add(this.button(VIEW_W - 60, 26, '[ Close ]', () => this.toggle('none')));
  }

  private text(x: number, y: number, s: string, color = '#e8f5e0'): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, s, { ...FONT, color });
    this.panelLayer.add(t);
    return t;
  }

  private button(x: number, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, label, { ...FONT, color: '#ffe08a' }).setInteractive({ useHandCursor: true });
    t.on('pointerdown', onClick);
    return t;
  }

  private drawSystem(): void {
    const s = session();
    const st = s.core.state;
    const p = st.player;
    let y = 28;
    this.text(28, y, `[SYSTEM]  Level ${p.level}  Rank ${p.rank}  Stat points ${p.statPoints}`, '#7fd0ff');
    y += 16;
    const names: Record<StatId, string> = { str: 'Strength', agi: 'Agility', vit: 'Vitality', per: 'Perception' };
    for (const stat of STATS) {
      this.text(28, y, `${names[stat].padEnd(11)} ${p.stats[stat]}`);
      if (p.statPoints > 0) this.panelLayer.add(this.button(140, y, '[+]', () => { s.run(s.core.allocateStat(stat)); this.drawPanel(); }));
      y += 12;
    }
    y += 6;
    this.text(28, y, 'Mastery', '#7fd0ff');
    y += 12;
    for (const [act, m] of Object.entries(p.masteries)) {
      this.text(28, y, `${act.padEnd(9)} ${m.level}`);
      y += 11;
    }

    let ry = 44;
    this.text(190, 28, 'Skills', '#7fd0ff');
    if (st.skills.length === 0) this.text(190, ry, 'None yet. Play your way.', '#8a9aa8');
    for (const sk of st.skills.slice(0, 8)) {
      this.text(190, ry, `${sk.name} (Lv ${sk.level})`);
      ry += 11;
    }
    ry = Math.max(ry, 44) + 8;
    this.text(190, ry, 'Gear (click to equip)', '#7fd0ff');
    ry += 12;
    for (const g of st.inventory.gear.slice(0, 6)) {
      const on = Object.values(st.equipped).includes(g.id);
      this.panelLayer.add(this.button(190, ry, `${on ? '* ' : '  '}${g.name} (${g.rarity})`, () => { s.run(s.core.equip(g.id)); this.drawPanel(); }));
      ry += 11;
    }
    ry += 6;
    const mats = Object.entries(st.inventory.materials).filter(([, q]) => q > 0);
    this.text(190, ry, `Materials: ${mats.map(([id, q]) => `${id} ${q}`).join(', ') || 'none'}`, '#c8d8c0').setWordWrapWidth(240);
    this.text(28, VIEW_H - 48, `Tomes ${st.inventory.tomes.length}   Essence ${st.loot.essence}   Pity ${st.loot.pity}/40`, '#8a9aa8');
  }

  private drawAnvil(): void {
    const s = session();
    const st = s.core.state;
    this.text(28, 28, `[ANVIL]  Smithing mastery ${st.player.masteries.smithing.level}`, '#7fd0ff');
    let y = 46;
    for (const r of s.core.data.recipes) {
      const base = s.core.data.gearBases.find((b) => b.id === r.gearBaseId);
      const need = Object.entries(r.materials).map(([id, q]) => `${id} ${st.inventory.materials[id] ?? 0}/${q}`).join(', ');
      this.panelLayer.add(this.button(28, y, `[Craft] ${base?.name ?? r.id}`, () => { s.run(s.core.craft(r.id)); this.drawPanel(); }));
      this.text(150, y, `${need}  (mastery ${r.masteryRequired})`, '#c8d8c0');
      y += 14;
    }
    this.text(28, VIEW_H - 48, 'Tomes, combining and the Essence shop arrive in the next update.', '#8a9aa8');
  }

  /** On-screen stick and buttons, only on touch screens. */
  private addTouchControls(): void {
    if (!this.sys.game.device.input.touch) return;
    touch.active = true;
    const baseX = 60;
    const baseY = VIEW_H - 60;
    const base = this.add.circle(baseX, baseY, 34, 0xffffff, 0.12).setDepth(20);
    const knob = this.add.circle(baseX, baseY, 14, 0xffffff, 0.3).setDepth(21);
    let stickId: number | null = null;
    const moveStick = (ptr: Phaser.Input.Pointer) => {
      const v = new Phaser.Math.Vector2(ptr.x - baseX, ptr.y - baseY);
      if (v.length() > 30) v.setLength(30);
      knob.setPosition(baseX + v.x, baseY + v.y);
      touch.moveX = Math.abs(v.x) > 8 ? Math.sign(v.x) : 0;
      touch.moveY = Math.abs(v.y) > 8 ? Math.sign(v.y) : 0;
    };
    base.setInteractive().on('pointerdown', (ptr: Phaser.Input.Pointer) => { stickId = ptr.id; moveStick(ptr); });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => { if (ptr.id === stickId) moveStick(ptr); });
    this.input.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      if (ptr.id !== stickId) return;
      stickId = null;
      knob.setPosition(baseX, baseY);
      touch.moveX = 0;
      touch.moveY = 0;
    });

    const pad = (x: number, y: number, label: string, down: () => void, up?: () => void) => {
      const c = this.add.circle(x, y, 18, 0xffffff, 0.15).setDepth(20).setInteractive();
      this.add.text(x, y, label, { ...FONT, fontSize: '10px' }).setOrigin(0.5).setDepth(21);
      c.on('pointerdown', down);
      if (up) {
        c.on('pointerup', up);
        c.on('pointerout', up);
      }
    };
    pad(VIEW_W - 40, VIEW_H - 40, 'ATK', () => { touch.attackPressed = true; });
    pad(VIEW_W - 84, VIEW_H - 30, 'ROLL', () => { touch.dodgePressed = true; });
    pad(VIEW_W - 50, VIEW_H - 84, 'E', () => { touch.interactPressed = true; touch.interactHeld = true; }, () => { touch.interactHeld = false; });
    pad(VIEW_W - 30, 30, 'SYS', () => { touch.systemPressed = true; });
  }
}
```

- [ ] **Step 2: Verify**

Run `npm run build` and `npm test`. Expected: both pass.

Run `npm run dev`. Expected:
- The HP bar, XP bar and the "Lv 1 Rank E" line show at the top left.
- `[SYSTEM]` lines appear at the bottom left and fade.
- The prompt line is centred at the bottom.
- Tab or I opens the System panel: stats with [+] after a level-up, mastery, skills, gear (click to equip), and materials.
- At the anvil, E opens the craft list. Crafting a Copper Sword with 5 copper works, and crafting without materials shows the refusal reason in the log.
- In the browser dev tools' device mode (touch), the stick and the ATK / ROLL / E / SYS buttons appear and work.

- [ ] **Step 3: Commit**

```bash
git add src/scenes/UIScene.ts
git commit -m "feat(game): add the HUD, System log and panels, anvil crafting and touch controls"
```

---

### Task 12: Verification and README

**Files:**
- Modify: `game/README.md`

- [ ] **Step 1: Run everything**

Run `npm test`, then `npm run typecheck`, then `npm run build`.
Expected:
- All tests pass: 169 from Plan 1 plus about 30 new ones.
- Typecheck is clean.
- The build writes `dist/`.

- [ ] **Step 2: Check that the built copy runs**

Run `npm run preview` and open the address it prints. Repeat the checks from Tasks 8 to 11.

Then reload the page. Expected: level, materials and skills are still there, because the game saved when the page was hidden or closed.

- [ ] **Step 3: Add a "How to play" section to `game/README.md`**

Add this after the `## Commands` section:
```markdown
## How to play (Plan 2A slice)

- Move: WASD or arrow keys. Attack: Space or J. Dodge roll: Shift or K. Interact: E (hold E to mine).
- System panel: Tab or I. Close panels: Esc.
- On a touch screen: stick bottom left; ATK, ROLL, E and SYS buttons on the right.
- Fish at the river, mine in the cave to the north-east, fight in the forest, smith at the anvil in the house.
- The game saves every minute and when the page is hidden or closed.
```

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs(game): explain how to play the first slice"
```

---

## Spec coverage (Plan 2A)

| Spec item | Where |
|---|---|
| Phaser + TS + Vite in `game/`, Flask untouched | Task 1 |
| Home region: house with anvil, river, mine cave, forest | Task 2 map; Task 8 drawing |
| Player: move, attack, dodge roll with invulnerability frames | Tasks 8–9 (`Player`) |
| Monster state machine idle → chase → telegraph → attack → recover | Task 5 (`stepBrain`), Task 9 |
| Fishing / mining timing mini-games, results sent as events | Tasks 4 and 10 |
| Events `Kill{firstStrike, lowHp, sinceLastKillMs}`, `Dodge{perfect}`, `CriticalHit`, `DamageTaken`, `FishCaught{waitMs}`, `BiteMissed`, `OreMined` | Tasks 3, 9, 10 |
| UI: HUD (HP, XP), System window (stats, skills, masteries), inventory, notices | Task 11 |
| Smithing at the anvil | Task 11 anvil panel |
| Autosave every 60 s and on page close; never silently start a new game | Task 3 (`Session`), Task 7 (`BootScene` choice screen) |
| Refused actions show the reason | `Session.run` (Task 3), shown in the log (Task 11) |
| Art from placeholder shapes | Task 7 |

**Left for Plan 2B:**
- **Gates and dungeons:** gates (`advanceDay`, `DungeonScene`, the day timer), trial gates and ranks beyond E.
- **Anvil and shop:** tome apply/combine/salvage and the Essence shop UI.
- **Skills:** hotkeys 1–4 and casting skills (`SkillUsed`).
- **Saves and testing:** Export/Import, and the Playwright smoke test.
