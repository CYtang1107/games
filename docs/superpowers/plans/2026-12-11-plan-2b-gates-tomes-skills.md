# Ascent — Plan 2B: Gates, Tomes, Skills and Save Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the first version's game layer:
- gates open each in-game day and lead into seeded dungeons with a boss;
- skills can be cast from hotkeys 1–4;
- the anvil applies, combines and salvages tomes, and sells tomes for Essence;
- save data can be exported and imported;
- a browser smoke test plays the first minute.

**Architecture:**
- **ArenaScene.** Everything the home region and a dungeon share (tilemap, player, monsters, melee, dodge, gear effects, skill casting, HUD data) moves into an abstract `ArenaScene`. `WorldScene` and the new `DungeonScene` extend it.
- **Pure, tested modules.** New game-layer logic that can be pure gets its own tested module:
  - `skillCast.ts`: skill shapes, damage, cooldowns;
  - `dungeonMap.ts`: rooms to tiles;
  - Session day clock: the in-game day and the trial gate.
- **The one core change.** Save import gets deeper validation. This is the only change to `src/core` in this plan, and it is test-first.

**Tech Stack:** Phaser 3.90.0, Vite 8, TypeScript 7, Vitest 5, @playwright/test 1.66.0 driving the installed Microsoft Edge (no browser download). Node 25.7.

---

## Conventions (read first)

- **Where to work.** All work happens in `game/` on branch `claude/ascent-plan-2`. Run every `npm`/`npx` command from `game/`. Never touch the Flask app at the repo root.
- **Commits.** End every commit message with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **`.impeccable/` and `.claude/`** at the repo root are untracked. Leave them alone and never commit them.
- **Rules core.** `src/core` and `src/data` are finished. **The only allowed core change is Task 1** (`src/core/save.ts` validation). If anything else seems to need a core change, stop and report it.
- **Test-first** for every pure module. Write the test, run it and see it FAIL, implement, then see it pass.
- **Phaser code has no unit tests.** It is checked by `npm run build` (which type-checks), by the Playwright smoke test (Task 10), and by playing. If you cannot play it, say so. Never claim visual behaviour you did not see.
- **Dev-only hook.** `src/main.ts` sets `globalThis.ascentGame` in dev builds only. The smoke test and play-tests use it.
- **Scene registration order matters.** Phaser draws scenes in the order they are registered, so the UI scene must come last: `[BootScene, WorldScene, DungeonScene, UIScene]`.
- **Reused scene instances.** Phaser reuses a scene instance each time it starts. Reset per-run fields in `init()`/`create()`, never only in field initialisers.

## File map

| File | Change |
|---|---|
| `src/core/save.ts` | deeper `validateState` checks (Task 1) |
| `src/game/skillCast.ts` | new: `castPlan`, `Cooldowns`, `distToSegment`, `skillShort` |
| `src/world/map.ts` | `Grid` type; the lookups accept any grid |
| `src/world/dungeonMap.ts` | new: `buildDungeonMap` (rooms to tiles, spots for monsters and ore) |
| `src/game/combat.ts` | `stepBrain` takes an optional reach |
| `src/game/tuning.ts` | `DAY_MS` |
| `src/game/session.ts` | day clock, `setGateSpawns`, `newDay`, trial-gate day, `saveStore` |
| `src/game/runtime.ts` | `HudState`, `PlayScene`, `setPlayScene` / `playScene` |
| `src/game/noticeText.ts` | export `affixName`, `tomeLabel` |
| `src/game/saveDialog.ts` | new: DOM dialog for export and import |
| `src/game/touch.ts` | `skillPressed` |
| `src/scenes/restart.ts` | new: `restartWith` (swap in a loaded save) |
| `src/scenes/controls.ts` | keys 1–4 |
| `src/scenes/textures.ts` | boar, imp, slime king, warden, gates, portals, trap |
| `src/entities/Monster.ts` | texture per monster, scale, slow |
| `src/entities/Player.ts` | `grantInvuln` |
| `src/scenes/ArenaScene.ts` | new: shared play scene |
| `src/scenes/WorldScene.ts` | rewritten on `ArenaScene`, plus gates |
| `src/scenes/DungeonScene.ts` | new |
| `src/scenes/BootScene.ts` | save listeners use the current session |
| `src/scenes/UIScene.ts` | rewritten: hotkey bar, boss bar, day, skill hotkeys, anvil tabs, Save data |
| `src/main.ts` | register `DungeonScene` |
| `playwright.config.ts`, `e2e/smoke.spec.ts` | new |

---

### Task 1: Deeper save validation (core)

Hand-edited imports that delete fields used to pass validation and then crash later. This task makes them fail with a clear reason.

