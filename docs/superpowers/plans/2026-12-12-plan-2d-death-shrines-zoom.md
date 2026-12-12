# Plan 2D: death screen, respawn shrines and zoom — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dying shows a YOU DIED screen where the player picks an attuned shrine to wake at; the home region gets three shrines; the world camera zooms to 1.5× by default (1×/1.5×/2× adjustable).

**Architecture:** Attuned shrines live in the save (`world.shrines`, save version 2 with a migration) and are changed by a core command. Pure helpers (`src/world/shrines.ts`, `src/game/zoom.ts`) are unit-tested. `ArenaScene` owns the shared death flow (freeze, topple, fade, `playerDied` game event, `respawn`). `UIScene` shows the death panel and handles zoom keys. Spec: `docs/superpowers/specs/2026-12-12-death-shrines-zoom-design.md`.

**Tech Stack:** TypeScript, Phaser 3.90, Vitest, Playwright (installed Edge, `channel: 'msedge'`; never run `npx playwright install`).

**Rules for every task:**
- Work in `game/`.
- Files mix CRLF and LF. Use the Edit tool, not multi-line regex.
- Never commit `.impeccable/` or `.claude/`.
- Commit messages end with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before each commit, run `npm test` and `npx tsc --noEmit`. Both must pass.

---

### Task 1: Shrines in the save (core)

**Files:**
- Modify: `src/core/types.ts`, `src/core/state.ts`, `src/core/save.ts`, `src/core/GameCore.ts`
- Test: `tests/core/GameCore.commands.test.ts`, `tests/core/save.test.ts`

- [ ] **Step 1: Write the failing tests.**

In `tests/core/GameCore.commands.test.ts`, add inside `describe('GameCore commands', ...)`:

```ts
  it('attunes to a shrine once and refuses bad ids', () => {
    const core = new GameCore(newGameState(1));
    expect(core.state.world.shrines).toEqual(['home:house']);
    expect(core.attuneShrine('home:riverside').ok).toBe(true);
    expect(core.state.world.shrines).toEqual(['home:house', 'home:riverside']);
    expect(core.attuneShrine('home:riverside')).toEqual({ ok: false, reason: 'You are already attuned to that shrine.' });
    expect(core.attuneShrine('Riverside')).toEqual({ ok: false, reason: 'That is not a shrine.' });
  });
```

In `tests/core/save.test.ts`:
- Add `SAVE_VERSION` to the import from `../../src/core/state`.
- Append:

```ts
describe('shrines in saves', () => {
  it('upgrades a version 1 save to start attuned to the home shrine', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = newGameState(1) as any;
    delete old.world.shrines;
    old.version = 1;
    const r = importSave(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.version).toBe(SAVE_VERSION);
    expect(r.value.world.shrines).toEqual(['home:house']);
  });

  it('rejects a shrine list that is missing, malformed or repeats a shrine', () => {
    for (const shrines of [undefined, 'home:house', ['Home'], ['home:house', 'home:house'], [3]]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = newGameState(1) as any;
      s.world.shrines = shrines;
      expect(importSave(JSON.stringify(s)).ok).toBe(false);
    }
  });

  it('keeps well-formed shrine ids this version has no map for', () => {
    const s = newGameState(1);
    s.world.shrines.push('far_town:well');
    expect(importSave(JSON.stringify(s)).ok).toBe(true);
  });
});
```

The "newer save" tests in `tests/core/save.test.ts` hard-code version 2 and 3 as "newer than this game". Once the game itself is version 2, update them:
- `version: 2` becomes `version: SAVE_VERSION + 1` (around lines 89 and 289);
- `version: 3` becomes `version: SAVE_VERSION + 2` (around line 294);
- each `toContain('"version":2')` becomes ``toContain(`"version":${SAVE_VERSION + 1}`)`` (around lines 98 and 292).

Do not change the `migrate` test that passes its own migrations and target `1`.

- [ ] **Step 2: Run the tests and check that they fail.**

Run `npx vitest run tests/core`. The new tests should fail: `attuneShrine` is not a function, and `shrines` is undefined.

- [ ] **Step 3: Implement.**

`src/core/types.ts`. Change the `world` line of `GameState` to:

```ts
  world: {
    day: number;
    gates: Gate[];
    activeGate: ActiveGate | null;
    /** Shrines the player has attuned to and can respawn at, as `region:name` ids. */
    shrines: string[];
  };
```

`src/core/state.ts`:
- Change `export const SAVE_VERSION = 1;` to `2`.
- Add below it:

```ts
/** The shrine every game starts attuned to: the one by the house. */
export const STARTING_SHRINE = 'home:house';
/** Shrine ids are `region:name`, so each future town or village can add its own. */
export const SHRINE_ID = /^[a-z0-9_]+:[a-z0-9_]+$/;
```

- In `newGameState`, make `world: { day: 1, gates: [], activeGate: null, shrines: [STARTING_SHRINE] },`.