**Files:**
- Modify: `game/src/core/save.ts`
- Test: `game/tests/core/save.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `game/tests/core/save.test.ts`:
```ts
describe('deeper import checks', () => {
  const played = () => {
    const core = GameCore.newGame(21);
    for (let i = 0; i < 30; i++) core.handle({ type: 'FishCaught', waitMs: 9000 });
    core.advanceDay(['sp1', 'sp2', 'sp3']);
    const gate = core.state.world.gates[0]!;
    core.handle({ type: 'GateEntered', gateId: gate.id });
    for (let i = 0; i < 40; i++) core.handle({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 5000 });
    return core.snapshot();
  };
  const imp = (s: unknown) => importSave(JSON.stringify(s));

  it('accepts a played game saved inside a gate', () => {
    const r = imp(played());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.notices).toEqual([]);
  });

  it('rejects a missing or broken equipped record', () => {
    const s: any = played();
    delete s.equipped;
    expect(imp(s).ok).toBe(false);
    const t: any = played();
    t.equipped.weapon = 7;
    expect(imp(t).ok).toBe(false);
  });

  it('rejects broken materials', () => {
    const s: any = played();
    delete s.inventory.materials;
    expect(imp(s).ok).toBe(false);
    const t: any = played();
    t.inventory.materials.copper = -1;
    expect(imp(t).ok).toBe(false);
  });

  it('rejects broken skills', () => {
    const s: any = played();
    s.skills.push({ id: 's999', name: 'X', source: 'generated', action: 'Fly', element: 'none', modifier: null, uses: 0, level: 1 });
    expect(imp(s).ok).toBe(false);
    const t: any = played();
    t.skills.push({ id: 's998', name: 'Y', source: 'generated', action: 'Strike', element: 'none', modifier: null, level: 1 });
    expect(imp(t).ok).toBe(false);
  });

  it('rejects broken gates, tomes and gear', () => {
    const a: any = played();
    a.world.gates[0].rank = 'Q';
    expect(imp(a).ok).toBe(false);
    const b: any = played();
    b.inventory.tomes.push({ id: 't999', affixId: 'keen', tier: 4 });
    expect(imp(b).ok).toBe(false);
    const c: any = played();
    c.inventory.gear.push({ id: 'g999', baseId: 'copper_sword', name: 'Copper Sword', slot: 'hat', rarity: 'common', affixes: [] });
    expect(imp(c).ok).toBe(false);
  });

  it('rejects gate loot gear without an affix list', () => {
    const s: any = played();
    s.world.activeGate.loot.gear.push({ id: 'g997', baseId: 'copper_sword', name: 'Copper Sword', slot: 'weapon', rarity: 'common' });
    expect(imp(s).ok).toBe(false);
  });

  it('repairs a missing unique-skill record with a warning, but rejects a missing unique table', () => {
    const s: any = played();
    delete s.unique.untouched;
    const r = imp(s);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.unique.untouched).toEqual({ counters: {}, hintsShown: 0, unlocked: false });
      expect(r.notices.some((n) => n.type === 'warning')).toBe(true);
    }
    const t: any = played();
    delete t.unique;
    expect(imp(t).ok).toBe(false);
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run `npx vitest run tests/core/save.test.ts`.
Expected: the new "rejects …" tests and the "repairs a missing unique-skill record" test FAIL, because `importSave` returns ok for these. "accepts a played game saved inside a gate" passes.

If that "accepts" test also fails, the played game itself is not valid under the current rules. Stop and report it.

- [ ] **Step 3: Add the checks to `game/src/core/save.ts`**

Add the imports `RARITIES` and `type Gear, type Tome` to the existing `./types` import.

Add these helpers just above `validateState`:
```ts
const isStr = (x: unknown): x is string => typeof x === 'string';
const isTier = (x: unknown): boolean => x === 1 || x === 2 || x === 3;
const SLOTS: readonly string[] = ['weapon', 'armor', 'tool'];
const ACTIONS: readonly string[] = ['Strike', 'Dash', 'Burst', 'Aura', 'Trap'];
const ELEMENTS: readonly string[] = ['Frost', 'Stone', 'Tide', 'Shadow', 'none'];
const MODIFIERS: readonly (string | null)[] = ['Chain', 'Lingering', 'Piercing', 'Quick', null];

function checkGearList(errors: string[], label: string, list: Gear[]): void {
  for (const g of list) {
    if (!isStr(g.baseId) || !isStr(g.name) || !SLOTS.includes(g.slot) || !(RARITIES as readonly string[]).includes(g.rarity)) {
      errors.push(`${label} ${g.id} is invalid.`);
    } else if (!Array.isArray(g.affixes) || g.affixes.some((r) => !isObj(r) || !isStr(r.affixId) || !isTier(r.tier))) {
      errors.push(`${label} ${g.id} has invalid affixes.`);
    }
  }
}

function checkTomeList(errors: string[], label: string, list: Tome[]): void {
  for (const t of list) if (!isStr(t.affixId) || !isTier(t.tier)) errors.push(`${label} ${t.id} is invalid.`);
}

function checkMaterials(errors: string[], label: string, m: unknown): void {
  if (!isObj(m)) {
    errors.push(`${label} is missing.`);
    return;
  }
  for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
    if (!isCount(v)) errors.push(`${label}.${k} is not a valid amount.`);
  }
}

/** Shapes that the first validation pass does not cover. Adds errors; repairs missing unique-skill records. */
function checkShapes(errors: string[], warnings: string[], s: GameState, data: GameData): void {
  checkGearList(errors, 'Gear', s.inventory.gear);
  checkTomeList(errors, 'Tome', s.inventory.tomes);
  checkMaterials(errors, 'inventory.materials', s.inventory.materials);

  for (const k of s.skills) {
    if (!isStr(k.name) || (k.source !== 'generated' && k.source !== 'unique') || !ACTIONS.includes(k.action)
      || !ELEMENTS.includes(k.element) || !MODIFIERS.includes(k.modifier) || !isCount(k.uses)
      || !isNum(k.level) || k.level < 1) {
      errors.push(`Skill ${k.id} is invalid.`);
    }
  }
  for (const g of s.world.gates) {
    if (!(RANKS as readonly string[]).includes(g.rank) || !isNum(g.seed) || !isStr(g.spawnPointId) || typeof g.trial !== 'boolean') {
      errors.push(`Gate ${g.id} is invalid.`);
    }
  }

  if (!isObj(s.equipped)) errors.push('equipped is missing.');
  else {
    for (const slot of SLOTS) {
      const v = (s.equipped as Record<string, unknown>)[slot];
      if (v !== null && !isStr(v)) errors.push(`equipped.${slot} is invalid.`);
    }
  }

  const gate = s.world.activeGate;
  if (gate) {
    if (!isStr(gate.gateId) || !isCount(gate.pityAtEntry)) errors.push('world.activeGate is invalid.');
    checkGearList(errors, 'Gate loot gear', gate.loot.gear);
    checkTomeList(errors, 'Gate loot tome', gate.loot.tomes);
    checkMaterials(errors, 'activeGate.loot.materials', gate.loot.materials);
  }

  if (!isObj(s.unique)) {
    errors.push('unique is missing.');
    return;
  }
  for (const def of data.uniqueSkills) {
    const u = s.unique[def.id];
    if (u === undefined) {
      s.unique[def.id] = { counters: {}, hintsShown: 0, unlocked: false };
      warnings.push(`Added missing progress for ${def.name}.`);
    } else if (!isObj(u) || !isObj(u.counters) || !isNum(u.hintsShown) || typeof u.unlocked !== 'boolean') {
      errors.push(`unique.${def.id} is invalid.`);
    }
  }
}
```

Inside `validateState`, replace this block:
```ts
    for (const g of s.inventory.gear) {
      if (!Array.isArray(g.affixes) || g.affixes.some((r) => !isObj(r))) errors.push(`Gear ${g.id} has invalid affixes.`);
    }
```
with:
```ts
    checkShapes(errors, warnings, s, data);
```
This is safe because, by this point, every list (including the active gate's loot) has already passed `checkEntries`; otherwise the function has returned.
Then replace the equipped repair line:
```ts
    const equipped = (isObj(s.equipped) ? s.equipped : {}) as Record<string, string | null>;
```
with:
```ts
    const equipped = s.equipped as Record<string, string | null>;
```
This is safe because `checkShapes` has already rejected a missing `equipped`.

- [ ] **Step 4: Run the tests and see them pass**

Run `npx vitest run tests/core/save.test.ts`. Expected: PASS.

Then run `npm test`. Expected: every test passes. The simulation tests confirm that games written by the game itself still load.

- [ ] **Step 5: Commit**

```bash
git add src/core/save.ts tests/core/save.test.ts
git commit -m "fix(core): reject hand-edited saves with missing or malformed fields"
```

---

### Task 2: Skill casting rules

**Files:**
- Create: `game/src/game/skillCast.ts`
- Test: `game/tests/game/skillCast.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import type { Skill } from '../../src/core/types';
import { castPlan, Cooldowns, distToSegment, skillShort } from '../../src/game/skillCast';

const skill = (over: Partial<Skill>): Skill => ({
  id: 's1', name: 'Strike', source: 'generated', action: 'Strike', element: 'none', modifier: null, uses: 0, level: 1, ...over,
});

describe('castPlan', () => {
  it('turns each action into a shape with base numbers', () => {
    expect(castPlan(skill({}), 20)).toMatchObject({ shape: 'arc', damage: 30, radius: 20, reach: 18, durationMs: 0, cooldownMs: 4000 });
    expect(castPlan(skill({ action: 'Dash' }), 20)).toMatchObject({ shape: 'line', damage: 20, reach: 80 });
    expect(castPlan(skill({ action: 'Burst' }), 20)).toMatchObject({ shape: 'circle', damage: 40, radius: 48 });
    expect(castPlan(skill({ action: 'Aura' }), 20)).toMatchObject({ shape: 'aura', damage: 8, radius: 40, durationMs: 5000 });
    expect(castPlan(skill({ action: 'Trap' }), 20)).toMatchObject({ shape: 'trap', damage: 35, radius: 14, durationMs: 15000 });
  });

  it('applies elements and modifiers', () => {
    expect(castPlan(skill({ element: 'Stone' }), 20).damage).toBe(38);
    expect(castPlan(skill({ element: 'Frost' }), 20).slowMs).toBe(2000);
    expect(castPlan(skill({ element: 'Tide' }), 20).knockback).toBe(10);
    expect(castPlan(skill({ element: 'Shadow' }), 20).unawareBonus).toBe(1.5);
    expect(castPlan(skill({ modifier: 'Chain' }), 20).chain).toBe(true);
    expect(castPlan(skill({ modifier: 'Quick' }), 20).cooldownMs).toBe(3000);
    expect(castPlan(skill({ action: 'Aura', modifier: 'Lingering' }), 20).durationMs).toBe(10000);
    expect(castPlan(skill({ modifier: 'Piercing' }), 20)).toMatchObject({ radius: 26, reach: 23 });
  });

  it('gets stronger with skill level', () => {
    expect(castPlan(skill({ level: 3 }), 20).damage).toBeGreaterThan(castPlan(skill({ level: 1 }), 20).damage);
  });
});

describe('Cooldowns', () => {
  it('tracks when each skill is ready again', () => {
    const c = new Cooldowns();
    expect(c.ready('a', 0)).toBe(true);
    c.start('a', 1000, 4000);
    expect(c.ready('a', 4999)).toBe(false);
    expect(c.remaining('a', 3000)).toBe(2000);
    expect(c.ready('a', 5000)).toBe(true);
    expect(c.remaining('b', 0)).toBe(0);
  });
});

describe('distToSegment', () => {
  it('measures the distance from a point to a line segment', () => {
    expect(distToSegment(5, 3, 0, 0, 10, 0)).toBe(3);
    expect(distToSegment(-4, 3, 0, 0, 10, 0)).toBe(5);
    expect(distToSegment(2, 2, 1, 1, 1, 1)).toBeCloseTo(Math.SQRT2);
  });
});

describe('skillShort', () => {
  it('makes a short hotkey label from the skill name', () => {
    expect(skillShort('Lingering Tide Burst')).toBe('LTB');
    expect(skillShort('Untouched')).toBe('Unt');
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run `npx vitest run tests/game/skillCast.test.ts`.
Expected: FAIL, because the module cannot be found.

- [ ] **Step 3: Create `game/src/game/skillCast.ts`**

```ts
import { skillStats } from '../core/skills/stats';
import type { Skill, SkillAction } from '../core/types';

export type CastShape = 'arc' | 'line' | 'circle' | 'aura' | 'trap';

/** What a cast does, in pixels and milliseconds. The scene turns it into hits. */
export interface CastPlan {
  shape: CastShape;
  /** Damage per hit (per tick for an aura). */
  damage: number;
  /** Arc, circle and aura radius; line half-width; trap trigger radius. */
  radius: number;
  /** Arc centre distance, dash length, or how far ahead a trap is placed. */
  reach: number;
  /** How long an aura or trap lasts; 0 for instant shapes. */
  durationMs: number;
  /** Frost: how long hit monsters are slowed. */
  slowMs: number;
  /** Tide: extra knockback in px. */
  knockback: number;
  /** Shadow: damage multiplier against monsters that had not noticed the player. */
  unawareBonus: number;
  /** Chain: also hits the nearest other monster for half damage. */
  chain: boolean;
  cooldownMs: number;
}

const SHAPE: Record<SkillAction, { shape: CastShape; radius: number; reach: number; durationMs: number }> = {
  Strike: { shape: 'arc', radius: 20, reach: 18, durationMs: 0 },
  Dash: { shape: 'line', radius: 12, reach: 80, durationMs: 0 },
  Burst: { shape: 'circle', radius: 48, reach: 0, durationMs: 0 },
  Aura: { shape: 'aura', radius: 40, reach: 0, durationMs: 5000 },
  Trap: { shape: 'trap', radius: 14, reach: 16, durationMs: 15000 },
};

export function castPlan(skill: Skill, attack: number): CastPlan {
  const { power, cooldownMs } = skillStats(skill);
  const base = SHAPE[skill.action];
  let { radius, reach, durationMs } = base;
  // Auras tick every second, so they use skill power alone; other shapes add half the player's attack.
  let damage = base.shape === 'aura' ? power : power + Math.round(attack * 0.5);
  if (skill.element === 'Stone') damage = Math.round(damage * 1.25);
  if (skill.modifier === 'Piercing') {
    radius = Math.round(radius * 1.3);
    reach = Math.round(reach * 1.3);
  }
  if (skill.modifier === 'Lingering') durationMs *= 2;
  return {
    shape: base.shape, damage, radius, reach, durationMs,
    slowMs: skill.element === 'Frost' ? 2000 : 0,
    knockback: skill.element === 'Tide' ? 10 : 0,
    unawareBonus: skill.element === 'Shadow' ? 1.5 : 1,
    chain: skill.modifier === 'Chain',
    cooldownMs,
  };
}

/** When each skill can be cast again, in game time. */
export class Cooldowns {
  private readyAt = new Map<string, number>();

  ready(id: string, now: number): boolean {
    return (this.readyAt.get(id) ?? 0) <= now;
  }

  start(id: string, now: number, ms: number): void {
    this.readyAt.set(id, now + ms);
  }

  remaining(id: string, now: number): number {
    return Math.max(0, (this.readyAt.get(id) ?? 0) - now);
  }
}

/** Distance from point (px, py) to the segment from (ax, ay) to (bx, by). */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Initials of a multi-word name ("Lingering Tide Burst" → "LTB"), or the first three letters of one word. */
export function skillShort(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return words.length > 1 ? words.map((w) => w[0]!.toUpperCase()).join('').slice(0, 3) : name.slice(0, 3);
}
```

- [ ] **Step 4: Run the test and see it pass**

Run `npx vitest run tests/game/skillCast.test.ts`. Expected: PASS (7 tests).

If a damage number differs, read `src/core/skills/stats.ts` and `src/data/skillParts.ts` (Strike power 20, Dash 10, Burst 30, Aura 8, Trap 25 at level 1). Report the difference; do not change the core.

- [ ] **Step 5: Commit**

```bash
git add src/game/skillCast.ts tests/game/skillCast.test.ts
git commit -m "feat(game): add skill cast shapes, cooldowns and labels"
```

---

### Task 3: Dungeon map and monster reach

**Files:**
- Modify: `game/src/world/map.ts`, `game/src/game/combat.ts`
- Create: `game/src/world/dungeonMap.ts`
- Test: `game/tests/world/dungeonMap.test.ts`, `game/tests/game/combat.test.ts`

- [ ] **Step 1: Write the failing tests**

`game/tests/world/dungeonMap.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { generateDungeon } from '../../src/core/gates/dungeon';
import { DATA } from '../../src/data';
import { buildDungeonMap } from '../../src/world/dungeonMap';
import { reachable, tileAt } from '../../src/world/map';

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

describe('buildDungeonMap', () => {
  it('is the same for the same dungeon', () => {
    const d = generateDungeon(77, 'E', DATA.monsters);
    expect(buildDungeonMap(d)).toEqual(buildDungeonMap(d));
  });

  it('connects every room, monster and ore node to the entrance, for many seeds', () => {
    for (const rank of ['E', 'D'] as const) {
      for (let seed = 1; seed <= 60; seed++) {
        const d = generateDungeon(seed, rank, DATA.monsters);
        const m = buildDungeonMap(d);
        const r = reachable(m, m.entrance);
        expect(m.rooms).toHaveLength(d.rooms.length);
        expect(r[m.boss.y]![m.boss.x]).toBe(true);
        for (const room of m.rooms) {
          const src = d.rooms[room.id]!;
          expect(r[room.center.y]![room.center.x]).toBe(true);
          expect(room.monsterSpots).toHaveLength(src.monsterIds.length);
          for (const p of room.monsterSpots) {
            expect(tileAt(m, p.x, p.y)).toBe('cave');
            expect(r[p.y]![p.x]).toBe(true);
          }
          expect(room.oreSpots).toHaveLength(src.oreNodes);
          for (const p of room.oreSpots) {
            expect(tileAt(m, p.x, p.y)).toBe('ore');
            expect(STEPS.some(([dx, dy]) => r[p.y + dy!]?.[p.x + dx!])).toBe(true);
          }
        }
      }
    }
  });

  it('puts a free floor tile three rows above the entrance for the home portal', () => {
    const m = buildDungeonMap(generateDungeon(5, 'E', DATA.monsters));
    expect(tileAt(m, m.entrance.x, m.entrance.y - 3)).toBe('cave');
  });
});
```

Add to `game/tests/game/combat.test.ts`, inside `describe('stepBrain', ...)`:
```ts
  it('uses a longer reach for big monsters', () => {
    const b = newBrain();
    stepBrain(b, 35, 16, 40);                // idle -> alert
    stepBrain(b, 35, REACT_MS, 40);          // alert -> chase
    stepBrain(b, 35, 16, 40);                // chase -> telegraph at 35 px
    expect(b.state).toBe('telegraph');
  });
```
Add `REACT_MS` to the test's `../../src/game/tuning` import if it is not already imported.

- [ ] **Step 2: Run them and see them fail**

Run `npx vitest run tests/world/dungeonMap.test.ts tests/game/combat.test.ts`.
Expected:
- `dungeonMap` FAILS, because the module cannot be found.
- The new combat test FAILS, because the state stays `chase` (reach is still 20).

- [ ] **Step 3: Let the map lookups accept any grid (`game/src/world/map.ts`)**

Add after the `WorldMap` interface:
```ts
/** Anything with tiles: the home map or a dungeon map. */
export type Grid = Pick<WorldMap, 'width' | 'height' | 'tiles'>;
```
Change the first parameter of `tileAt`, `isSolid`, `touches` and `reachable` from `m: WorldMap` to `m: Grid`. The function bodies stay the same.

- [ ] **Step 4: Give `stepBrain` an optional reach (`game/src/game/combat.ts`)**

Change the signature to:
```ts
export function stepBrain(b: Brain, distToPlayer: number, dtMs: number, reach = MONSTER_REACH): { strikes: boolean } {
```
In the `'chase'` case, replace `distToPlayer <= MONSTER_REACH` with `distToPlayer <= reach`.

- [ ] **Step 5: Create `game/src/world/dungeonMap.ts`**

```ts
import type { Dungeon } from '../core/gates/dungeon';
import type { Point, TileKind } from './map';

/** Each room fills one cell of CELL_W × CELL_H tiles: a rock border around a cave floor. */
export const CELL_W = 16;
export const CELL_H = 12;

export interface DungeonRoomLayout {
  id: number;
  kind: 'entrance' | 'normal' | 'boss';
  center: Point;
  /** One tile per monster, in the order of the room's monsterIds. */
  monsterSpots: Point[];
  /** Tiles that hold an ore node. */
  oreSpots: Point[];
}

export interface DungeonMap {
  width: number;
  height: number;
  tiles: TileKind[][];
  rooms: DungeonRoomLayout[];
  entrance: Point;
  boss: Point;
}

const MONSTER_OFFSETS: readonly [number, number][] = [[-4, -2], [4, 2], [4, -2], [-4, 2]];
const ORE_OFFSETS: readonly [number, number][] = [[-6, -4], [6, 4]];

export function buildDungeonMap(d: Dungeon): DungeonMap {
  const minX = Math.min(...d.rooms.map((r) => r.x));
  const minY = Math.min(...d.rooms.map((r) => r.y));
  const maxX = Math.max(...d.rooms.map((r) => r.x));
  const maxY = Math.max(...d.rooms.map((r) => r.y));
  const width = (maxX - minX + 1) * CELL_W;
  const height = (maxY - minY + 1) * CELL_H;
  const tiles: TileKind[][] = Array.from({ length: height }, () => Array.from({ length: width }, (): TileKind => 'rock'));

  const centers = d.rooms.map((r) => ({ x: (r.x - minX) * CELL_W + CELL_W / 2, y: (r.y - minY) * CELL_H + CELL_H / 2 }));

  // Floors.
  d.rooms.forEach((r) => {
    const ox = (r.x - minX) * CELL_W;
    const oy = (r.y - minY) * CELL_H;
    for (let y = oy + 1; y < oy + CELL_H - 1; y++) for (let x = ox + 1; x < ox + CELL_W - 1; x++) tiles[y]![x] = 'cave';
  });

  // Three-tile-wide doors between neighbouring rooms, cut along the line between their centres.
  for (const r of d.rooms) {
    for (const n of r.neighbors) {
      if (n < r.id) continue;
      const a = centers[r.id]!;
      const b = centers[n]!;
      if (a.y === b.y) {
        for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) for (let dy = -1; dy <= 1; dy++) tiles[a.y + dy]![x] = 'cave';
      } else {
        for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let dx = -1; dx <= 1; dx++) tiles[y]![a.x + dx] = 'cave';
      }
    }
  }

  const rooms: DungeonRoomLayout[] = d.rooms.map((r) => {
    const c = centers[r.id]!;
    const monsterSpots = r.kind === 'boss'
      ? r.monsterIds.map(() => ({ ...c }))
      : r.monsterIds.map((_, i) => {
        const [dx, dy] = MONSTER_OFFSETS[i % MONSTER_OFFSETS.length]!;
        return { x: c.x + dx, y: c.y + dy };
      });
    const oreSpots = ORE_OFFSETS.slice(0, r.oreNodes).map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }));
    for (const p of oreSpots) tiles[p.y]![p.x] = 'ore';
    return { id: r.id, kind: r.kind, center: { ...c }, monsterSpots, oreSpots };
  });

  return { width, height, tiles, rooms, entrance: { ...centers[d.entranceId]! }, boss: { ...centers[d.bossId]! } };
}
```

- [ ] **Step 6: Run the tests and see them pass**

Run `npx vitest run tests/world tests/game/combat.test.ts`.
Expected: PASS.

If an ore offset lands on a door or a room has more than 2 ore nodes, the test says so. Report it; do not weaken the test.

- [ ] **Step 7: Commit**

```bash
git add src/world src/game/combat.ts tests/world tests/game/combat.test.ts
git commit -m "feat(world): lay out gate dungeons as tile maps; let big monsters reach further"
```

---

### Task 4: The in-game day and gates in the Session

An in-game day lasts 20 real minutes of play. When a day ends, `GameCore.advanceDay` replaces the day's ordinary gates.

- A fresh game opens its first gates as soon as the home map is known.
- Reaching the level for the next rank starts a new day at once, so the trial gate appears.
- Days only pass outside gates.

**Files:**
- Modify: `game/src/game/tuning.ts`, `game/src/game/session.ts`
- Test: `game/tests/game/session.test.ts`

- [ ] **Step 1: Write the failing tests**

Add the imports `import { ok } from '../../src/core/notices';` and `DAY_MS` (from `../../src/game/tuning`), then append:
```ts
describe('Session days and gates', () => {
  const spawns = ['gate_spawn1', 'gate_spawn2', 'gate_spawn3'];

  it('opens the first gates once the map is known, and saves', () => {
    const store = memoryStore();
    const s = new Session(GameCore.newGame(3), store);
    s.setGateSpawns(spawns);
    expect(s.core.state.world.gates.length).toBeGreaterThan(0);
    expect(s.drain().some((n) => n.type === 'gateOpened')).toBe(true);
    expect(store.getItem(SAVE_KEYS.latest)).not.toBeNull();
  });

  it('does not reroll gates that are already open', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const ids = s.core.state.world.gates.map((g) => g.id);
    s.setGateSpawns(spawns);
    expect(s.core.state.world.gates.map((g) => g.id)).toEqual(ids);
  });

  it('starts a new day after DAY_MS of play outside gates', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const day = s.core.state.world.day;
    s.update(DAY_MS - 1);
    expect(s.core.state.world.day).toBe(day);
    s.update(1);
    expect(s.core.state.world.day).toBe(day + 1);
    expect(s.nextDayInMs).toBe(DAY_MS);
  });

  it('does not count time spent inside a gate', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const day = s.core.state.world.day;
    s.send({ type: 'GateEntered', gateId: s.core.state.world.gates[0]!.id });
    s.update(DAY_MS * 2);
    expect(s.core.state.world.day).toBe(day);
  });

  it('starts a new day when a trial becomes available', () => {
    const s = new Session(GameCore.newGame(3), memoryStore());
    s.setGateSpawns(spawns);
    const day = s.core.state.world.day;
    s.run(ok(undefined, [{ type: 'trialAvailable', rank: 'D' }]));
    s.update(16);
    expect(s.core.state.world.day).toBe(day + 1);
  });

  it('exposes its save store', () => {
    const store = memoryStore();
    expect(new Session(GameCore.newGame(3), store).saveStore).toBe(store);
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run `npx vitest run tests/game/session.test.ts`.
Expected: FAIL, because `setGateSpawns`, `nextDayInMs`, `saveStore` and `DAY_MS` do not exist.

- [ ] **Step 3: Add `DAY_MS` to `game/src/game/tuning.ts`**

Add below `AUTOSAVE_MS`:
```ts
export const DAY_MS = 20 * 60_000;    // one in-game day: 20 minutes of play outside gates
```

- [ ] **Step 4: Extend `game/src/game/session.ts`**

1. Import `DAY_MS` alongside `AUTOSAVE_MS`.
2. Add these fields next to the existing private fields:
```ts
  private dayElapsed = 0;
  private spawnIds: string[] = [];
  private trialPending = false;
```
3. In `send`, after `const notices = this.core.handle(e);`, add `this.watch(notices);`.
4. In `run`, change `if (r.ok) this.queue.push(...r.notices);` to:
```ts
    if (r.ok) {
      this.queue.push(...r.notices);
      this.watch(r.notices);
    }
```
5. Replace `update` with:
```ts
  /** Call once per frame with the frame time. */
  update(dtMs: number): void {
    if (!(dtMs > 0)) return;
    this.elapsed += dtMs;
    this.sinceSave += dtMs;
    if (this.spawnIds.length > 0 && !this.core.state.world.activeGate) {
      this.dayElapsed += dtMs;
      if (this.dayElapsed >= DAY_MS || this.trialPending) this.newDay();
    }
    if (this.sinceSave >= AUTOSAVE_MS) this.save();
  }
```
6. Add these methods:
```ts
  get saveStore(): SaveStore {
    return this.store;
  }

  /** Time until the next day starts (time inside gates does not count). */
  get nextDayInMs(): number {
    return Math.max(0, DAY_MS - this.dayElapsed);
  }

  /** The home map's gate spawn ids. Opens today's gates at once if none are open. */
  setGateSpawns(ids: string[]): void {
    this.spawnIds = [...ids];
    const w = this.core.state.world;
    if (!w.activeGate && !w.gates.some((g) => !g.trial)) this.newDay();
  }

  /** End the day: GameCore replaces the ordinary gates (and opens a trial gate when one is due). */
  newDay(): void {
    this.dayElapsed = 0;
    this.trialPending = false;
    this.queue.push(...this.core.advanceDay(this.spawnIds));
    this.save();
  }

  private watch(notices: Notice[]): void {
    if (notices.some((n) => n.type === 'trialAvailable')) this.trialPending = true;
  }
```

- [ ] **Step 5: Run the tests and see them pass**

Run `npx vitest run tests/game`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/game/tuning.ts src/game/session.ts tests/game/session.test.ts
git commit -m "feat(game): run the in-game day, open gates and the trial gate"
```

---

### Task 5: Save data dialog and restart

The page runs in a sandboxed frame where downloads may be blocked. So Export offers **Copy** (clipboard) and **Download file**, and Import accepts a chosen file or pasted text.

This task builds the dialog and the restart. Task 8 adds the button that opens it.

**Files:**
- Create: `game/src/game/saveDialog.ts`, `game/src/scenes/restart.ts`
- Modify: `game/src/scenes/BootScene.ts`

- [ ] **Step 1: Create `game/src/game/saveDialog.ts`**

```ts
export interface SaveDialogHooks {
  /** The current save as text. */
  exportText(): string;
  /** Load a save from text. Returns an error message, or null when it loaded. */
  importText(text: string): string | null;
  /** Called once when the dialog closes. */
  onClose(): void;
}

const CSS = `
#ascent-save{position:fixed;inset:0;display:grid;place-items:center;background:rgba(4,8,14,.72);z-index:10;font:15px/1.45 ui-monospace,Menlo,Consolas,monospace;color:#e8f5e0}
#ascent-save .as-panel{width:min(540px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:#0c1424;border:1px solid #7fd0ff;padding:16px}
#ascent-save h2{font-size:16px;margin:4px 0 6px;color:#7fd0ff}
#ascent-save p{margin:0 0 8px;color:#c8d8c0}
#ascent-save textarea{display:block;width:100%;box-sizing:border-box;font:16px ui-monospace,Consolas,monospace;background:#060b14;color:#e8f5e0;border:1px solid #33506a;padding:6px;margin-bottom:8px;resize:vertical}
#ascent-save input[type=file]{display:block;margin-bottom:8px;color:#c8d8c0;font-size:16px;max-width:100%}
#ascent-save .as-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
#ascent-save button{min-height:44px;padding:0 14px;font:inherit;background:#1b2a40;color:#ffe08a;border:1px solid #ffe08a;cursor:pointer}
#ascent-save button:focus-visible,#ascent-save textarea:focus-visible,#ascent-save input:focus-visible{outline:2px solid #ffe08a;outline-offset:2px}
#ascent-save .as-msg{min-height:1.5em;color:#ffe08a;margin:0}
`;

/** A plain HTML dialog over the game canvas for exporting and importing the save. */
export function openSaveDialog(h: SaveDialogHooks): void {
  if (document.getElementById('ascent-save')) return;
  if (!document.getElementById('ascent-save-css')) {
    const style = document.createElement('style');
    style.id = 'ascent-save-css';
    style.textContent = CSS;
    document.head.append(style);
  }
  const root = document.createElement('div');
  root.id = 'ascent-save';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Save data');
  root.innerHTML = `
    <div class="as-panel">
      <h2>Save data</h2>
      <p>Copy this text to keep a backup, or download it as a file.</p>
      <textarea class="as-out" readonly rows="4" aria-label="Your save"></textarea>
      <div class="as-row"><button type="button" class="as-copy">Copy</button><button type="button" class="as-dl">Download file</button></div>
      <h2>Load a save</h2>
      <p>Choose a save file or paste save text. This replaces the game you are playing.</p>
      <input class="as-file" type="file" accept=".json,application/json,text/plain" aria-label="Save file">
      <textarea class="as-in" rows="4" placeholder="Paste save text here" aria-label="Save text to load"></textarea>
      <div class="as-row"><button type="button" class="as-load">Load this save</button><button type="button" class="as-close">Close</button></div>
      <p class="as-msg" role="status"></p>
    </div>`;
  document.body.append(root);

  const q = <T extends Element>(sel: string): T => root.querySelector<T>(sel)!;
  const out = q<HTMLTextAreaElement>('.as-out');
  const input = q<HTMLTextAreaElement>('.as-in');
  const msg = q<HTMLParagraphElement>('.as-msg');
  const say = (text: string) => { msg.textContent = text; };
  out.value = h.exportText();

  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const close = () => {
    root.remove();
    document.removeEventListener('keydown', onKey);
    h.onClose();
  };
  document.addEventListener('keydown', onKey);

  q('.as-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(out.value);
      say('Copied.');
    } catch {
      out.focus();
      out.select();
      say('Copying was blocked. The text is selected: press Ctrl+C (Cmd+C on a Mac).');
    }
  });
  q('.as-dl').addEventListener('click', () => {
    try {
      const url = URL.createObjectURL(new Blob([out.value], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ascent-save.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say('If no file appeared, use Copy instead.');
    } catch {
      say('Downloads are blocked here. Use Copy instead.');
    }
  });
  q<HTMLInputElement>('.as-file').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      input.value = await file.text();
      say(`Read ${file.name}. Press "Load this save".`);
    } catch {
      say('Could not read that file.');
    }
  });
  q('.as-load').addEventListener('click', () => {
    const text = input.value.trim();
    if (!text) {
      say('Choose a file or paste save text first.');
      return;
    }
    const error = h.importText(text);
    if (error) say(error);
    else close();
  });
  q('.as-close').addEventListener('click', close);
  q<HTMLButtonElement>('.as-copy').focus();
}
```

- [ ] **Step 2: Create `game/src/scenes/restart.ts`**

```ts
import type Phaser from 'phaser';
import { GameCore } from '../core/GameCore';
import type { Notice } from '../core/notices';
import type { GameState } from '../core/types';
import { session, setSession } from '../game/runtime';
import { Session } from '../game/session';

/** Swap in a loaded save: a new session saved at once, then fresh world and UI scenes. */
export function restartWith(game: Phaser.Game, state: GameState, notices: Notice[]): void {
  const next = new Session(new GameCore(state), session().saveStore, notices);
  next.note('Save loaded.');
  next.save();
  setSession(next);
  for (const key of ['dungeon', 'world', 'ui']) game.scene.stop(key);
  game.scene.start('world');
  game.scene.start('ui');
}
```

- [ ] **Step 3: Make the page-close save use the current session (`game/src/scenes/BootScene.ts`)**

In `begin`, replace:
```ts
    const saveNow = () => s.save();
```
with:
```ts
    // Always the current session: a loaded save replaces it (see restart.ts).
    const saveNow = () => session().save();
```
Change the runtime import to `import { session, setSession } from '../game/runtime';`.

- [ ] **Step 4: Verify**

Run `npm run typecheck` and `npm test`. Expected: both pass.

These files have no unit tests: there is no DOM in the test environment. Task 10's browser test and the play-test cover them.

- [ ] **Step 5: Commit**

```bash
git add src/game/saveDialog.ts src/scenes/restart.ts src/scenes/BootScene.ts
git commit -m "feat(game): add the save data dialog and loading a save in place"
```

---

### Task 6: ArenaScene — shared combat, gear effects and skill casting

This task moves combat out of `WorldScene` into a shared base class. It also adds:
- gear affix effects: Vampiric (lifesteal), Frostbite (slow) and Tempest (chain hits);
- skill casting on keys 1–4;
- the HUD data for hotkeys and bosses.

`WorldScene` keeps fishing, mining, the anvil, and (new) gates.

**Files:**
- Modify: `game/src/game/runtime.ts`, `game/src/game/touch.ts`, `game/src/game/noticeText.ts`, `game/src/scenes/controls.ts`, `game/src/scenes/textures.ts`, `game/src/entities/Monster.ts`, `game/src/entities/Player.ts`, `game/src/scenes/UIScene.ts`
- Create: `game/src/scenes/ArenaScene.ts`
- Replace: `game/src/scenes/WorldScene.ts`

- [ ] **Step 1: Shared HUD types (`game/src/game/runtime.ts`)**

Replace the file with:
```ts
import type { Session } from './session';