`src/core/save.ts`:
- Change the state import to `import { SAVE_VERSION, SHRINE_ID, STARTING_SHRINE } from './state';`.
- Replace `export const MIGRATIONS: Record<number, Migration> = {};` with:

```ts
export const MIGRATIONS: Record<number, Migration> = {
  // Version 2 added respawn shrines: older games start attuned to the one by the house.
  1: (s) => (s.world && typeof s.world === 'object' ? { ...s, world: { ...s.world, shrines: [STARTING_SHRINE] } } : s),
};
```

- In `validateState`, insert this just before the line `const listsOk = [`:

```ts
    const shrines: unknown = s.world.shrines;
    if (!Array.isArray(shrines)) errors.push('world.shrines must be a list.');
    else if (shrines.some((id) => typeof id !== 'string' || !SHRINE_ID.test(id))) errors.push('world.shrines has an invalid shrine id.');
    else if (new Set(shrines).size !== shrines.length) errors.push('world.shrines lists a shrine twice.');
```

`src/core/GameCore.ts`:
- Import `SHRINE_ID` from `./state` (add it to the existing `./state` import if there is one).
- Add after `equip(...)`:

```ts
  /** Attune to a shrine, so the player can respawn beside it. */
  attuneShrine(shrineId: string): Result {
    if (!SHRINE_ID.test(shrineId)) return fail('That is not a shrine.');
    if (this.s.world.shrines.includes(shrineId)) return fail('You are already attuned to that shrine.');
    this.s.world.shrines.push(shrineId);
    return ok(undefined);
  }
```

- [ ] **Step 4: Run every check.**

Run `npm test` and `npx tsc --noEmit`. Everything must pass. If another test builds a `world` object by hand, or compares one, add `shrines: ['home:house']` to it.

- [ ] **Step 5: Commit.**

`git add src/core tests/core`, then commit with the message `feat(core): attuned respawn shrines in the save (save version 2)` plus the trailer.

---

### Task 2: Pure helpers for shrines and zoom

**Files:**
- Create: `src/world/shrines.ts`, `src/game/zoom.ts`
- Test: `tests/world/shrines.test.ts`, `tests/game/zoom.test.ts`

- [ ] **Step 1: Write the failing tests.**

`tests/world/shrines.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { SHRINE_ID, STARTING_SHRINE } from '../../src/core/state';
import { HOME_MAP } from '../../src/world/homeMap';
import { isSolid, parseMap, tileAt, type Grid, type Point } from '../../src/world/map';
import { HOME_SHRINES, respawnChoices, respawnTile, type Shrine } from '../../src/world/shrines';

function reachable(g: Grid, from: Point, to: Point): boolean {
  const seen = new Set([`${from.x},${from.y}`]);
  const queue: Point[] = [from];
  while (queue.length > 0) {
    const p = queue.shift()!;
    if (p.x === to.x && p.y === to.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = { x: p.x + dx, y: p.y + dy };
      const k = `${n.x},${n.y}`;
      if (seen.has(k) || tileAt(g, n.x, n.y) === null || isSolid(g, n.x, n.y)) continue;
      seen.add(k);
      queue.push(n);
    }
  }
  return false;
}

describe('home shrines', () => {
  const map = parseMap(HOME_MAP);

  it('have unique, well-formed ids, starting with the one every game has', () => {
    const ids = HOME_SHRINES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(SHRINE_ID);
    expect(ids[0]).toBe(STARTING_SHRINE);
  });

  it('stand on free grass, with a respawn tile below that the start can reach', () => {
    for (const s of HOME_SHRINES) {
      expect(tileAt(map, s.x, s.y)).toBe('grass');
      expect(map.gateSpawns.some((g) => g.x === s.x && g.y === s.y)).toBe(false);
      expect(map.monsterSpawns.some((m) => m.x === s.x && m.y === s.y)).toBe(false);
      const r = respawnTile(s);
      expect(tileAt(map, r.x, r.y)).toBe('grass');
      expect(reachable(map, map.playerSpawn, r)).toBe(true);
    }
  });
});

describe('respawnChoices', () => {
  const shrines: Shrine[] = [
    { id: 'a:one', name: 'One', x: 0, y: 0 },
    { id: 'a:two', name: 'Two', x: 10, y: 0 },
    { id: 'a:three', name: 'Three', x: 20, y: 0 },
  ];

  it('offers attuned shrines, nearest first', () => {
    expect(respawnChoices(['a:one', 'a:three'], shrines, { x: 18, y: 1 }).map((s) => s.id)).toEqual(['a:three', 'a:one']);
  });

  it('ignores shrines this map does not have', () => {
    expect(respawnChoices(['far:well', 'a:two'], shrines, { x: 0, y: 0 }).map((s) => s.id)).toEqual(['a:two']);
  });

  it('falls back to the first shrine when none here are attuned', () => {
    expect(respawnChoices([], shrines, { x: 20, y: 0 }).map((s) => s.id)).toEqual(['a:one']);
    expect(respawnChoices(['a:one'], [], { x: 0, y: 0 })).toEqual([]);
  });
});
```