export interface HotkeyView {
  slot: number;
  label: string;
  /** 0 = just used, 1 = ready. */
  ready: number;
  empty: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  prompt: string;
  hotkeys: HotkeyView[];
  boss: { name: string; hp: number; maxHp: number } | null;
}

/** What the UI needs from whichever scene the player is in (home or a gate). */
export interface PlayScene {
  readonly player?: { hp: number };
  uiOpen: boolean;
  hud(): HudState;
}

let current: Session | null = null;
let play: PlayScene | null = null;

export function setSession(s: Session): void {
  current = s;
}

/** The running session. Scenes call this after BootScene has set it. */
export function session(): Session {
  if (!current) throw new Error('The game session has not started yet.');
  return current;
}

export function setPlayScene(s: PlayScene): void {
  play = s;
}

/** The scene the player is in now, or null before the first one starts. */
export function playScene(): PlayScene | null {
  return play;
}
```

- [ ] **Step 2: Touch and keyboard skill input**

In `game/src/game/touch.ts`, add this field to the `touch` object:
```ts
  /** Hotkey slot tapped this frame (0–3), or null. */
  skillPressed: null as number | null,
```

In `game/src/scenes/controls.ts`:
- Add `skill: number | null;` to `InputSnapshot`.
- Extend `KeyName` with `| 'ONE' | 'TWO' | 'THREE' | 'FOUR'`.
- Add `,ONE,TWO,THREE,FOUR` to the `addKeys` string.
- In `read()`, before `const snap`, add:
```ts
    const slots = [k.ONE, k.TWO, k.THREE, k.FOUR];
    const keyed = slots.findIndex((key) => just(key));
```
  Move the `const just = Phaser.Input.Keyboard.JustDown;` line above this.
- Add `skill: keyed !== -1 ? keyed : touch.skillPressed,` to `snap`.
- Add `touch.skillPressed = null;` after the other resets.

- [ ] **Step 3: Tome labels (`game/src/game/noticeText.ts`)**

Make `affixName` exported (`export function affixName`), and add:
```ts
/** "Keen II" for a tome or an affix roll. */
export function tomeLabel(t: { affixId: string; tier: number }): string {
  return `${affixName(t.affixId)} ${ROMAN[t.tier] ?? t.tier}`;
}
```
Change the `tomeGained` line to use it: `case 'tomeGained': return \`Got a tome: ${tomeLabel(n.tome)}.\`;`

Run `npx vitest run tests/game/noticeText.test.ts`. Expected: still PASS.

- [ ] **Step 4: More textures (`game/src/scenes/textures.ts`)**

At the end of `makeTextures`, add:
```ts
  bake(scene, 'boar', 16, 11, (g) => {
    g.fillStyle(0x7a4a2a).fillRect(1, 3, 13, 6).fillRect(12, 2, 4, 5);
    g.fillStyle(0x5a3418).fillRect(2, 9, 2, 2).fillRect(10, 9, 2, 2);
    g.fillStyle(0xf0e0c0).fillRect(15, 6, 1, 2);
    g.fillStyle(0x1b1b1b).fillRect(13, 3, 1, 1);
  });
  bake(scene, 'imp', 12, 12, (g) => {
    g.fillStyle(0x6a6478).fillRect(2, 3, 8, 8);
    g.fillStyle(0x4a4458).fillRect(1, 1, 2, 3).fillRect(9, 1, 2, 3);
    g.fillStyle(0xff7050).fillRect(4, 5, 1, 1).fillRect(7, 5, 1, 1);
  });
  bake(scene, 'slime_king', 16, 13, (g) => {
    g.fillStyle(0x3aa040).fillEllipse(8, 8, 16, 10);
    g.fillStyle(0xffd040).fillRect(4, 0, 8, 3).fillRect(4, 0, 2, 4).fillRect(7, 0, 2, 4).fillRect(10, 0, 2, 4);
    g.fillStyle(0x10301a).fillRect(5, 7, 1, 2).fillRect(10, 7, 1, 2);
  });
  bake(scene, 'warden', 16, 16, (g) => {
    g.fillStyle(0x6c6c74).fillRect(3, 2, 10, 12);
    g.fillStyle(0x50505a).fillRect(0, 5, 3, 7).fillRect(13, 5, 3, 7).fillRect(4, 14, 3, 2).fillRect(9, 14, 3, 2);
    g.fillStyle(0x7fd0ff).fillRect(5, 5, 2, 2).fillRect(9, 5, 2, 2);
  });
  bake(scene, 'gate', 16, 16, (g) => {
    g.fillStyle(0x3a1a5a).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0xb070ff).strokeEllipse(8, 8, 13, 15);
    g.fillStyle(0xe0c0ff).fillRect(7, 6, 2, 4);
  });
  bake(scene, 'gate_trial', 16, 16, (g) => {
    g.fillStyle(0x5a1a1a).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0xffc040).strokeEllipse(8, 8, 13, 15);
    g.fillStyle(0xffe08a).fillRect(7, 6, 2, 4);
  });
  bake(scene, 'portal_home', 16, 16, (g) => {
    g.fillStyle(0x12304a).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0x7fd0ff).strokeEllipse(8, 8, 13, 15);
  });
  bake(scene, 'portal_clear', 16, 16, (g) => {
    g.fillStyle(0xfff4c0).fillEllipse(8, 8, 14, 16);
    g.lineStyle(2, 0xffc040).strokeEllipse(8, 8, 13, 15);
  });
  bake(scene, 'trap', 12, 12, (g) => {
    g.lineStyle(1, 0xe8e8e8).strokeCircle(6, 6, 5);
    g.fillStyle(0xc0c0c0).fillTriangle(6, 1, 4, 6, 8, 6).fillTriangle(6, 11, 4, 6, 8, 6);
  });
```

- [ ] **Step 5: Replace `game/src/entities/Monster.ts`**

```ts
import Phaser from 'phaser';
import { newBrain, type Brain } from '../game/combat';
import type { MonsterDef } from '../data/monsters';
import type { NamedPoint } from '../world/map';

const TEXTURE: Record<string, string> = {
  slime: 'slime', wolf: 'wolf', boar: 'boar', stone_imp: 'imp', slime_king: 'slime_king', stone_warden: 'warden',
};

export class Monster extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly brain: Brain = newBrain();
  /** Set on the first hit: was the monster still unaware of the player? */
  firstHitUnaware: boolean | null = null;
  /** Game time until which the white hit flash shows. */
  flashUntil = 0;
  private slowUntil = 0;
  private slowFactor = 1;

  constructor(
    scene: Phaser.Scene, readonly def: MonsterDef, readonly spawn: NamedPoint, x: number, y: number,
    readonly size = 1,
  ) {
    super(scene, x, y, TEXTURE[def.id] ?? 'slime');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = def.hp;
    this.setScale(size);
    this.setDepth(4);
  }

  /** Hit feedback: a white flash and a shove away from the attacker. */
  hit(now: number, fromX: number, fromY: number, shove: number): void {
    this.flashUntil = now + 80;
    const d = new Phaser.Math.Vector2(this.x - fromX, this.y - fromY);
    if (d.lengthSq() > 0) d.setLength(shove);
    this.setPosition(this.x + d.x, this.y + d.y);
  }

  /** Slow the monster to `factor` of its speed until game time `until`. */
  slow(until: number, factor: number): void {
    this.slowUntil = Math.max(this.slowUntil, until);
    this.slowFactor = Math.min(this.slowFactor, factor);
  }

  speedFactor(now: number): number {
    if (now >= this.slowUntil) this.slowFactor = 1;
    return this.slowFactor;
  }

  /** Flash (white), telegraph (yellow), slowed (blue-violet), alert (light blue). */
  showState(now: number): void {
    if (now < this.flashUntil) this.setTintFill(0xffffff);
    else if (this.brain.state === 'telegraph') this.setTint(0xffe066);
    else if (now < this.slowUntil) this.setTint(0x8090ff);
    else if (this.brain.state === 'alert') this.setTint(0x9ad0ff);
    else if (this.brain.state !== 'strike') this.clearTint();
  }
}
```

- [ ] **Step 6: `Player.grantInvuln` (`game/src/entities/Player.ts`)**

Add this method after `tryDodge`:
```ts
  /** Ignore hits until game time now + ms (used by dash skills). */
  grantInvuln(now: number, ms: number): void {
    this.invulnUntil = Math.max(this.invulnUntil, now + ms);
  }
```

- [ ] **Step 7: Create `game/src/scenes/ArenaScene.ts`**

```ts
import Phaser from 'phaser';
import type { DerivedStats } from '../core/GameCore';
import { Monster } from '../entities/Monster';
import { Player } from '../entities/Player';
import { alert, damage, stepBrain } from '../game/combat';
import { session, setPlayScene, type HudState } from '../game/runtime';
import { castPlan, Cooldowns, distToSegment, skillShort, type CastPlan } from '../game/skillCast';
import {
  ATTACK_RADIUS, ATTACK_REACH, DODGE_SPEED, LOW_HP, MONSTER_AGGRO, MONSTER_REACH, MONSTER_SPEED,
  PERFECT_DODGE_MS, TILE,
} from '../game/tuning';
import { isSolid, SOLID_KINDS, TILE_KINDS, type Grid, type Point, type TileKind } from '../world/map';
import { Controls, type InputSnapshot } from './controls';

interface Aura { until: number; nextTick: number; plan: CastPlan }
interface Trap { x: number; y: number; until: number; plan: CastPlan; sprite: Phaser.GameObjects.Image }
interface HitOptions { slow?: { ms: number; factor: number }; knockback?: number; unawareBonus?: number }

const ELEMENT_COLOR: Record<string, number> = { Frost: 0x9ad0ff, Stone: 0xc8a070, Tide: 0x4aa0e0, Shadow: 0x9a70d0, none: 0xffffff };
const dist = (a: Point, b: Point) => Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);

/**
 * The shared play scene: tilemap, player, monsters, melee, dodge rolls, gear effects and skills.
 * WorldScene (home) and DungeonScene (inside a gate) extend it.
 */
export abstract class ArenaScene extends Phaser.Scene {
  grid!: Grid;
  player!: Player;
  layer!: Phaser.Tilemaps.TilemapLayer;
  controls!: Controls;
  monsters!: Phaser.Physics.Arcade.Group;
  prompt = '';
  /** True while a UI panel is open: the player and monsters stop. */
  uiOpen = false;
  /** False until setupArena has run, and after the scene starts leaving. */
  protected ready = false;
  protected cooldowns = new Cooldowns();
  private auras: Aura[] = [];
  private traps: Trap[] = [];
  private auraRing!: Phaser.GameObjects.Graphics;

  /** A monster died and the kill was reported. Destroy it, or schedule a respawn. */
  protected abstract onMonsterDied(m: Monster): void;
  /** The player's HP reached 0. */
  protected abstract onKnockedOut(): void;
  /** Scene-specific interactions (fishing, mining, gates, portals). Runs every frame. */
  protected abstract interact(input: InputSnapshot, delta: number, now: number): void;
  /** The boss to show in the HUD, if any. */
  protected bossForHud(): Monster | null {
    return null;
  }

  /** Build the tilemap, player, camera and monster group. Call from create(); resets per-run state. */
  protected setupArena(grid: Grid, spawn: Point): void {
    this.grid = grid;
    this.prompt = '';
    this.uiOpen = false;
    this.cooldowns = new Cooldowns();
    this.auras = [];
    this.traps = [];
    const data = grid.tiles.map((row) => row.map((k) => TILE_KINDS.indexOf(k)));
    const tilemap = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = tilemap.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.layer = tilemap.createLayer(0, tileset, 0, 0)!;
    this.layer.setCollision([...SOLID_KINDS].map((k) => TILE_KINDS.indexOf(k)));

    const w = grid.width * TILE;
    const h = grid.height * TILE;
    this.physics.world.setBounds(0, 0, w, h);
    this.player = new Player(this, (spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE, session().core.derivedStats().maxHp);
    this.physics.add.collider(this.player, this.layer);
    this.cameras.main.setBounds(0, 0, w, h).startFollow(this.player, true, 0.15, 0.15);
    this.controls = new Controls(this);
    this.monsters = this.physics.add.group();
    this.physics.add.collider(this.monsters, this.layer);
    this.auraRing = this.add.graphics().setDepth(3);

    setPlayScene(this);
    this.events.off('wake', this.claimHud, this);
    this.events.on('wake', this.claimHud, this);
    this.ready = true;
  }

  private claimHud(): void {
    setPlayScene(this);
  }

  update(_time: number, delta: number): void {
    if (!this.ready) return;
    const s = session();
    s.update(delta);
    const now = s.time;
    const stats = s.core.derivedStats();
    this.player.hp = Math.min(this.player.hp, stats.maxHp);
    const input = this.controls.read();
    this.prompt = '';
    this.player.steer(input, stats, now, this.uiOpen);

    if (!this.uiOpen) {
      if (input.dodge) this.player.tryDodge(now, stats);
      if (input.attack && this.player.tryAttack(now, stats)) this.swing(stats);
      if (input.skill !== null) this.castSkill(input.skill, stats, now);
    }
    const dodge = this.player.finishedDodge(now);
    // Only a roll with a monster nearby counts, so rolling in an empty field does not farm Evasion.
    if (dodge && this.monsterNear(MONSTER_AGGRO)) s.send({ type: 'Dodge', perfect: dodge.perfect });

    this.interact(input, delta, now);
    if (!this.ready) return; // interact() may have started leaving the scene
    this.updateMonsters(delta, now, stats);
    this.updateEffects(now, stats);
    if (this.player.hp <= 0) this.onKnockedOut();
  }

  // ---- helpers for subclasses ----

  /** The tile the player stands on (feet). */
  playerTile(): Point {
    return { x: Math.floor(this.player.x / TILE), y: Math.floor((this.player.y + 4) / TILE) };
  }

  /** The tile in front of the player. */
  facingTile(): Point {
    const t = this.playerTile();
    const f = this.player.facing;
    const dx = Math.abs(f.x) >= Math.abs(f.y) ? Math.sign(f.x) : 0;
    const dy = dx === 0 ? Math.sign(f.y) : 0;
    return { x: t.x + dx, y: t.y + dy };
  }

  /** Change one tile in the grid and on screen (collision follows the new kind). */
  protected setTile(x: number, y: number, kind: TileKind): void {
    this.grid.tiles[y]![x] = kind;
    this.layer.putTileAt(TILE_KINDS.indexOf(kind), x, y);
  }

  protected liveMonsters(): Monster[] {
    return this.monsters.getChildren().filter((o) => o.active) as Monster[];
  }

  protected monsterNear(range: number): boolean {
    return this.liveMonsters().some((m) => dist(m, this.player) <= range);
  }

  hud(): HudState {
    const s = session();
    const now = s.time;
    const hotkeys = s.core.state.hotkeys.map((id, slot) => {
      const skill = id ? s.core.state.skills.find((k) => k.id === id) : undefined;
      if (!skill) return { slot, label: `${slot + 1}`, ready: 1, empty: true };
      const cd = castPlan(skill, 0).cooldownMs;
      return { slot, label: `${slot + 1} ${skillShort(skill.name)}`, ready: 1 - this.cooldowns.remaining(skill.id, now) / cd, empty: false };
    });
    const boss = this.bossForHud();
    return {
      hp: this.player.hp,
      maxHp: s.core.derivedStats().maxHp,
      prompt: this.prompt,
      hotkeys,
      boss: boss && boss.active ? { name: boss.def.name, hp: Math.max(0, boss.hp), maxHp: boss.def.hp } : null,
    };
  }

  // ---- combat ----

  private swing(stats: DerivedStats): void {
    const f = this.player.facing;
    const cx = this.player.x + f.x * ATTACK_REACH;
    const cy = this.player.y + f.y * ATTACK_REACH;
    const fx = this.add.image(cx, cy, 'swing').setDepth(6).setRotation(Math.atan2(f.y, f.x));
    this.time.delayedCall(90, () => fx.destroy());

    const hit: Monster[] = [];
    let first: Point | null = null;
    // Frostbite (slowOnHit) slows by its value, up to 60%.
    const slow = stats.slowOnHit > 0 ? { ms: 1500, factor: 1 - Math.min(0.6, stats.slowOnHit) } : undefined;
    for (const m of this.liveMonsters()) {
      if (Phaser.Math.Distance.Between(cx, cy, m.x, m.y) > ATTACK_RADIUS + 6 * m.size) continue;
      const crit = Math.random() < stats.critChance;
      if (crit) session().send({ type: 'CriticalHit' });
      first ??= { x: m.x, y: m.y };
      hit.push(m);
      this.hitMonster(m, damage(stats.attack, 0, crit), { slow }, stats);
    }
    // Tempest (chainHit): each point also strikes one more nearby monster for half damage.
    for (let i = 0; i < stats.chainHit && first; i++) {
      const next = this.nearestTo(first, 60, hit);
      if (!next) break;
      hit.push(next);
      this.hitMonster(next, Math.max(1, Math.round(stats.attack / 2)), { slow }, stats);
    }
  }

  /** Damage one monster: alert it, flash, shove, slow, heal from Vampiric, and report a kill. */
  protected hitMonster(m: Monster, amount: number, o: HitOptions, stats: DerivedStats): void {
    if (!m.active) return;
    const s = session();
    const unaware = alert(m.brain);
    if (m.firstHitUnaware === null) m.firstHitUnaware = unaware;
    const dealt = Math.max(1, Math.round(amount * (unaware ? (o.unawareBonus ?? 1) : 1)));
    m.hp -= dealt;
    m.hit(s.time, this.player.x, this.player.y, 2.5 + (o.knockback ?? 0));
    if (o.slow) m.slow(s.time + o.slow.ms, o.slow.factor);
    if (m.hp <= 0) {
      const lowHp = this.player.hp / stats.maxHp < LOW_HP;
      s.kill(m.def.id, m.firstHitUnaware === true, lowHp);
    }
    if (stats.lifesteal > 0) this.player.hp = Math.min(stats.maxHp, this.player.hp + Math.round(dealt * stats.lifesteal));
    if (m.hp <= 0) this.onMonsterDied(m);
  }

  private nearestTo(p: Point, range: number, exclude: Monster[]): Monster | null {
    let best: Monster | null = null;
    let bestD = range;
    for (const m of this.liveMonsters()) {
      if (exclude.includes(m)) continue;
      const d = dist(m, p);
      if (d <= bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  private updateMonsters(delta: number, now: number, stats: DerivedStats): void {
    if (this.uiOpen) {
      for (const m of this.liveMonsters()) m.setVelocity(0, 0);
      return;
    }
    // While rolling, the player moves away fast, so a strike is judged over the roll's reach too.
    const rollReach = this.player.dodging(now) ? (DODGE_SPEED * PERFECT_DODGE_MS) / 1000 : 0;
    for (const m of this.liveMonsters()) {
      const d = dist(m, this.player);
      const reach = MONSTER_REACH * m.size;
      const { strikes } = stepBrain(m.brain, d, delta, reach);
      if (m.brain.state === 'chase') this.physics.moveToObject(m, this.player, MONSTER_SPEED * m.speedFactor(now));
      else m.setVelocity(0, 0);
      m.showState(now);
      if (strikes && d <= reach + 6 + rollReach) {
        const taken = this.player.struck(now, damage(m.def.damage, stats.defense, false));
        if (taken > 0) session().send({ type: 'DamageTaken', amount: taken });
      }
    }
  }

  // ---- skills ----

  private castSkill(slot: number, stats: DerivedStats, now: number): void {
    const s = session();
    const id = s.core.state.hotkeys[slot];
    if (!id) {
      s.note(`Hotkey ${slot + 1} is empty. Set it in the System panel.`);
      return;
    }
    const skill = s.core.state.skills.find((k) => k.id === id);
    if (!skill || !this.cooldowns.ready(id, now)) return;
    const plan = castPlan(skill, stats.attack);
    this.cooldowns.start(id, now, plan.cooldownMs);
    s.send({ type: 'SkillUsed', skillId: id });

    const color = ELEMENT_COLOR[skill.element] ?? 0xffffff;
    const f = this.player.facing;
    const px = this.player.x;
    const py = this.player.y;
    const hits = (m: Monster, x: number, y: number, r: number) => Phaser.Math.Distance.Between(m.x, m.y, x, y) <= r + 6 * m.size;

    switch (plan.shape) {
      case 'arc': {
        const cx = px + f.x * plan.reach;
        const cy = py + f.y * plan.reach;
        this.flashShape((g) => g.fillStyle(color, 0.45).fillCircle(cx, cy, plan.radius));
        this.hitWhere((m) => hits(m, cx, cy, plan.radius), plan, stats);
        break;
      }
      case 'circle':
        this.flashShape((g) => g.lineStyle(3, color, 0.8).strokeCircle(px, py, plan.radius));
        this.hitWhere((m) => hits(m, px, py, plan.radius), plan, stats);
        break;
      case 'line': {
        let ex = px;
        let ey = py;
        for (let step = 4; step <= plan.reach; step += 4) {
          const nx = px + f.x * step;
          const ny = py + f.y * step;
          if (isSolid(this.grid, Math.floor(nx / TILE), Math.floor((ny + 4) / TILE))) break;
          ex = nx;
          ey = ny;
        }
        this.player.setPosition(ex, ey);
        this.player.grantInvuln(now, 300);
        this.flashShape((g) => g.lineStyle(plan.radius, color, 0.35).lineBetween(px, py, ex, ey));
        this.hitWhere((m) => distToSegment(m.x, m.y, px, py, ex, ey) <= plan.radius + 6 * m.size, plan, stats);
        break;
      }
      case 'aura':
        this.auras.push({ until: now + plan.durationMs, nextTick: now, plan });
        break;
      case 'trap': {
        const x = px + f.x * plan.reach;
        const y = py + f.y * plan.reach;
        const sprite = this.add.image(x, y, 'trap').setDepth(2).setTint(color);
        this.traps.push({ x, y, until: now + plan.durationMs, plan, sprite });
        break;
      }
    }
  }

  /** Hit every live monster that passes `test`; Chain adds one more nearby monster at half damage. */
  private hitWhere(test: (m: Monster) => boolean, plan: CastPlan, stats: DerivedStats): void {
    const targets = this.liveMonsters().filter(test);
    const opts: HitOptions = {
      knockback: plan.knockback,
      unawareBonus: plan.unawareBonus,
      slow: plan.slowMs > 0 ? { ms: plan.slowMs, factor: 0.5 } : undefined,
    };
    const first = targets[0] ? { x: targets[0].x, y: targets[0].y } : null;
    for (const m of targets) this.hitMonster(m, plan.damage, opts, stats);
    if (plan.chain && first) {
      const next = this.nearestTo(first, 60, targets);
      if (next) this.hitMonster(next, Math.max(1, Math.round(plan.damage / 2)), opts, stats);
    }
  }

  private flashShape(draw: (g: Phaser.GameObjects.Graphics) => void): void {
    const g = this.add.graphics().setDepth(6);
    draw(g);
    this.tweens.add({ targets: g, alpha: 0, duration: 250, onComplete: () => g.destroy() });
  }

  private updateEffects(now: number, stats: DerivedStats): void {
    this.auraRing.clear();
    if (this.uiOpen) return;
    this.auras = this.auras.filter((a) => a.until > now);
    for (const a of this.auras) {
      this.auraRing.lineStyle(1, 0x9ad0ff, 0.7).strokeCircle(this.player.x, this.player.y, a.plan.radius);
      if (now >= a.nextTick) {
        a.nextTick += 1000;
        this.hitWhere((m) => dist(m, this.player) <= a.plan.radius + 6 * m.size, a.plan, stats);
      }
    }
    for (const t of [...this.traps]) {
      const sprung = this.liveMonsters().some((m) => dist(m, t) <= t.plan.radius + 6 * m.size);
      if (!sprung && t.until > now) continue;
      this.traps.splice(this.traps.indexOf(t), 1);
      t.sprite.destroy();
      if (sprung) {
        this.flashShape((g) => g.lineStyle(2, 0xffffff, 0.8).strokeCircle(t.x, t.y, t.plan.radius * 2));
        this.hitWhere((m) => dist(m, t) <= t.plan.radius * 2 + 6 * m.size, t.plan, stats);
      }
    }
  }
}
```