`tests/game/zoom.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../src/core/save';
import { readZoom, stepZoom, writeZoom, ZOOM_KEY } from '../../src/game/zoom';

describe('zoom', () => {
  it('defaults to 1.5 and ignores values that are not a zoom level', () => {
    const st = memoryStore();
    expect(readZoom(st)).toBe(1.5);
    st.setItem(ZOOM_KEY, '3');
    expect(readZoom(st)).toBe(1.5);
    st.setItem(ZOOM_KEY, 'abc');
    expect(readZoom(st)).toBe(1.5);
    writeZoom(st, 2);
    expect(readZoom(st)).toBe(2);
    writeZoom(st, 1);
    expect(readZoom(st)).toBe(1);
  });

  it('steps between 1, 1.5 and 2 and stops at the ends', () => {
    expect(stepZoom(1.5, 1)).toBe(2);
    expect(stepZoom(2, 1)).toBe(2);
    expect(stepZoom(1.5, -1)).toBe(1);
    expect(stepZoom(1, -1)).toBe(1);
    expect(stepZoom(7, 1)).toBe(2); // an unknown value counts as the default
  });
});
```

- [ ] **Step 2: Run the tests and check that they fail.**

Run `npx vitest run tests/world/shrines.test.ts tests/game/zoom.test.ts`. They fail because the modules are missing.

- [ ] **Step 3: Implement.**

`src/world/shrines.ts`:

```ts
import { STARTING_SHRINE } from '../core/state';
import type { Point } from './map';

/** A waystone the player can attune to and respawn beside. x and y are its tile on the region's map. */
export interface Shrine {
  id: string;
  name: string;
  x: number;
  y: number;
}

/** The home region's shrines. Each future town or village adds its own list with ids like `town:name`. */
export const HOME_SHRINES: readonly Shrine[] = [
  { id: STARTING_SHRINE, name: 'Home', x: 11, y: 29 },
  { id: 'home:riverside', name: 'Riverside', x: 28, y: 14 },
  { id: 'home:cave', name: 'Cave Mouth', x: 43, y: 14 },
];

/** Where the player stands after respawning: the tile just below the shrine. */
export function respawnTile(s: Shrine): Point {
  return { x: s.x, y: s.y + 1 };
}

/**
 * The shrines the death screen offers: the attuned ones this map has, nearest to `from` first.
 * If none here are attuned (only a hand-edited save can do that), the map's first shrine is offered.
 */
export function respawnChoices(attuned: readonly string[], shrines: readonly Shrine[], from: Point): Shrine[] {
  const d = (s: Shrine) => (s.x - from.x) ** 2 + (s.y - from.y) ** 2;
  const out = shrines.filter((s) => attuned.includes(s.id)).sort((a, b) => d(a) - d(b));
  if (out.length > 0 || shrines.length === 0) return out;
  return [shrines[0]!];
}
```

`src/game/zoom.ts`:

```ts
/** The world camera's zoom (the HUD never zooms). Kept in the browser, not in the save, like the day clock. */
export const ZOOM_KEY = 'ascent.zoom';
export const ZOOM_LEVELS: readonly number[] = [1, 1.5, 2];
export const DEFAULT_ZOOM = 1.5;

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export function readZoom(store: Pick<Store, 'getItem'>): number {
  const z = Number(store.getItem(ZOOM_KEY));
  return ZOOM_LEVELS.includes(z) ? z : DEFAULT_ZOOM;
}

export function writeZoom(store: Pick<Store, 'setItem'>, zoom: number): void {
  try {
    store.setItem(ZOOM_KEY, String(zoom));
  } catch {
    // Storage is full or blocked: the zoom just is not remembered.
  }
}

/** One step in (+1) or out (-1), stopping at the ends. */
export function stepZoom(current: number, dir: 1 | -1): number {
  const i = ZOOM_LEVELS.indexOf(current);
  const from = i === -1 ? ZOOM_LEVELS.indexOf(DEFAULT_ZOOM) : i;
  return ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, from + dir))]!;
}
```

- [ ] **Step 4: Run every check.**

Run `npm test` and `npx tsc --noEmit`. Both must pass.

- [ ] **Step 5: Commit.**

Commit with the message `feat(game): shrine list, respawn choices and zoom helpers` plus the trailer.

---

### Task 3: Camera zoom

**Files:**
- Modify: `src/game/runtime.ts`, `src/scenes/ArenaScene.ts`, `src/scenes/UIScene.ts`, `src/scenes/lighting.ts`, `src/scenes/WorldScene.ts`

- [ ] **Step 1: Update `src/game/runtime.ts`.**

In `interface PlayScene`, add:

```ts
  /** Set the world camera's zoom. The HUD stays at 1×. */
  applyZoom(zoom: number): void;
```

- [ ] **Step 2: Update `src/scenes/ArenaScene.ts`.**

- Import `readZoom` from `'../game/zoom'`.
- In `setupArena`, right after the line with `startFollow(...)`, add:

```ts
    this.cameras.main.resetFX(); // no fade left over from a previous run of this scene
    this.applyZoom(readZoom(session().saveStore));
```

- Change `claimHud` so the zoom is reapplied when the scene wakes (it may have changed in the other scene):

```ts
  private claimHud(): void {
    setPlayScene(this);
    this.applyZoom(readZoom(session().saveStore));
  }
```

- Add this public method, for example after `hud()`:

```ts
  applyZoom(zoom: number): void {
    this.cameras.main.setZoom(zoom);
  }
```

- [ ] **Step 3: Smooth the darkness when zoomed (`src/scenes/lighting.ts`).**

In the constructor, after the line that creates `this.rt`, add:

```ts
    // Zoomed in, the darkness is scaled up; linear filtering keeps the light pools soft instead of blocky.
    this.rt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
```

- [ ] **Step 4: Add zoom keys and the mouse wheel to `src/scenes/UIScene.ts`.**

- Import `readZoom, stepZoom, writeZoom` from `'../game/zoom'`.
- In `create()`, after the line `kb.addKey('ESC')...`, add:

```ts
    // Zoom the world (not the HUD): + / - (with or without the numpad) or the mouse wheel, only during play.
    const zoomBy = (dir: 1 | -1) => {
      if (this.panel !== 'none') return;
      const s = session();
      const next = stepZoom(readZoom(s.saveStore), dir);
      writeZoom(s.saveStore, next);
      playScene()?.applyZoom(next);
    };
    for (const k of ['PLUS', 'NUMPAD_ADD']) kb.addKey(k).on('down', () => zoomBy(1));
    for (const k of ['MINUS', 'NUMPAD_SUBTRACT']) kb.addKey(k).on('down', () => zoomBy(-1));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { if (dy !== 0) zoomBy(dy < 0 ? 1 : -1); });
```

(Phaser's `PLUS` key is keyCode 187, the `=`/`+` key.)

- [ ] **Step 5: Mention zoom in the welcome note (`src/scenes/WorldScene.ts`).**

Change `'Click the game, then move with WASD or the arrow keys.'` to `'Click the game, then move with WASD or the arrow keys. Mouse wheel or + / - zooms.'`.

- [ ] **Step 6: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`. All must pass.

- [ ] **Step 7: Commit.**

Commit with the message `feat(game): world camera zoom (1.5x default; wheel and +/- keys)` plus the trailer.

---

### Task 4: Shrines in the home region

**Files:**
- Modify: `src/scenes/textures.ts`, `src/game/runtime.ts`, `src/scenes/mapPainter.ts`, `src/scenes/UIScene.ts`, `src/scenes/WorldScene.ts`, `src/scenes/ArenaScene.ts`

- [ ] **Step 1: Add the shrine textures (`src/scenes/textures.ts`).**

Inside `makeTextures`, add:

```ts
  // A stone waystone, base at the bottom. The rune is a separate white layer, tinted when attuned.
  bake(scene, 'shrine', 12, 22, (g) => {
    g.fillStyle(0x3c4250).fillRect(0, 18, 12, 4);
    g.fillStyle(0x6a7284).fillRect(2, 4, 8, 15).fillTriangle(2, 4, 10, 4, 6, 0);
    g.fillStyle(0x8a94a8).fillRect(2, 4, 3, 15);
    g.fillStyle(0x2a2e38).fillRect(5, 8, 2, 7);
  });
  bake(scene, 'shrine_rune', 12, 22, (g) => {
    g.fillStyle(0xffffff).fillRect(5, 8, 2, 7).fillRect(4, 10, 4, 1);
  });
```

- [ ] **Step 2: Add the map marker kinds.**

In `src/game/runtime.ts`, add `| 'shrine' | 'shrine_off'` to the `MapMarker['kind']` union.

In `src/scenes/mapPainter.ts`, add `shrine: 0x7fe8ff, shrine_off: 0x56607a,` to `MARKER_COLORS`.

In `UIScene.drawMapPanel`, add these entries to the legend array, after `['anvil', 'Anvil']`:

```ts
['shrine', 'Shrine'], ['shrine_off', 'Unattuned shrine'],
```

- [ ] **Step 3: Give `ArenaScene` a shrines hook.**

- Import `type Shrine` from `'../world/shrines'`.
- Add next to `mapTitle()`:

```ts
  /** The respawn shrines in this place. None inside gates. */
  protected shrines(): readonly Shrine[] {
    return [];
  }
```

- [ ] **Step 4: Build the shrines in `src/scenes/WorldScene.ts`.**

- Imports: `HOME_SHRINES, type Shrine` from `'../world/shrines'`.
- Fields:

```ts
  private shrineSprites = new Map<string, { rune: Phaser.GameObjects.Image; motes?: Phaser.GameObjects.Particles.ParticleEmitter }>();
  private shrineKey = '';
```

- In `create()`, after `this.mineBar = ...`, add:

```ts
    this.shrineSprites = new Map();
    this.shrineKey = '';
    for (const sh of HOME_SHRINES) {
      const x = (sh.x + 0.5) * TILE;
      const base = (sh.y + 1) * TILE;
      this.add.image(x, base - 2, 'shadow').setDepth(1.5);
      this.add.image(x, base, 'shrine').setOrigin(0.5, 1).setDepth(4);
      const rune = this.add.image(x, base, 'shrine_rune').setOrigin(0.5, 1).setDepth(4.1);
      // The stone blocks movement at its base; the respawn tile below stays clear.
      const block = this.add.zone(x, base - 3, 10, 6);
      this.physics.add.existing(block, true);
      this.physics.add.collider(this.player, block);
      this.shrineSprites.set(sh.id, { rune });
    }
    this.refreshShrines();
```

- Add the override and the helper methods:

```ts
  protected shrines(): readonly Shrine[] {
    return HOME_SHRINES;
  }

  private nearbyShrine(): Shrine | null {
    for (const sh of HOME_SHRINES) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, (sh.x + 0.5) * TILE, (sh.y + 0.5) * TILE) <= 20) return sh;
    }
    return null;
  }

  private attune(sh: Shrine): void {
    const s = session();
    if (!s.run(s.core.attuneShrine(sh.id)).ok) return;
    s.note(`Attuned to the ${sh.name} shrine. You can wake here after falling.`);
    s.save();
    this.fx.burst((sh.x + 0.5) * TILE, sh.y * TILE + 4, 0x7fe8ff);
    this.refreshShrines();
  }

  /** Light the rune of each attuned shrine; redraw only when the attuned list changes. */
  private refreshShrines(): void {
    const attuned = session().core.state.world.shrines;
    const key = attuned.join(',');
    if (key === this.shrineKey) return;
    this.shrineKey = key;
    for (const sh of HOME_SHRINES) {
      const v = this.shrineSprites.get(sh.id);
      if (!v) continue;
      const on = attuned.includes(sh.id);
      this.tweens.killTweensOf(v.rune);
      v.rune.setTint(on ? 0x7fe8ff : 0x505868).setAlpha(1);
      if (on) this.tweens.add({ targets: v.rune, alpha: 0.55, duration: 900, yoyo: true, repeat: -1 });
      if (on && !v.motes) v.motes = this.fx.motes((sh.x + 0.5) * TILE, sh.y * TILE + 6, 0x7fe8ff);
    }
  }