- [ ] **Step 8: Replace `game/src/scenes/WorldScene.ts`**

```ts
import Phaser from 'phaser';
import type { Gate } from '../core/types';
import { Monster } from '../entities/Monster';
import { Fishing } from '../game/fishing';
import { Mining, OreField } from '../game/mining';
import { session } from '../game/runtime';
import { MONSTER_RESPAWN_MS, TILE } from '../game/tuning';
import { HOME_MAP } from '../world/homeMap';
import { parseMap, tileAt, type NamedPoint, type WorldMap } from '../world/map';
import { ArenaScene } from './ArenaScene';
import type { InputSnapshot } from './controls';

type GateOutcome = 'GateLeft' | 'GateCleared' | 'GateFailed';

export class WorldScene extends ArenaScene {
  map!: WorldMap;
  private fishing = new Fishing();
  private mining = new Mining();
  private ores = new OreField();
  private bobber?: Phaser.GameObjects.Image;
  private mineBar!: Phaser.GameObjects.Graphics;
  private depleted = new Map<string, Phaser.GameObjects.Image>();
  private gateSprites = new Map<string, Phaser.GameObjects.Container>();
  private gateKey = '';

  constructor() {
    super('world');
  }

  create(): void {
    this.map = parseMap(HOME_MAP);
    this.fishing = new Fishing();
    this.mining = new Mining();
    this.ores = new OreField();
    this.bobber = undefined;
    this.depleted = new Map();
    this.gateSprites = new Map();
    this.gateKey = '';
    this.setupArena(this.map, this.map.playerSpawn);
    this.map.monsterSpawns.forEach((sp, i) => this.spawnMonster(sp, i % 2 === 0 ? 'slime' : 'wolf'));
    this.mineBar = this.add.graphics().setDepth(7);
    this.events.off('wake', this.onReturn, this);
    this.events.on('wake', this.onReturn, this);

    const s = session();
    s.setGateSpawns(this.map.gateSpawns.map((g) => g.id));
    s.note(this.sys.game.device.input.touch
      ? 'Move with the stick. ATK attacks, ROLL dodges, E interacts.'
      : 'Click the game, then move with WASD or the arrow keys.');
    const active = s.core.state.world.activeGate;
    if (active) {
      s.note('You are back inside the gate you were exploring.');
      this.time.delayedCall(1, () => this.enterGate(active.gateId, true));
    }
  }

  private spawnMonster(sp: NamedPoint, monsterId: string): void {
    const def = session().core.data.monsters.find((m) => m.id === monsterId);
    if (!def) return;
    this.monsters.add(new Monster(this, def, sp, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE));
  }

  protected onMonsterDied(m: Monster): void {
    const { spawn, def } = m;
    m.destroy();
    this.time.delayedCall(MONSTER_RESPAWN_MS, () => this.spawnMonster(spawn, def.id));
  }

  protected onKnockedOut(): void {
    const s = session();
    this.stopActivities();
    this.goHome();
    s.note('You were knocked out and woke up at home.');
  }

  private goHome(): void {
    const spawn = this.map.playerSpawn;
    this.player.setPosition((spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE);
    this.player.setVelocity(0, 0);
    this.player.hp = session().core.derivedStats().maxHp;
  }

  private stopActivities(): void {
    this.fishing.cancel();
    this.bobber?.destroy();
    this.bobber = undefined;
    this.mining.release();
  }

  /** Back from a gate: rest to full HP; after falling, wake up at home. */
  private onReturn(_sys: unknown, data?: { outcome?: GateOutcome }): void {
    this.player.setVelocity(0, 0);
    if (data?.outcome === 'GateFailed') this.goHome();
    else this.player.hp = session().core.derivedStats().maxHp;
  }

  private enterGate(gateId: string, resume: boolean): void {
    const s = session();
    if (!resume) {
      s.send({ type: 'GateEntered', gateId });
      if (s.core.state.world.activeGate?.gateId !== gateId) return;
    }
    this.stopActivities();
    this.player.setVelocity(0, 0);
    s.save();
    this.scene.launch('dungeon', { gateId });
    this.scene.sleep();
  }

  protected interact(input: InputSnapshot, delta: number, now: number): void {
    const s = session();
    this.mineBar.clear();
    this.refreshOres(now);
    this.refreshGates();

    // Fishing continues until caught, missed or the player moves.
    if (this.fishing.phase !== 'idle') {
      const moving = input.moveX !== 0 || input.moveY !== 0;
      if (moving || this.uiOpen || this.player.dodging(now)) {
        this.stopActivities();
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
    const gate = this.nearbyGate();
    if (gate) {
      this.prompt = `E: Enter the rank ${gate.rank}${gate.trial ? ' trial' : ''} gate`;
      if (input.interact) this.enterGate(gate.id, false);
      return;
    }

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
      if (input.interact) this.game.events.emit('openAnvil');
    } else {
      this.mining.release();
    }
  }

  private nearbyGate(): Gate | null {
    for (const g of session().core.state.world.gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (sp && Phaser.Math.Distance.Between(this.player.x, this.player.y, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE) <= 18) return g;
    }
    return null;
  }

  /** Draw a portal for each open gate; redraw when the list of gates changes. */
  private refreshGates(): void {
    const gates = session().core.state.world.gates;
    const key = gates.map((g) => g.id).join(',');
    if (key === this.gateKey) return;
    this.gateKey = key;
    for (const c of this.gateSprites.values()) c.destroy();
    this.gateSprites.clear();
    for (const g of gates) {
      const sp = this.map.gateSpawns.find((p) => p.id === g.spawnPointId);
      if (!sp) continue;
      const img = this.add.image(0, 0, g.trial ? 'gate_trial' : 'gate');
      const label = this.add.text(0, -14, g.rank, { fontFamily: 'monospace', fontSize: '8px', color: g.trial ? '#ffe08a' : '#e0c0ff', resolution: 2 }).setOrigin(0.5);
      const c = this.add.container((sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE, [img, label]).setDepth(2);
      this.tweens.add({ targets: img, alpha: 0.6, duration: 800, yoyo: true, repeat: -1 });
      this.gateSprites.set(g.id, c);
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
}
```

- [ ] **Step 9: Point the UI at the play scene (`game/src/scenes/UIScene.ts`)**

Task 8 rewrites this file. For now, make the smallest changes that keep it working:
- Remove `import type { WorldScene } from './WorldScene';` and the `private world!: WorldScene;` field. Import `playScene` from `../game/runtime`.
- In `create()`:
  - Delete `this.world = this.scene.get('world') as WorldScene;`.
  - Replace `this.world.events.on('openAnvil', () => this.toggle('anvil'));` with:
```ts
    const openAnvil = () => this.toggle('anvil');
    this.game.events.on('openAnvil', openAnvil);
    this.events.once('shutdown', () => this.game.events.off('openAnvil', openAnvil));
```
- In `update()`:
  - Replace `if (!this.world.player) return;` with `const play = playScene(); if (!play?.player) return;`.
  - Replace `const hud = this.world.hud();` with `const hud = play.hud();`.
- In `toggle()`, replace `this.world.uiOpen = this.panel !== 'none';` with:
```ts
    const play = playScene();
    if (play) play.uiOpen = this.panel !== 'none';
```

- [ ] **Step 10: Verify**

Run `npm run build` and `npm test`. Expected: both pass.

Run `npm run dev` and play:
- Everything from Plan 2A still works: walk, fight, fish, mine, anvil and the System panel.
- 1–3 purple portals with a rank letter stand at gate spawns. Standing on one shows "E: Enter the rank E gate". Pressing E logs a warning about the dungeon scene, or does nothing visible; that is expected until Task 7.

  Do not press E on a gate before Task 7. Entering puts the save inside a gate with no dungeon scene yet. If you do, clear the save from dev tools: Application, then Local Storage, then delete the `ascent.*` keys.
- Pressing 1 with no skills logs "Hotkey 1 is empty…".

To give yourself a skill for testing, run this in the browser console:
```js
const rt = await import('/src/game/runtime.ts');
for (let i = 0; i < 40; i++) rt.session().send({ type: 'OreMined' });
```
That adds Earth points; a skill unlocks at 100.

If you cannot open a browser, say so.

- [ ] **Step 11: Commit**

```bash
git add src/game/runtime.ts src/game/touch.ts src/game/noticeText.ts src/scenes/controls.ts src/scenes/textures.ts src/entities src/scenes/ArenaScene.ts src/scenes/WorldScene.ts src/scenes/UIScene.ts
git commit -m "feat(game): share combat in ArenaScene; add skill casting, gear effects and gate portals"
```

---

### Task 7: DungeonScene

**Files:**
- Create: `game/src/scenes/DungeonScene.ts`
- Modify: `game/src/main.ts`

- [ ] **Step 1: Create `game/src/scenes/DungeonScene.ts`**

```ts
import Phaser from 'phaser';
import { Monster } from '../entities/Monster';
import { Mining } from '../game/mining';
import { session } from '../game/runtime';
import { TILE } from '../game/tuning';
import { buildDungeonMap, type DungeonMap } from '../world/dungeonMap';
import { tileAt, type Point } from '../world/map';
import { ArenaScene } from './ArenaScene';
import type { InputSnapshot } from './controls';

type Exit = 'GateLeft' | 'GateCleared' | 'GateFailed';

/**
 * Inside a gate. The rooms come from the gate's seed; monsters do not respawn.
 * The blue portal at the entrance goes home with the loot; the bright portal that
 * opens when the boss falls clears the gate. Falling loses the gate's loot.
 */
export class DungeonScene extends ArenaScene {
  private gateId = '';
  private dmap!: DungeonMap;
  private boss: Monster | null = null;
  private homePortal: Point = { x: 0, y: 0 };
  private clearPortal: Point | null = null;
  private mining = new Mining();
  private mineBar!: Phaser.GameObjects.Graphics;
  private leaving = false;

  constructor() {
    super('dungeon');
  }

  init(data: { gateId: string }): void {
    this.gateId = data.gateId;
    this.ready = false;
    this.boss = null;
    this.clearPortal = null;
    this.mining = new Mining();
    this.leaving = false;
  }

  create(): void {
    const s = session();
    const gate = s.core.state.world.gates.find((g) => g.id === this.gateId);
    const built = s.core.dungeonFor(this.gateId);
    if (!gate || !built.ok) {
      s.note('That gate has closed.');
      this.leave('GateLeft');
      return;
    }
    const d = built.value;
    this.dmap = buildDungeonMap(d);
    this.setupArena(this.dmap, this.dmap.entrance);
    this.mineBar = this.add.graphics().setDepth(7);

    const bossDown = s.core.state.world.activeGate?.bossKilled === true;
    for (const room of this.dmap.rooms) {
      d.rooms[room.id]!.monsterIds.forEach((monsterId, i) => {
        const def = s.core.data.monsters.find((m) => m.id === monsterId);
        const spot = room.monsterSpots[i];
        if (!def || !spot || (def.boss && bossDown)) return;
        const m = new Monster(this, def, { id: `r${room.id}m${i}`, ...spot }, (spot.x + 0.5) * TILE, (spot.y + 0.5) * TILE, def.boss ? 2 : 1);
        this.monsters.add(m);
        if (def.boss) this.boss = m;
      });
    }

    this.homePortal = { x: this.dmap.entrance.x, y: this.dmap.entrance.y - 3 };
    this.add.image((this.homePortal.x + 0.5) * TILE, (this.homePortal.y + 0.5) * TILE, 'portal_home').setDepth(2);
    s.note(`${gate.trial ? 'Trial gate' : 'Gate'}, rank ${gate.rank}. Defeat the boss and step into its light to clear the gate. The blue portal takes you home with your loot.`);
    if (bossDown) this.openClearPortal();
  }

  protected bossForHud(): Monster | null {
    return this.boss;
  }

  protected onMonsterDied(m: Monster): void {
    const wasBoss = m === this.boss;
    m.destroy();
    if (wasBoss) {
      this.boss = null;
      this.openClearPortal();
      session().note('The boss falls. A bright portal opens where it stood.');
    }
  }

  protected onKnockedOut(): void {
    this.leave('GateFailed');
  }

  private openClearPortal(): void {
    this.clearPortal = { ...this.dmap.boss };
    const img = this.add.image((this.clearPortal.x + 0.5) * TILE, (this.clearPortal.y + 0.5) * TILE, 'portal_clear').setDepth(2);
    this.tweens.add({ targets: img, alpha: 0.6, duration: 600, yoyo: true, repeat: -1 });
  }

  protected interact(input: InputSnapshot, delta: number): void {
    this.mineBar.clear();
    if (this.uiOpen) {
      this.mining.release();
      return;
    }
    const near = (p: Point) => Phaser.Math.Distance.Between(this.player.x, this.player.y, (p.x + 0.5) * TILE, (p.y + 0.5) * TILE) <= 18;
    if (this.clearPortal && near(this.clearPortal)) {
      this.prompt = 'E: Clear the gate';
      if (input.interact) this.leave('GateCleared');
      return;
    }
    if (near(this.homePortal)) {
      this.prompt = 'E: Go home (keep your loot)';
      if (input.interact) this.leave('GateLeft');
      return;
    }
    const t = this.facingTile();
    if (tileAt(this.dmap, t.x, t.y) !== 'ore') {
      this.mining.release();
      return;
    }
    this.prompt = 'Hold E: Mine';
    if (!input.interactHeld) {
      this.mining.release();
      return;
    }
    if (this.mining.hold(`${t.x},${t.y}`, delta)) {
      session().send({ type: 'OreMined' });
      this.setTile(t.x, t.y, 'cave');
      return;
    }
    this.mineBar.fillStyle(0x000000, 0.6).fillRect(t.x * TILE, t.y * TILE - 5, TILE, 3);
    this.mineBar.fillStyle(0xd08a3c).fillRect(t.x * TILE, t.y * TILE - 5, TILE * this.mining.progress, 3);
  }

  /** Report how the gate ended, save, and return to the home region. */
  private leave(how: Exit): void {
    if (this.leaving) return;
    this.leaving = true;
    this.ready = false;
    const s = session();
    if (s.core.state.world.activeGate) s.send({ type: how });
    s.save();
    this.scene.stop();
    this.scene.wake('world', { outcome: how });
  }
}
```