```

- In `interact()`:
  - Add `this.refreshShrines();` after `this.refreshGates();`.
  - Add this block right after `if (this.uiOpen) return;`, before the gate check:

```ts
    const shrine = this.nearbyShrine();
    if (shrine && !s.core.state.world.shrines.includes(shrine.id)) {
      this.prompt = `E: Attune to the ${shrine.name} shrine`;
      if (input.interact) this.attune(shrine);
      return;
    }
```

- In `mapMarkers()`, before `return out;`, add:

```ts
    const attuned = s.core.state.world.shrines;
    for (const sh of HOME_SHRINES) out.push({ x: sh.x, y: sh.y, kind: attuned.includes(sh.id) ? 'shrine' : 'shrine_off' });
```

- In `lightSources()`, add the attuned shrines' glow and include `...shrines` in the returned array:

```ts
    const attuned = session().core.state.world.shrines;
    const shrines = HOME_SHRINES.filter((sh) => attuned.includes(sh.id))
      .map((sh) => ({ x: (sh.x + 0.5) * TILE, y: sh.y * TILE + 8, radius: 36 }));
    return [...super.lightSources(), ...gates, ...shrines];
```

- [ ] **Step 5: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`. All must pass.

- [ ] **Step 6: Commit.**

Commit with the message `feat(game): three waystone shrines at home; press E to attune, shown on the map` plus the trailer.

---

### Task 5: Death screen and respawn

**Files:**
- Modify: `src/game/tuning.ts`, `src/game/runtime.ts`, `src/entities/look.ts`, `src/entities/Player.ts`, `src/scenes/ArenaScene.ts`, `src/scenes/WorldScene.ts`, `src/scenes/DungeonScene.ts`, `src/scenes/UIScene.ts`

- [ ] **Step 1: Add the constants and types.**

In `src/game/tuning.ts`, after `HIT_INVULN_MS`, add:

```ts
export const DEATH_FADE_MS = 700;
export const RESPAWN_FADE_MS = 500;
export const RESPAWN_INVULN_MS = 2000;
```

In `src/game/runtime.ts`, add:

```ts
/** What the death screen shows. */
export interface DeathInfo {
  /** The monster that landed the last blow, if known. */
  cause: string | null;
  /** True when the death also lost a gate's loot. */
  lootLost: boolean;
  /** Attuned shrines to wake at, nearest first. */
  choices: { id: string; name: string }[];
}
```

In the same file, add to `interface PlayScene`:

```ts
  /** Leave the death screen: wake beside this shrine (an unknown id wakes at the first shrine). */
  respawn(shrineId: string): void;
```

- [ ] **Step 2: Let the player topple (`src/entities/look.ts` and `src/entities/Player.ts`).**

In `Look`:
- Add the public field:

```ts
  /** While true (the player is down), the sprite keeps its own angle: no waddle, no turning. */
  fallen = false;
```

- In `update`, wrap the angle and flip lines (`sp.setAngle(...)` and `if (Math.abs(vx) > 1) sp.setFlipX(...)`) in `if (!this.fallen) { ... }`. Keep the velocity reads where they are. The shadow and crown position lines stay outside the `if`.

In `Player`:
- Import `RESPAWN_INVULN_MS` from tuning.
- In `struck`, change the delayed `clearTint` to `this.scene.time.delayedCall(120, () => { if (!this.look.fallen) this.clearTint(); });`.
- Add:

```ts
  /** HP reached 0: topple over and grey out. */
  fall(): void {
    this.look.fallen = true;
    this.setVelocity(0, 0);
    this.setAlpha(1);
    this.setTint(0x8a8a9a);
    this.scene.tweens.add({ targets: this, angle: this.flipX ? -90 : 90, duration: 350, ease: 'Quad.easeIn' });
  }

  /** Stand up with full HP and a moment of safety (game time `now`). */
  rise(now: number, maxHp: number): void {
    this.scene.tweens.killTweensOf(this);
    this.look.fallen = false;
    this.setAngle(0);
    this.clearTint();
    this.setAlpha(1);
    this.hp = maxHp;
    this.dodgeUntil = 0;
    this.dodgeOpen = false;
    this.invulnUntil = now + RESPAWN_INVULN_MS;
    // Blink while protected.
    this.scene.tweens.add({ targets: this, alpha: 0.4, duration: 125, yoyo: true, repeat: 7 });
  }
```

- [ ] **Step 3: Add the shared death flow to `src/scenes/ArenaScene.ts`.**

- Imports:
  - `DEATH_FADE_MS, RESPAWN_FADE_MS` from tuning;
  - `type DeathInfo` from runtime;
  - `respawnChoices, respawnTile` from `'../world/shrines'` (next to `type Shrine`).
- Fields:

```ts
  /** True from the moment HP hits 0 until the player respawns. The scene holds still meanwhile. */
  dead = false;
  /** The monster that last hurt the player, named on the death screen. */
  protected lastHitBy: string | null = null;
  /** The first update after a respawn throws away input pressed on the death screen. */
  private skipInput = false;
  private spawnPoint: Point = { x: 0, y: 0 };
```

- In `setupArena`, next to `this.uiOpen = false;`, add:

```ts
    this.dead = false;
    this.lastHitBy = null;
    this.skipInput = false;
    this.spawnPoint = spawn;
```

- In `update`, add this right after `if (!this.ready) return;`:

```ts
    if (this.dead) {
      this.updateLighting();
      return;
    }
```

- Then replace `const input = this.controls.read();` with:

```ts
    const input = this.controls.read();
    if (this.skipInput) {
      // Keys pressed to pick a shrine were also seen here; drop them so they do not attack or cast.
      this.skipInput = false;
      return;
    }
```

- Change the last line of `update` from `if (this.player.hp <= 0) this.onKnockedOut();` to `if (this.player.hp <= 0) this.fallDown();`.
- Change the comment on `onKnockedOut` to `/** The player fell and the view has faded out. */`.
- In `updateMonsters`, inside `if (taken > 0) {`, add `this.lastHitBy = m.def.name;`.
- Add these methods, for example after `hud()`:

```ts
  /** HP reached 0: everything stops, the player topples and the view fades; then the scene decides what follows. */
  private fallDown(): void {
    this.dead = true;
    this.prompt = '';
    for (const m of this.liveMonsters()) m.setVelocity(0, 0);
    this.player.fall();
    this.physics.world.pause();
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => { if (this.ready) this.onKnockedOut(); });
    cam.fadeOut(DEATH_FADE_MS, 4, 3, 8);
  }

  /** Open the death screen: hold still (if not already) and offer the attuned shrines, nearest first. */
  protected showDeath(cause: string | null, lootLost: boolean): void {
    if (!this.dead) {
      this.dead = true;
      for (const m of this.liveMonsters()) m.setVelocity(0, 0);
      this.player.setVelocity(0, 0);
      this.physics.world.pause();
    }
    const cam = this.cameras.main;
    const fade = cam.fadeEffect;
    // Already dark after falling here; after falling in a gate, this scene still has to fade.
    if (!(fade.direction && (fade.isRunning || fade.isComplete))) cam.fadeOut(300, 4, 3, 8);
    const choices = respawnChoices(session().core.state.world.shrines, this.shrines(), this.playerTile());
    const info: DeathInfo = { cause, lootLost, choices: choices.map(({ id, name }) => ({ id, name })) };
    this.game.events.emit('playerDied', info);
  }

  respawn(shrineId: string): void {
    if (!this.dead) return;
    const shrine = this.shrines().find((sh) => sh.id === shrineId) ?? this.shrines()[0];
    const t = shrine ? respawnTile(shrine) : this.spawnPoint;
    const s = session();
    this.player.setPosition((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);
    this.player.rise(s.time, s.core.derivedStats().maxHp);
    this.lastHitBy = null;
    this.dead = false;
    this.skipInput = true;
    this.physics.world.resume();
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.fadeIn(RESPAWN_FADE_MS, 4, 3, 8);
    if (shrine) s.note(`You wake at the ${shrine.name} shrine.`);
    s.save();
  }
```