- [ ] **Step 2: Register it (`game/src/main.ts`)**

Import `DungeonScene` and change the scene list to `scene: [BootScene, WorldScene, DungeonScene, UIScene],`. The UI must be last so it draws on top.

- [ ] **Step 3: Verify**

Run `npm run build` and `npm test`. Expected: both pass.

Run `npm run dev` and play:
- Stand on a gate and press E. A cave dungeon of 5–8 rooms appears, with a blue portal just above you and monsters in the rooms.
- The blue portal says "E: Go home (keep your loot)". Using it returns you to the home region beside the gate, which is now gone.
- In another gate, find the boss room: the boss is twice the size. Killing it opens a bright portal where it stood, and "E: Clear the gate" returns you home.
- Gate loot notices say "Leave the gate safely to keep it."
- Being knocked out inside a gate logs "You fell. The gate's loot is lost." and wakes you at home.
- Ore nodes inside gates can be mined once and become floor.
- Reload while inside a gate: the game returns you to the same gate, at its entrance.

To test the boss quickly, give yourself stats from the console:
```js
const rt = await import('/src/game/runtime.ts');
rt.session().core.state.player.stats.str = 60;
```
This mutates state directly, so use it for testing only.

- [ ] **Step 4: Commit**

```bash
git add src/scenes/DungeonScene.ts src/main.ts
git commit -m "feat(game): add gate dungeons with a boss, portals, ore and loot rules"
```

---

### Task 8: The UI — hotkeys, boss bar, skills, anvil tomes and shop, Save data

**Files:**
- Replace: `game/src/scenes/UIScene.ts`

- [ ] **Step 1: Replace `game/src/scenes/UIScene.ts`**

```ts
import Phaser from 'phaser';
import { freeSlots } from '../core/items/gear';
import { xpToNext } from '../core/progression';
import { exportSave, importSave } from '../core/save';
import { STATS, type StatId } from '../core/types';
import { BALANCE } from '../data/balance';
import { materialName, noticeText, tomeLabel } from '../game/noticeText';
import { playScene, session, type PlayScene } from '../game/runtime';
import { openSaveDialog } from '../game/saveDialog';
import { touch } from '../game/touch';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { restartWith } from './restart';

const FONT = { fontFamily: 'monospace', fontSize: '9px', color: '#e8f5e0', resolution: 2 };
const LOG_LINES = 6;
const LOG_LIFE_MS = 9000;
const HK_W = 40;
const HK_H = 14;
const HK_Y = VIEW_H - 20;
const hkX = (i: number) => VIEW_W / 2 - 2 * HK_W - 6 + i * (HK_W + 4);

type Panel = 'none' | 'system' | 'anvil';
type AnvilTab = 'craft' | 'tomes' | 'shop';

export class UIScene extends Phaser.Scene {
  private bars!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private bossText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private hotkeyText: Phaser.GameObjects.Text[] = [];
  private log: { text: string; at: number }[] = [];
  private panel: Panel = 'none';
  private anvilTab: AnvilTab = 'craft';
  private selectedTome: string | null = null;
  private panelLayer!: Phaser.GameObjects.Container;
  private panelDirty = false;
  private lastPlay: PlayScene | null = null;

  constructor() {
    super('ui');
  }

  create(): void {
    this.log = [];
    this.panel = 'none';
    this.anvilTab = 'craft';
    this.selectedTome = null;
    this.lastPlay = null;
    this.bars = this.add.graphics();
    this.status = this.add.text(8, 22, '', FONT);
    this.bossText = this.add.text(VIEW_W / 2, 4, '', { ...FONT, color: '#ffb0b0' }).setOrigin(0.5, 0);
    this.promptText = this.add.text(VIEW_W / 2, VIEW_H - 40, '', { ...FONT, fontSize: '10px', color: '#ffe08a' }).setOrigin(0.5);
    this.logText = this.add.text(8, VIEW_H - 92, '', { ...FONT, wordWrap: { width: 300 } }).setDepth(15);
    this.hotkeyText = [0, 1, 2, 3].map((i) => {
      const t = this.add.text(hkX(i) + 3, HK_Y + 2, '', FONT).setDepth(1);
      // Clicking or tapping a hotkey box casts it.
      this.add.zone(hkX(i), HK_Y, HK_W, HK_H).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerdown', () => { if (this.panel === 'none') touch.skillPressed = i; });
      return t;
    });
    this.panelLayer = this.add.container(0, 0).setDepth(10);

    const kb = this.input.keyboard!;
    kb.addKey('TAB').on('down', () => this.toggle('system'));
    kb.addKey('I').on('down', () => this.toggle('system'));
    kb.addKey('ESC').on('down', () => { if (this.panel !== 'none') this.toggle(this.panel); });
    const openAnvil = () => this.toggle('anvil');
    this.game.events.on('openAnvil', openAnvil);
    this.events.once('shutdown', () => this.game.events.off('openAnvil', openAnvil));

    this.addTouchControls();
  }

  update(time: number): void {
    const play = playScene();
    if (!play?.player) return;
    if (play !== this.lastPlay) {
      // Moving between home and a gate closes any open panel.
      this.lastPlay = play;
      if (this.panel !== 'none') this.toggle(this.panel);
    }
    const s = session();
    for (const n of s.drain()) {
      const line = noticeText(n);
      if (line) this.log.push({ text: `[SYSTEM] ${line}`, at: time });
      if (n.type !== 'xp') this.panelDirty = true;
    }
    this.log = this.log.filter((l) => time - l.at < LOG_LIFE_MS).slice(-LOG_LINES);
    // Over a panel the log shrinks to the last two lines on a dark backing, so refusals stay readable.
    const open = this.panel !== 'none';
    this.logText.setPosition(8, open ? VIEW_H - 46 : VIEW_H - 92);
    this.logText.setBackgroundColor(open ? '#0c1424' : '');
    this.logText.setText(this.log.slice(open ? -2 : 0).map((l) => l.text).join('\n'));

    const st = s.core.state;
    const p = st.player;
    const hud = play.hud();
    this.bars.clear();
    this.bar(8, 8, 120, 6, hud.hp / hud.maxHp, 0xd04040);
    this.bar(8, 16, 120, 3, p.xp / xpToNext(p.level), 0x7fd0ff);
    const where = st.world.activeGate ? 'In a gate' : `Day ${st.world.day}`;
    const points = p.statPoints > 0 ? `  +${p.statPoints} points (${touch.active ? 'SYS' : 'Tab'})` : '';
    this.status.setText(`Lv ${p.level}  Rank ${p.rank}  HP ${Math.ceil(hud.hp)}/${hud.maxHp}  ${where}${points}`);

    if (hud.boss) {
      this.bar(VIEW_W / 2 - 80, 16, 160, 5, hud.boss.hp / hud.boss.maxHp, 0xc03030);
      this.bossText.setText(hud.boss.name);
    } else {
      this.bossText.setText('');
    }

    hud.hotkeys.forEach((h, i) => {
      this.bars.fillStyle(0x000000, 0.55).fillRect(hkX(i), HK_Y, HK_W, HK_H);
      if (!h.empty) this.bars.fillStyle(0x7fd0ff, h.ready >= 1 ? 0.45 : 0.2).fillRect(hkX(i), HK_Y, HK_W * Phaser.Math.Clamp(h.ready, 0, 1), HK_H);
      this.hotkeyText[i]!.setText(h.label).setColor(h.empty ? '#6a7a88' : '#e8f5e0');
    });

    this.promptText.setText(open ? '' : hud.prompt);
    if (this.panelDirty && open) this.drawPanel();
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
    if (this.panel !== 'anvil') this.selectedTome = null;
    const play = playScene();
    if (play) play.uiOpen = this.panel !== 'none';
    this.drawPanel();
  }

  private drawPanel(): void {
    this.panelLayer.removeAll(true);
    if (this.panel === 'none') return;
    const bg = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W - 40, VIEW_H - 40, 0x0c1424, 0.94).setStrokeStyle(1, 0x7fd0ff);
    this.panelLayer.add(bg);
    if (this.panel === 'system') this.drawSystem();
    else this.drawAnvil();
    this.panelLayer.add(this.button(VIEW_W - 60, 26, '[ Close ]', () => this.toggle(this.panel)));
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
    this.text(28, y, `[SYSTEM]  Lv ${p.level}  Rank ${p.rank}  Pts ${p.statPoints}`, '#7fd0ff');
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

    const rx = 200;
    let ry = 44;
    this.text(rx, 28, 'Skills (choose a hotkey)', '#7fd0ff');
    if (st.skills.length === 0) {
      this.text(rx, ry, 'None yet. Play your way.', '#8a9aa8');
      ry += 11;
    }
    for (const sk of st.skills.slice(0, 6)) {
      const slot = st.hotkeys.indexOf(sk.id);
      this.text(rx, ry, `${sk.name.slice(0, 22)} Lv${sk.level}`, slot >= 0 ? '#e8f5e0' : '#a8b8c8');
      for (let i = 0; i < BALANCE.hotkeySlots; i++) {
        this.panelLayer.add(this.button(rx + 172 + i * 16, ry, i === slot ? `(${i + 1})` : `[${i + 1}]`, () => {
          s.run(s.core.setHotkey(i, sk.id));
          this.drawPanel();
        }));
      }
      ry += 11;
    }
    if (st.skills.length > 6) {
      this.text(rx, ry, `+${st.skills.length - 6} more`, '#8a9aa8');
      ry += 11;
    }
    ry += 8;
    this.text(rx, ry, 'Gear (click to equip)', '#7fd0ff');
    ry += 12;
    for (const g of st.inventory.gear.slice(0, 5)) {
      const on = Object.values(st.equipped).includes(g.id);
      this.panelLayer.add(this.button(rx, ry, `${on ? '* ' : '  '}${g.name} (${g.rarity})`, () => { s.run(s.core.equip(g.id)); this.drawPanel(); }));
      ry += 11;
    }
    ry += 6;
    const mats = Object.entries(st.inventory.materials).filter(([, q]) => q > 0);
    this.text(rx, ry, `Materials: ${mats.map(([id, q]) => `${materialName(id)} ${q}`).join(', ') || 'none'}`, '#c8d8c0').setWordWrapWidth(240);
    this.text(28, VIEW_H - 72, `Tomes ${st.inventory.tomes.length}  Essence ${st.loot.essence}\nPity ${st.loot.pity}/${BALANCE.pityLimit}`, '#8a9aa8');
    this.panelLayer.add(this.button(VIEW_W - 110, VIEW_H - 62, '[ Save data ]', () => this.openSaveData()));
  }

  private openSaveData(): void {
    const s = session();
    const kb = this.game.input.keyboard;
    // Phaser captures game keys (WASD, E, Space...) on the page; let the dialog's text boxes have them.
    if (kb) kb.enabled = false;
    openSaveDialog({
      exportText: () => exportSave(s.core.snapshot()),
      importText: (text) => {
        const r = importSave(text);
        if (!r.ok) return r.reason;
        restartWith(this.game, r.value, r.notices);
        return null;
      },
      onClose: () => { if (kb) kb.enabled = true; },
    });
  }

  private drawAnvil(): void {
    const st = session().core.state;
    this.text(28, 28, `[ANVIL]  Smithing ${st.player.masteries.smithing.level}  Essence ${st.loot.essence}`, '#7fd0ff');
    const tabs: [AnvilTab, string][] = [['craft', 'Craft'], ['tomes', 'Tomes'], ['shop', 'Essence shop']];
    let tx = 28;
    for (const [id, label] of tabs) {
      this.panelLayer.add(this.button(tx, 42, id === this.anvilTab ? `<${label}>` : `[${label}]`, () => {
        this.anvilTab = id;
        this.selectedTome = null;
        this.drawPanel();
      }));
      tx += (label.length + 4) * 5.5;
    }
    if (this.anvilTab === 'craft') this.drawCraft();
    else if (this.anvilTab === 'tomes') this.drawTomes();
    else this.drawShop();
  }

  private drawCraft(): void {
    const s = session();
    const st = s.core.state;
    let y = 60;
    for (const r of s.core.data.recipes) {
      const base = s.core.data.gearBases.find((b) => b.id === r.gearBaseId);
      const need = Object.entries(r.materials).map(([id, q]) => `${materialName(id)} ${st.inventory.materials[id] ?? 0}/${q}`).join(', ');
      this.panelLayer.add(this.button(28, y, `[Craft] ${base?.name ?? r.id}`, () => { s.run(s.core.craft(r.id)); this.drawPanel(); }));
      this.text(190, y, `${need}  (mastery ${r.masteryRequired})`, '#c8d8c0');
      y += 14;
    }
  }

  private drawTomes(): void {
    const s = session();
    const st = s.core.state;
    const tomes = st.inventory.tomes;
    this.text(28, 60, 'Your tomes (pick one)', '#7fd0ff');
    if (tomes.length === 0) this.text(28, 72, 'None yet. Mining, fishing and\nmonsters sometimes drop them.', '#8a9aa8');
    tomes.slice(0, 10).forEach((t, i) => {
      const y = 72 + i * 11;
      const sel = t.id === this.selectedTome;
      this.panelLayer.add(this.button(28, y, `${sel ? '>' : ' '} ${tomeLabel(t)}`, () => {
        this.selectedTome = sel ? null : t.id;
        this.drawPanel();
      }));
      this.panelLayer.add(this.button(130, y, `[Salvage +${BALANCE.essencePerTier[t.tier - 1]}]`, () => {
        const r = s.run(s.core.salvageTome(t.id));
        if (r.ok) s.note(`Salvaged ${tomeLabel(t)} for ${r.value} Essence.`);
        if (this.selectedTome === t.id) this.selectedTome = null;
        this.drawPanel();
      }));
    });
    if (tomes.length > 10) this.text(28, 72 + 110, `+${tomes.length - 10} more`, '#8a9aa8');

    const sel = tomes.find((t) => t.id === this.selectedTome);
    const rx = 240;
    if (!sel) {
      this.text(rx, 60, 'Pick a tome to apply\nor combine it.', '#8a9aa8');
      return;
    }
    this.text(rx, 60, `${tomeLabel(sel)}: apply to`, '#7fd0ff');
    const gear = st.inventory.gear.slice(0, 8);
    if (gear.length === 0) this.text(rx, 72, 'No gear yet. Craft some first.', '#8a9aa8');
    gear.forEach((g, i) => {
      const used = g.affixes.length;
      this.panelLayer.add(this.button(rx, 72 + i * 11, `[Apply] ${g.name} ${used}/${used + freeSlots(g)}`, () => {
        const r = s.run(s.core.applyTome(g.id, sel.id));
        if (r.ok) {
          s.note(`${tomeLabel(sel)} applied to ${g.name}.`);
          this.selectedTome = null;
        }
        this.drawPanel();
      }));
    });
    const twin = tomes.find((t) => t.id !== sel.id && t.affixId === sel.affixId && t.tier === sel.tier);
    const cy = 72 + Math.max(1, gear.length) * 11 + 8;
    if (twin) {
      this.panelLayer.add(this.button(rx, cy, `[Combine two ${tomeLabel(sel)}]`, () => {
        const r = s.run(s.core.combineTomes(sel.id, twin.id));
        if (r.ok) s.note(`Combined into ${tomeLabel(r.value)}.`);
        this.selectedTome = r.ok ? r.value.id : null;
        this.drawPanel();
      }));
    } else {
      this.text(rx, cy, 'Combining needs two identical tomes.', '#8a9aa8');
    }
  }

  private drawShop(): void {
    const s = session();
    const st = s.core.state;
    this.text(28, 60, `A tier I tome costs ${BALANCE.essenceTomeCost} Essence. You have ${st.loot.essence}.`, '#7fd0ff');
    s.core.data.affixes.forEach((a, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      this.panelLayer.add(this.button(28 + col * 210, 76 + row * 12, `[Buy] ${a.name} (${a.rarity})`, () => {
        const r = s.run(s.core.buyTome(a.id));
        if (r.ok) s.note(`Bought ${tomeLabel(r.value)}.`);
        this.drawPanel();
      }));
    });
  }

  /** On-screen stick and buttons, only on touch screens. Hotkey boxes are tappable too. */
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
    pad(VIEW_W - 30, 80, 'SYS', () => { touch.systemPressed = true; });
  }
}
```