- [ ] **Step 4: Hook up the home region (`src/scenes/WorldScene.ts`).**

- Replace `onKnockedOut` with:

```ts
  protected onKnockedOut(): void {
    this.stopActivities();
    this.showDeath(this.lastHitBy, false);
  }
```

- Delete `goHome()` (nothing else uses it).
- Replace `onReturn` with:

```ts
  /** Back from a gate: rest to full HP. After falling in it, the death screen opens here. */
  private onReturn(_sys: unknown, data?: { outcome?: GateOutcome; cause?: string | null }): void {
    this.player.setVelocity(0, 0);
    if (data?.outcome === 'GateFailed') this.showDeath(data.cause ?? null, true);
    else this.player.hp = session().core.derivedStats().maxHp;
  }
```

- [ ] **Step 5: Hook up gates (`src/scenes/DungeonScene.ts`).**

- `onKnockedOut` becomes `this.leave('GateFailed', this.lastHitBy);`.
- `leave` gets a second parameter, `private leave(how: Exit, cause: string | null = null): void`.
- Its last line becomes `this.scene.wake('world', { outcome: how, cause });`.

- [ ] **Step 6: Add the death panel to `src/scenes/UIScene.ts`.**

- Import `type DeathInfo` from runtime.
- `type Panel = 'none' | 'system' | 'anvil' | 'map' | 'death';`
- Fields:

```ts
  private death: DeathInfo | null = null;
  private deathPick = 0;
```

- In `create()`, reset both fields (`this.death = null; this.deathPick = 0;`) next to the other resets.
- Replace the `openAnvil` listener lines (the `this.game.events.on('openAnvil', ...)` line and the `this.events.once('shutdown', ...)` line) with:

```ts
    const onDied = (info: DeathInfo) => this.openDeath(info);
    this.game.events.on('openAnvil', openAnvil);
    this.game.events.on('playerDied', onDied);
    this.events.once('shutdown', () => {
      this.game.events.off('openAnvil', openAnvil);
      this.game.events.off('playerDied', onDied);
    });

    // The death screen: 1-9 picks a shrine; arrows or W/S move; Enter, Space or E wakes there.
    ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE']
      .forEach((k, i) => kb.addKey(k).on('down', () => this.chooseShrine(i)));
    for (const k of ['UP', 'W']) kb.addKey(k).on('down', () => this.moveDeathPick(-1));
    for (const k of ['DOWN', 'S']) kb.addKey(k).on('down', () => this.moveDeathPick(1));
    for (const k of ['ENTER', 'SPACE', 'E']) kb.addKey(k).on('down', () => this.chooseShrine(this.deathPick));
```

- In `update()`, change `if (this.panel !== 'none') this.toggle(this.panel);` (the one under "Moving between home and a gate closes any open panel") to `if (this.panel !== 'none' && this.panel !== 'death') this.toggle(this.panel);`.
- Change `this.logText.setVisible(this.panel !== 'map');` to `this.logText.setVisible(this.panel !== 'map' && this.panel !== 'death');`.
- At the top of `toggle(p)`, add `if (this.panel === 'death') return; // only choosing a shrine leaves the death screen`.
- In `drawPanel()`, after `if (this.panel === 'none') return;`, add:

```ts
    if (this.panel === 'death') {
      this.drawDeath();
      return;
    }
```

- Add the methods:

```ts
  private openDeath(info: DeathInfo): void {
    this.death = info;
    this.deathPick = 0;
    this.panel = 'death';
    this.selectedTome = null;
    for (const c of this.pads) if (c.input) c.input.enabled = false;
    const play = playScene();
    if (play) play.uiOpen = true;
    this.drawPanel();
  }

  private moveDeathPick(dir: number): void {
    if (this.panel !== 'death' || !this.death) return;
    const n = Math.max(1, this.death.choices.length);
    this.deathPick = (this.deathPick + dir + n) % n;
    this.drawPanel();
  }

  private chooseShrine(i: number): void {
    if (this.panel !== 'death' || !this.death) return;
    const choice = this.death.choices[i];
    if (!choice && i > 0) return; // that number is not on the list
    this.death = null;
    this.panel = 'none';
    for (const c of this.pads) if (c.input) c.input.enabled = true;
    const play = playScene();
    if (play) {
      play.uiOpen = false;
      play.respawn(choice?.id ?? '');
    }
    this.drawPanel();
  }

  /** YOU DIED, what did it, and the shrines to wake at. Only a choice closes it. */
  private drawDeath(): void {
    const info = this.death;
    if (!info) return;
    // Covers the screen and swallows taps meant for what is underneath.
    this.panelLayer.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x05040a, 0.82).setOrigin(0).setInteractive());
    this.panelLayer.add(this.add.text(VIEW_W / 2, 50, 'YOU DIED', { ...FONT, fontSize: '24px', color: '#d04040' }).setOrigin(0.5));
    const lines = [info.cause ? `Defeated by ${info.cause}.` : 'You fell.'];
    if (info.lootLost) lines.push("The gate's loot is lost.");
    this.panelLayer.add(this.add.text(VIEW_W / 2, 74, lines.join('\n'), { ...FONT, color: '#c8b8b8', align: 'center' }).setOrigin(0.5, 0));
    this.panelLayer.add(this.add.text(VIEW_W / 2, 108, 'Wake at a shrine', { ...FONT, color: '#7fd0ff' }).setOrigin(0.5, 0));
    const choices = info.choices.length > 0 ? info.choices : [{ id: '', name: 'Wake up' }];
    choices.slice(0, 9).forEach((c, i) => {
      const sel = i === this.deathPick;
      const nearest = i === 0 && choices.length > 1 ? '  (nearest)' : '';
      const t = this.add.text(VIEW_W / 2 - 70, 124 + i * 14, `${sel ? '>' : ' '} [${i + 1}] ${c.name}${nearest}`,
        { ...FONT, fontSize: '10px', color: sel ? '#ffe08a' : '#e8f5e0' })
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.chooseShrine(i));
      this.panelLayer.add(t);
    });
    const hint = touch.active ? 'Tap a shrine.' : 'Press 1-9, or the arrows and Enter.';
    this.panelLayer.add(this.add.text(VIEW_W / 2, VIEW_H - 28, hint, { ...FONT, color: '#8a9aa8' }).setOrigin(0.5));
  }
```

- [ ] **Step 7: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`. All must pass.

- [ ] **Step 8: Commit.**

Commit with the message `feat(game): YOU DIED screen with a choice of shrine to wake at` plus the trailer.

---

### Task 6: Browser test and README

**Files:**
- Modify: `e2e/smoke.spec.ts`, `README.md`

- [ ] **Step 1: Extend the browser test.**

In `e2e/smoke.spec.ts`, check zoom right after `await page.locator('canvas').click();`:

```ts
  // The world camera starts at 1.5x; - and = step it.
  const zoom = () => inWorld(page, 'w.cameras.main.zoom');
  await expect.poll(zoom).toBe(1.5);
  await page.keyboard.press('Minus');
  await expect.poll(zoom).toBe(1);
  await page.keyboard.press('Equal');
  await page.keyboard.press('Equal');
  await expect.poll(zoom).toBe(2);
  await page.keyboard.press('Minus');
  await expect.poll(zoom).toBe(1.5);
```

Before the final `expect(failed)` / `expect(errors)` lines, add the death and shrine checks:

```ts
  // Falling in the gate: the gate is lost, the death screen opens at home, and 1 wakes the player at the home shrine.
  await page.evaluate(() => { (globalThis as any).ascentGame.scene.getScene('dungeon').player.hp = 0; });
  await page.waitForFunction(() => {
    const g = (globalThis as any).ascentGame;
    return g.scene.isActive('world') && g.scene.getScene('world').dead === true;
  }, undefined, { timeout: 5000 });
  const gateAfter = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.world.activeGate;
  }, RUNTIME);
  expect(gateAfter).toBeNull();
  await page.keyboard.press('1');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.getScene('world').dead === false);
  expect(await inWorld(page, '[w.playerTile().x, w.playerTile().y, w.uiOpen, w.player.hp > 0]')).toEqual([11, 30, false, true]);

  // Walk up to the Riverside shrine and attune with E.
  await page.evaluate(() => { (globalThis as any).ascentGame.scene.getScene('world').player.setPosition(28.5 * 16, 15.5 * 16); });
  await page.waitForTimeout(150);
  await page.keyboard.down('e');
  await page.waitForTimeout(120);
  await page.keyboard.up('e');
  await expect.poll(() => page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.world.shrines as string[];
  }, RUNTIME)).toContain('home:riverside');
```

- [ ] **Step 2: Update the README.**

In `README.md`, under "Graphics and map", add these two bullets after the **Map.** bullet:

```md
- **Zoom.** The world is drawn at 1.5× by default. The mouse wheel or **+** / **−** switches between 1×, 1.5× and 2×; the HUD and panels never zoom. The choice is kept in this browser.
- **Dying and shrines.** At 0 HP the screen fades and **YOU DIED** names what beat you. Pick an attuned shrine to wake beside it with full HP and 2 seconds of safety. Press **E** at a waystone to attune to it: the home region has Home (attuned from the start), Riverside and Cave Mouth, and future towns and villages add their own. Dying costs nothing extra; falling in a gate still loses that gate's loot.
```

- [ ] **Step 3: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`. All must pass.

- [ ] **Step 4: Commit.**

Commit with the message `test(game): smoke test covers zoom, dying in a gate, respawning and attuning; README` plus the trailer.