- [ ] **Step 2: Verify**

Run `npm run build` and `npm test`. Expected: both pass.

Run `npm run dev` and play:
- **HUD:**
  - The status line ends with "Day N", or "In a gate" inside one.
  - Four hotkey boxes sit at the bottom centre. Once you have a skill, its box shows "1 LTB"-style labels, fills while it is ready, and refills after a cast.
  - The boss name and HP bar show at the top centre while the boss lives.
- **Tab panel:**
  - Each skill has [1]–[4]; clicking one moves the skill to that hotkey, shown as "(n)".
  - [ Save data ] opens the dialog.
  - **Copy:** copies the save text.
  - **Download file:** works when running locally.
  - **Pasting a save back and pressing "Load this save":** restarts the game from it, with "[SYSTEM] Save loaded.".
  - **Pasting garbage:** shows "Save file is not valid JSON.".
  - **Escape:** closes the dialog, and WASD works again afterwards.
- **Anvil:**
  - The Craft, Tomes and Essence shop tabs all work.
  - Salvaging gives Essence.
  - With two identical tomes, Combine makes the next tier.
  - Applying a tome to gear fills a slot. A refusal shows its reason in the log, for example "no free affix slot".
  - Buying a tome costs 20 Essence.

To get tomes for testing, run this in the console:
```js
const rt = await import('/src/game/runtime.ts');
const s = rt.session();
s.core.state.loot.essence = 100;
```
Then buy tomes in the shop.

- [ ] **Step 3: Commit**

```bash
git add src/scenes/UIScene.ts
git commit -m "feat(game): add hotkeys, boss bar, skill hotkey choice, tome anvil, Essence shop and Save data"
```

---

### Task 9: Unused-code check

- [ ] **Step 1: Look for leftovers**

Run:
```bash
npx tsc --noEmit --noUnusedLocals --noUnusedParameters
```
Fix only real leftovers from Tasks 5–8: unused imports or variables in the files this plan touched. Do not change files this plan did not touch.

Parameters that are part of an override signature (for example `delta` or `now` in `interact`) may stay. Prefix them with `_` if the check flags them.

- [ ] **Step 2: Commit (only if something changed)**

```bash
git add -A src
git commit -m "chore(game): remove unused code"
```

---

### Task 10: Browser smoke test (Playwright with the installed Edge)

**Files:**
- Modify: `game/package.json`, `game/tsconfig.json`
- Create: `game/playwright.config.ts`, `game/e2e/smoke.spec.ts`

- [ ] **Step 1: Install the test runner (no browser download)**

Run `npm install -D @playwright/test@1.66.0`.
Do **not** run `npx playwright install`. The test drives Microsoft Edge, which ships with Windows; this keeps a large browser download off the nearly full C: drive.

- [ ] **Step 2: Add the script and type-check the new files**

In `package.json` scripts add `"e2e": "playwright test"`.

In `tsconfig.json`, extend `"include"` to:
```json
  "include": ["src", "tests", "e2e", "vitest.config.ts", "vite.config.ts", "playwright.config.ts"]
```

- [ ] **Step 3: Create `game/playwright.config.ts`**

```ts
import { defineConfig } from '@playwright/test';

// Uses the Microsoft Edge that ships with Windows, so no browser download is needed.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5199', channel: 'msedge', viewport: { width: 960, height: 540 } },
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
```

- [ ] **Step 4: Create `game/e2e/smoke.spec.ts`**

```ts
import { expect, test, type Page } from '@playwright/test';

// Dev builds expose the running Phaser game as globalThis.ascentGame (see src/main.ts),
// and Vite serves source modules, so the test can read the live session too.
const inWorld = (page: Page, expr: string) =>
  page.evaluate(`(() => { const w = globalThis.ascentGame.scene.getScene('world'); return ${expr}; })()`);

const RUNTIME = '/src/game/runtime.ts';

test('first minute: move, open the System panel, enter a gate, reload back into it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('/');
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.getScene('world')?.player));
  await page.locator('canvas').click();

  const x0 = (await inWorld(page, 'w.player.x')) as number;
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('d');
  expect((await inWorld(page, 'w.player.x')) as number).toBeGreaterThan(x0 + 20);

  await page.keyboard.press('Tab');
  expect(await inWorld(page, 'w.uiOpen')).toBe(true);
  await page.keyboard.press('Escape');
  expect(await inWorld(page, 'w.uiOpen')).toBe(false);

  // A fresh game opens today's gates. Stand on the first one and enter it.
  const gateId = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    const s = rt.session();
    const w = (globalThis as any).ascentGame.scene.getScene('world');
    const g = s.core.state.world.gates[0];
    const sp = w.map.gateSpawns.find((p: { id: string }) => p.id === g.spawnPointId);
    w.player.setPosition((sp.x + 0.5) * 16, (sp.y + 0.5) * 16);
    return g.id as string;
  }, RUNTIME);
  await page.waitForTimeout(150);
  await page.keyboard.press('e');
  await page.waitForFunction(() => (globalThis as any).ascentGame.scene.isActive('dungeon'));

  // The save is written on entering, so a reload returns to the same gate.
  await page.reload();
  await page.waitForFunction(() => Boolean((globalThis as any).ascentGame?.scene.isActive('dungeon')), undefined, { timeout: 15_000 });
  const resumed = await page.evaluate(async (url) => {
    const rt = await import(/* @vite-ignore */ url);
    return rt.session().core.state.world.activeGate?.gateId as string | undefined;
  }, RUNTIME);
  expect(resumed).toBe(gateId);
  expect(errors).toEqual([]);
});
```

- [ ] **Step 5: Run it**

Run `npm run e2e`. Expected: `1 passed`.

If Edge is missing, Playwright says it cannot find the `msedge` channel. Report that, and do not install a browser.

If the test fails, investigate the game, not the test, unless the test is plainly wrong about the game's API. Report what you changed.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json playwright.config.ts e2e
git commit -m "test(game): add a Playwright smoke test that plays the first minute in Edge"
```

---

### Task 11: README and final verification

**Files:**
- Modify: `game/README.md`

- [ ] **Step 1: Update `game/README.md`**

Under `## Commands`, add:
```markdown
- `npm run e2e` — browser smoke test (uses the Microsoft Edge installed with Windows)
- `npm run build:cdn` — build for the hosted link (Phaser from cdnjs) into `dist-cdn/`
```
Replace the `## How to play` section with:
```markdown
## How to play

- Move: WASD or arrow keys. Attack: Space or J. Dodge roll: Shift or K. Interact: E (hold E to mine).
- Skills: keys 1–4 (or click / tap the boxes at the bottom). Choose which skill sits on which key in the System panel.
- System panel: Tab or I. Close panels: Esc. Save data (copy, download, load) is in the System panel.
- On a touch screen: stick bottom left; ATK, ROLL, E and SYS buttons on the right; tap a hotkey box to cast.
- Fish at the river, mine in the cave to the north-east, fight in the forest, smith and work tomes at the anvil in the house.
- Gates (purple portals) open each in-game day (20 minutes of play). Inside: beat the boss and step into its light to clear the gate, or take the blue portal home with your loot. Falling in a gate loses that gate's loot.
- Reaching level 10 opens a trial gate (gold); clearing it ranks you up to D.
- The game saves every minute, when you enter or leave a gate, and when the page is hidden or closed.
```
Change the `## Status` paragraph to:
```markdown
Plan 1 (rules core) and Plan 2 (the playable game: home region, gates, skills, tomes, save data) are done.
```

- [ ] **Step 2: Run everything**

Run these in order:
```bash
npm test
npm run typecheck
npm run build
npm run build:cdn
npm run e2e
```
Expected:
- all unit tests pass;
- typecheck is clean;
- both builds succeed;
- `1 passed` for the smoke test.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs(game): explain gates, skills, tomes and save data"
```

---

## Spec coverage (Plan 2B)

| Spec item | Where |
|---|---|
| `DungeonScene` builds rooms from the gate's layout and spawns monsters and the boss | Tasks 3 and 7 |
| Gates: 1–2 per in-game day (20 minutes), at spawn points, rank or one higher | Task 4 (Session day) and Task 6 (portals) |
| Dying in a gate loses its loot and sends the player home; gear is never lost | Task 7 (`GateFailed`), core |
| Trial gates appear when the player reaches the next rank's level | Task 4 (`trialAvailable` starts a new day) |
| Player skill hotkeys 1–4; skills level with use (`SkillUsed`) | Tasks 2, 6 and 8 |
| UI: HUD with hotkeys, anvil, Essence shop, inventory | Task 8 |
| Anvil: apply, combine, salvage; Essence shop | Task 8 |
| Gear affixes that do something in play (Vampiric, Frostbite, Tempest) | Task 6 |
| Export / Import (copy, download, file or paste) | Tasks 5 and 8 |
| Broken imported saves stop with a clear message | Task 1 |
| Autosave when leaving a gate | Task 7 (`leave` saves) |
| Unique skills Untouched, Deep Vein and Tempered Hand are reachable | gates (Task 7), gate ore (Task 7), tomes (Task 8) |
| Browser smoke test | Task 10 |

**Not in the first version (spec §7):** more regions, co-op, real art and sound.
