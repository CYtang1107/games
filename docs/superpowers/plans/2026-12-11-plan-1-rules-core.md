# Ascent — Plan 1: Rules Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete, unit-tested game-rules layer (`game/src/core` + `game/src/data`) for the skill-levelling RPG, with no Phaser code.

**Architecture:** Plain TypeScript modules, each owning one rule area (progression, behaviour tags, skills, loot, items, gates, saves), wired together by a single `GameCore` class. The game layer (Plan 2) sends `ActionEvent`s and calls commands; `GameCore` mutates `GameState` and returns `Notice`s. Every random call goes through a seeded `Rng`, so all behaviour is reproducible and testable.

**Tech Stack:** TypeScript 7, Vitest 5, Node 25 (already installed). No runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-11-skill-leveling-rpg-design.md`

---

## The three plans

The spec is too big for one plan. Each plan ends with working, tested software:

1. **Plan 1 — Rules core (this plan).** All game rules, data tables, saves, and tests. Output: a library with a green test suite.
2. **Plan 2 — Playable world.** Vite + Phaser project around the core: home region map, player movement/combat/dodge, monsters, fishing and mining mini-games, gates and dungeon scenes, HUD/System window/inventory/anvil UI, autosave, Playwright smoke test. Written after Plan 1 lands, against the real `GameCore` API. (Note: npm's latest Phaser is now 4.x; Plan 2 decides between Phaser 3 and 4.)
3. **Plan 3 — Content and polish.** Art packs, sound, balance pass from play-testing, more monsters and hint text.

## Conventions

- All commands run from the `game/` folder (`cd game` first). They work in PowerShell and Git Bash.
- Every commit message ends with the repository's required co-author trailer.
- Tests live in `game/tests/`, mirroring `game/src/`.
- Rules functions never throw for player mistakes; they return `Result` with a `reason`. They only throw for programmer errors (bad data, empty pick lists).

## File map

```
game/
  package.json, tsconfig.json, vitest.config.ts, .gitignore, README.md
  src/core/
    rng.ts            seeded RNG (mulberry32)
    types.ts          ids, enums and GameState shape
    events.ts         ActionEvent (from game layer) and internal events
    notices.ts        Notice union, Result type, ok()/fail()
    state.ts          newGameState(), newId(), inventory helpers
    validate.ts       data-table checks run at startup
    progression.ts    XP curves, levels, mastery, rank, stat points
    behaviour.ts      applies tag points and detects thresholds
    skills/generator.ts  builds a skill from tags (action × element × modifier)
    skills/stats.ts      skill power/cooldown by level
    skills/unique.ts     hidden-trigger progress and hints
    loot/rarity.ts    rarity weights with Luck
    loot/catch.ts     fish/ore picks with mastery and Luck
    loot/tomes.ts     tome rarity with pity, affix pick
    items/gear.ts     gear creation, affix slots, random affixes
    items/anvil.ts    apply / combine / salvage / buy rules
    items/smithing.ts recipe checks and material use
    gates/dungeon.ts  seeded dungeon layout
    gates/spawner.ts  daily gate spawning
    save.ts           versioned saves, two rotating slots, import/export
    GameCore.ts       the one entry point used by the game layer
  src/data/
    balance.ts, affixes.ts, gear.ts, recipes.ts, catches.ts, monsters.ts,
    tagRules.ts, skillParts.ts, uniqueSkills.ts, index.ts
  tests/  (one test file per core module, plus simulation.test.ts)
```

---

### Task 1: Scaffold the `game/` project

**Files:**
- Create: `game/package.json`, `game/tsconfig.json`, `game/vitest.config.ts`, `game/.gitignore`
- Test: `game/tests/smoke.test.ts`

- [ ] **Step 1: Create `game/package.json`**

```json
{
  "name": "ascent",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  }
}
```

- [ ] **Step 2: Install dev dependencies**

Run: `npm install -D typescript@^7 vitest@^5`
Expected: `added N packages`, and `devDependencies` now lists `typescript` and `vitest`.

- [ ] **Step 3: Create `game/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM"],
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true
  },
  "include": ["src", "tests", "vitest.config.ts"]
}
```

- [ ] **Step 4: Create `game/vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
```

- [ ] **Step 5: Create `game/.gitignore`**

```
node_modules/
dist/
```

- [ ] **Step 6: Write the smoke test `game/tests/smoke.test.ts`**

```ts
import { describe, expect, it } from 'vitest';

describe('toolchain', () => {
  it('runs tests', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 7: Run tests and type-check**

Run: `npm test`
Expected: `1 passed`.
Run: `npm run typecheck`
Expected: no output, exit code 0.

- [ ] **Step 8: Commit**

```bash
git add game/package.json game/package-lock.json game/tsconfig.json game/vitest.config.ts game/.gitignore game/tests/smoke.test.ts
git commit -m "chore(game): scaffold TypeScript + Vitest project"
```

---

### Task 2: Seeded RNG

**Files:**
- Create: `game/src/core/rng.ts`
- Test: `game/tests/core/rng.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng';

describe('Rng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = new Rng(123);
    const b = new Rng(123);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('gives different sequences for different seeds', () => {
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });

  it('returns floats in [0, 1)', () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('int() is inclusive at both ends', () => {
    const r = new Rng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(r.int(1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it('continues the same sequence from a saved state', () => {
    const r = new Rng(55);
    r.next();
    r.next();
    const resumed = new Rng(r.state);
    expect(resumed.next()).toBe(r.next());
  });

  it('weighted() never picks zero-weight entries and follows weights', () => {
    const r = new Rng(3);
    let a = 0;
    for (let i = 0; i < 10000; i++) {
      const pick = r.weighted([
        { item: 'a', weight: 3 },
        { item: 'b', weight: 1 },
        { item: 'never', weight: 0 },
      ]);
      expect(pick).not.toBe('never');
      if (pick === 'a') a++;
    }
    expect(a / 10000).toBeGreaterThan(0.72);
    expect(a / 10000).toBeLessThan(0.78);
  });

  it('pick() throws on an empty list', () => {
    expect(() => new Rng(1).pick([])).toThrow('pick from empty list');
  });

  it('chance(1) is always true and chance(0) always false', () => {
    const r = new Rng(4);
    for (let i = 0; i < 100; i++) {
      expect(r.chance(1)).toBe(true);
      expect(r.chance(0)).toBe(false);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/rng.test.ts`
Expected: FAIL — cannot find module `../../src/core/rng`.

- [ ] **Step 3: Implement `game/src/core/rng.ts`**

```ts
/** Seeded pseudo-random generator (mulberry32). `state` can be saved and restored. */
export class Rng {
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max], both inclusive. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('pick from empty list');
    return items[Math.floor(this.next() * items.length)] as T;
  }

  weighted<T>(entries: readonly { item: T; weight: number }[]): T {
    const total = entries.reduce((sum, e) => sum + Math.max(0, e.weight), 0);
    if (total <= 0) throw new Error('weighted pick needs a positive total weight');
    let r = this.next() * total;
    for (const e of entries) {
      r -= Math.max(0, e.weight);
      if (r < 0) return e.item;
    }
    return entries[entries.length - 1]!.item;
  }
}
```

Note: `weighted()`'s final `return` handles floating-point leftovers; with all-zero trailing weights the loop already returned earlier.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/rng.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/rng.ts game/tests/core/rng.test.ts
git commit -m "feat(core): add seeded RNG"
```

---

### Task 3: Core types, events and notices

**Files:**
- Create: `game/src/core/types.ts`, `game/src/core/events.ts`, `game/src/core/notices.ts`

These are types plus two tiny helpers; the type-checker is the test.

- [ ] **Step 1: Create `game/src/core/types.ts`**

```ts
export const TAGS = [
  'stealth', 'aggression', 'evasion', 'precision',
  'endurance', 'patience', 'water', 'earth',
] as const;
export type TagId = (typeof TAGS)[number];

export const ACTIVITIES = ['combat', 'mining', 'fishing', 'smithing'] as const;
export type ActivityId = (typeof ACTIVITIES)[number];

export const STATS = ['str', 'agi', 'vit', 'per'] as const;
export type StatId = (typeof STATS)[number];

export const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'] as const;
export type Rank = (typeof RANKS)[number];

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type Rarity = (typeof RARITIES)[number];

export const rankIndex = (r: Rank): number => RANKS.indexOf(r);
export const rarityIndex = (r: Rarity): number => RARITIES.indexOf(r);

export type TomeTier = 1 | 2 | 3;
export type GearSlot = 'weapon' | 'armor' | 'tool';
export type SkillAction = 'Strike' | 'Dash' | 'Burst' | 'Aura' | 'Trap';
export type SkillElement = 'Frost' | 'Stone' | 'Tide' | 'Shadow' | 'none';
export type SkillModifier = 'Chain' | 'Lingering' | 'Piercing' | 'Quick';

export interface AffixRoll { affixId: string; tier: TomeTier }

export interface Gear {
  id: string;
  baseId: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  affixes: AffixRoll[];
}

export interface Tome { id: string; affixId: string; tier: TomeTier }

export interface Skill {
  id: string;
  name: string;
  source: 'generated' | 'unique';
  action: SkillAction;
  element: SkillElement;
  modifier: SkillModifier | null;
  uses: number;
  level: number;
}

export interface Mastery { level: number; xp: number }

export interface PlayerState {
  level: number;
  xp: number;
  statPoints: number;
  stats: Record<StatId, number>;
  rank: Rank;
  masteries: Record<ActivityId, Mastery>;
}

export interface BehaviourState {
  tags: Record<TagId, number>;
  /** How many of the tag thresholds each tag has crossed (0–3). */
  thresholdsHit: Record<TagId, number>;
}

export interface UniqueState {
  counters: Record<string, number>;
  hintsShown: number;
  unlocked: boolean;
}

export interface Inventory {
  gear: Gear[];
  tomes: Tome[];
  materials: Record<string, number>;
}

export interface Gate {
  id: string;
  rank: Rank;
  seed: number;
  spawnPointId: string;
  trial: boolean;
}

export interface ActiveGate { gateId: string; loot: Inventory }

export interface GameState {
  version: number;
  rngState: number;
  nextId: number;
  player: PlayerState;
  behaviour: BehaviourState;
  unique: Record<string, UniqueState>;
  skills: Skill[];
  hotkeys: (string | null)[];
  inventory: Inventory;
  equipped: Record<GearSlot, string | null>;
  loot: { pity: number; essence: number };
  world: { day: number; gates: Gate[]; activeGate: ActiveGate | null };
}
```

- [ ] **Step 2: Create `game/src/core/events.ts`**

```ts
/** Events the game layer (Phaser) sends to GameCore.handle(). */
export type ActionEvent =
  | { type: 'Kill'; monsterId: string; firstStrike: boolean; lowHp: boolean; sinceLastKillMs: number }
  | { type: 'Dodge'; perfect: boolean }
  | { type: 'CriticalHit' }
  | { type: 'DamageTaken'; amount: number }
  | { type: 'FishCaught'; waitMs: number }
  | { type: 'BiteMissed' }
  | { type: 'OreMined' }
  | { type: 'SkillUsed'; skillId: string }
  | { type: 'GateEntered'; gateId: string }
  | { type: 'GateLeft' }
  | { type: 'GateCleared' }
  | { type: 'GateFailed' };

/** Raised by GameCore itself from anvil and smithing commands. The game layer never sends these. */
export type InternalEvent =
  | { type: 'TomeApplied' }
  | { type: 'TomesCombined' }
  | { type: 'Crafted'; recipeId: string };

export type TrackedEvent = ActionEvent | InternalEvent;
```

- [ ] **Step 3: Create `game/src/core/notices.ts`**

```ts
import type { ActivityId, Gate, Gear, Rank, Skill, Tome } from './types';

/** Messages GameCore returns for the UI (System window, log, pop-ups). */
export type Notice =
  | { type: 'xp'; activity: ActivityId; amount: number }
  | { type: 'levelUp'; level: number }
  | { type: 'masteryUp'; activity: ActivityId; level: number }
  | { type: 'trialAvailable'; rank: Rank }
  | { type: 'rankUp'; rank: Rank }
  | { type: 'skillUnlocked'; skill: Skill }
  | { type: 'skillEmpowered'; skill: Skill }
  | { type: 'skillLevelUp'; skill: Skill }
  | { type: 'hint'; uniqueId: string; text: string }
  | { type: 'gearGained'; gear: Gear; pending: boolean }
  | { type: 'tomeGained'; tome: Tome; pending: boolean }
  | { type: 'materialGained'; materialId: string; qty: number; pending: boolean }
  | { type: 'gateOpened'; gate: Gate }
  | { type: 'gateLootLost' }
  | { type: 'warning'; message: string };

export type Result<T = undefined> =
  | { ok: true; value: T; notices: Notice[] }
  | { ok: false; reason: string };

export function ok<T>(value: T, notices: Notice[] = []): Result<T> {
  return { ok: true, value, notices };
}

export function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}
```

`pending: true` means the item went into the current gate's loot and is lost if the player dies there.

- [ ] **Step 4: Type-check**

Run: `npm run typecheck`
Expected: exit code 0.

- [ ] **Step 5: Commit**

```bash
git add game/src/core/types.ts game/src/core/events.ts game/src/core/notices.ts
git commit -m "feat(core): add game types, action events and notices"
```

---

### Task 4: Data tables and data validation

**Files:**
- Create: `game/src/data/balance.ts`, `affixes.ts`, `gear.ts`, `recipes.ts`, `catches.ts`, `monsters.ts`, `tagRules.ts`, `skillParts.ts`, `uniqueSkills.ts`, `index.ts`
- Create: `game/src/core/validate.ts`
- Test: `game/tests/core/validate.test.ts`, `game/tests/data/tagRules.test.ts`

- [ ] **Step 1: Create `game/src/data/balance.ts`**

```ts
import type { Rank, Rarity } from '../core/types';

/** Starting balance values from the spec. Tune here, not in code. */
export const BALANCE = {
  statPointsPerLevel: 3,
  maxLevel: 100,
  maxMastery: 30,
  rankLevels: { E: 1, D: 10, C: 20, B: 30, A: 40, S: 50 } as Record<Rank, number>,
  /** Highest rank reachable in the first version. */
  maxRank: 'D' as Rank,
  tagThresholds: [100, 300, 700],
  hotkeySlots: 4,
  skillUsesPerLevel: 25,
  maxSkillLevel: 10,
  rarityWeights: { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 } as Record<Rarity, number>,
  /** Percentage points moved off Common per Luck point. */
  luckShiftPerPoint: 0.2,
  maxLuckShift: 30,
  /** Catch weight bonus per Luck point per tier above 1. */
  catchLuckPerPoint: 0.02,
  affixSlots: { common: 1, uncommon: 2, rare: 2, epic: 3, legendary: 4 } as Record<Rarity, number>,
  pityLimit: 40,
  /** Percentage points added to the Rare-or-better chance per miss. */
  pityStepPct: 0.5,
  essencePerTier: [1, 3, 9],
  essenceTomeCost: 20,
  tomeChance: { fishing: 0.05, mining: 0.05, kill: 0.03 },
  bossTomeTier2Chance: 0.3,
  gearDropChance: 0.1,
  gatesPerDay: { min: 1, max: 2 },
  gateRankUpChance: 0.25,
  dungeonRooms: { min: 5, max: 8 },
  /** A fish caught after waiting at least this long counts as patient. */
  patientWaitMs: 8000,
  /** A kill within this time of the previous kill counts as a chain. */
  chainKillMs: 2000,
};
```

- [ ] **Step 2: Create `game/src/data/affixes.ts`**

```ts
import type { GearSlot, Rarity } from '../core/types';

export const AFFIX_EFFECTS = [
  'critChance', 'defense', 'attackSpeed', 'maxHp', 'slowOnHit', 'luck',
  'moveSpeed', 'lifesteal', 'fishingLuck', 'miningLuck', 'chainHit', 'allStats',
] as const;
export type AffixEffect = (typeof AFFIX_EFFECTS)[number];

export interface AffixDef {
  id: string;
  name: string;
  rarity: Rarity;
  effect: AffixEffect;
  /** Effect amount per tier (fractions are percentages, e.g. 0.08 = +8%). */
  perTier: number;
  slots: GearSlot[];
}

export const AFFIXES: AffixDef[] = [
  { id: 'keen', name: 'Keen', rarity: 'common', effect: 'critChance', perTier: 0.03, slots: ['weapon'] },
  { id: 'swift', name: 'Swift', rarity: 'common', effect: 'attackSpeed', perTier: 0.08, slots: ['weapon'] },
  { id: 'sturdy', name: 'Sturdy', rarity: 'common', effect: 'defense', perTier: 3, slots: ['armor'] },
  { id: 'vigor', name: 'Vigor', rarity: 'common', effect: 'maxHp', perTier: 10, slots: ['armor'] },
  { id: 'frostbite', name: 'Frostbite', rarity: 'uncommon', effect: 'slowOnHit', perTier: 0.15, slots: ['weapon'] },
  { id: 'lucky', name: 'Lucky', rarity: 'uncommon', effect: 'luck', perTier: 5, slots: ['weapon', 'armor', 'tool'] },
  { id: 'haste', name: 'Haste', rarity: 'uncommon', effect: 'moveSpeed', perTier: 0.05, slots: ['armor'] },
  { id: 'vampiric', name: 'Vampiric', rarity: 'rare', effect: 'lifesteal', perTier: 0.03, slots: ['weapon'] },
  { id: 'angler', name: 'Angler', rarity: 'rare', effect: 'fishingLuck', perTier: 10, slots: ['tool'] },
  { id: 'prospector', name: 'Prospector', rarity: 'rare', effect: 'miningLuck', perTier: 10, slots: ['tool'] },
  { id: 'tempest', name: 'Tempest', rarity: 'epic', effect: 'chainHit', perTier: 1, slots: ['weapon'] },
  { id: 'ascendant', name: 'Ascendant', rarity: 'legendary', effect: 'allStats', perTier: 2, slots: ['weapon', 'armor', 'tool'] },
];
```

- [ ] **Step 3: Create `game/src/data/gear.ts`**

```ts
import type { GearSlot } from '../core/types';

export interface GearBase {
  id: string;
  name: string;
  slot: GearSlot;
  tier: 1 | 2 | 3;
  attack: number;
  defense: number;
}

export const GEAR_BASES: GearBase[] = [
  { id: 'copper_sword', name: 'Copper Sword', slot: 'weapon', tier: 1, attack: 8, defense: 0 },
  { id: 'iron_sword', name: 'Iron Sword', slot: 'weapon', tier: 2, attack: 14, defense: 0 },
  { id: 'copper_armor', name: 'Copper Armor', slot: 'armor', tier: 1, attack: 0, defense: 5 },
  { id: 'iron_armor', name: 'Iron Armor', slot: 'armor', tier: 2, attack: 0, defense: 10 },
  { id: 'iron_pickaxe', name: 'Iron Pickaxe', slot: 'tool', tier: 2, attack: 0, defense: 0 },
  { id: 'silver_rod', name: 'Silver Fishing Rod', slot: 'tool', tier: 2, attack: 0, defense: 0 },
];
```

- [ ] **Step 4: Create `game/src/data/recipes.ts`**

```ts
export interface RecipeDef {
  id: string;
  gearBaseId: string;
  materials: Record<string, number>;
  masteryRequired: number;
  xp: number;
}

export const RECIPES: RecipeDef[] = [
  { id: 'copper_sword', gearBaseId: 'copper_sword', materials: { copper: 5 }, masteryRequired: 1, xp: 10 },
  { id: 'copper_armor', gearBaseId: 'copper_armor', materials: { copper: 8 }, masteryRequired: 1, xp: 14 },
  { id: 'iron_pickaxe', gearBaseId: 'iron_pickaxe', materials: { iron: 4, copper: 2 }, masteryRequired: 3, xp: 20 },
  { id: 'iron_sword', gearBaseId: 'iron_sword', materials: { iron: 5, copper: 2 }, masteryRequired: 5, xp: 25 },
  { id: 'iron_armor', gearBaseId: 'iron_armor', materials: { iron: 8 }, masteryRequired: 5, xp: 32 },
  { id: 'silver_rod', gearBaseId: 'silver_rod', materials: { silver: 3, iron: 2 }, masteryRequired: 10, xp: 40 },
];
```

- [ ] **Step 5: Create `game/src/data/catches.ts`**

```ts
export interface CatchDef {
  id: string;
  name: string;
  tier: 1 | 2 | 3;
  weight: number;
  masteryRequired: number;
  xp: number;
}

export const FISH: CatchDef[] = [
  { id: 'minnow', name: 'Minnow', tier: 1, weight: 50, masteryRequired: 1, xp: 5 },
  { id: 'carp', name: 'Carp', tier: 1, weight: 30, masteryRequired: 1, xp: 8 },
  { id: 'trout', name: 'Trout', tier: 2, weight: 12, masteryRequired: 3, xp: 14 },
  { id: 'silver_carp', name: 'Silver Carp', tier: 2, weight: 6, masteryRequired: 8, xp: 20 },
  { id: 'moonfish', name: 'Moonfish', tier: 3, weight: 1.5, masteryRequired: 15, xp: 40 },
  { id: 'abyssal_eel', name: 'Abyssal Eel', tier: 3, weight: 0.5, masteryRequired: 25, xp: 70 },
];

export const ORES: CatchDef[] = [
  { id: 'copper', name: 'Copper Ore', tier: 1, weight: 60, masteryRequired: 1, xp: 6 },
  { id: 'iron', name: 'Iron Ore', tier: 2, weight: 28, masteryRequired: 5, xp: 12 },
  { id: 'silver', name: 'Silver Ore', tier: 2, weight: 10, masteryRequired: 10, xp: 20 },
  { id: 'mythril', name: 'Mythril Ore', tier: 3, weight: 2, masteryRequired: 20, xp: 45 },
];
```

- [ ] **Step 6: Create `game/src/data/monsters.ts`**

```ts
import type { Rank } from '../core/types';

export interface MonsterDef {
  id: string;
  name: string;
  rank: Rank;
  hp: number;
  damage: number;
  xp: number;
  boss: boolean;
}

export const MONSTERS: MonsterDef[] = [
  { id: 'slime', name: 'Slime', rank: 'E', hp: 30, damage: 5, xp: 10, boss: false },
  { id: 'wolf', name: 'Grey Wolf', rank: 'E', hp: 45, damage: 8, xp: 15, boss: false },
  { id: 'boar', name: 'Tusk Boar', rank: 'D', hp: 90, damage: 14, xp: 30, boss: false },
  { id: 'stone_imp', name: 'Stone Imp', rank: 'D', hp: 70, damage: 18, xp: 35, boss: false },
  { id: 'slime_king', name: 'Slime King', rank: 'E', hp: 300, damage: 15, xp: 120, boss: true },
  { id: 'stone_warden', name: 'Stone Warden', rank: 'D', hp: 700, damage: 28, xp: 300, boss: true },
];
```

- [ ] **Step 7: Create `game/src/data/tagRules.ts`**

```ts
import type { TrackedEvent } from '../core/events';
import type { TagId } from '../core/types';
import { BALANCE } from './balance';

/** Tag points earned from one event. Ordinary actions earn a little; skilled ones earn more. */
export function tagGains(e: TrackedEvent): Partial<Record<TagId, number>> {
  switch (e.type) {
    case 'Kill': {
      const g: Partial<Record<TagId, number>> = { aggression: 1 };
      if (e.firstStrike) g.stealth = 3;
      if (e.lowHp) g.endurance = 3;
      if (e.sinceLastKillMs <= BALANCE.chainKillMs) g.aggression = (g.aggression ?? 0) + 2;
      return g;
    }
    case 'Dodge':
      return { evasion: e.perfect ? 3 : 1 };
    case 'CriticalHit':
      return { precision: 2 };
    case 'FishCaught':
      return e.waitMs >= BALANCE.patientWaitMs ? { water: 1, patience: 2 } : { water: 1 };
    case 'OreMined':
      return { earth: 1 };
    default:
      return {};
  }
}
```

- [ ] **Step 8: Create `game/src/data/skillParts.ts`**

```ts
import type { SkillAction, SkillElement, SkillModifier, TagId } from '../core/types';

export interface TagParts {
  actions: SkillAction[];
  elements: SkillElement[];
  modifiers: SkillModifier[];
}

/** Which skill parts each tag can contribute. */
export const SKILL_PARTS: Record<TagId, TagParts> = {
  stealth: { actions: ['Strike', 'Trap'], elements: ['Shadow'], modifiers: ['Quick', 'Piercing'] },
  aggression: { actions: ['Strike', 'Burst'], elements: ['none'], modifiers: ['Chain'] },
  evasion: { actions: ['Dash'], elements: ['none', 'Shadow'], modifiers: ['Quick'] },
  precision: { actions: ['Strike'], elements: ['none', 'Frost'], modifiers: ['Piercing'] },
  endurance: { actions: ['Aura'], elements: ['Stone'], modifiers: ['Lingering'] },
  patience: { actions: ['Trap', 'Aura'], elements: ['Frost'], modifiers: ['Lingering'] },
  water: { actions: ['Burst', 'Aura'], elements: ['Tide', 'Frost'], modifiers: ['Lingering', 'Chain'] },
  earth: { actions: ['Burst', 'Trap'], elements: ['Stone'], modifiers: ['Piercing'] },
};

/** Base power and cooldown for each skill action at skill level 1. */
export const ACTION_STATS: Record<SkillAction, { power: number; cooldownMs: number }> = {
  Strike: { power: 20, cooldownMs: 4000 },
  Dash: { power: 10, cooldownMs: 3000 },
  Burst: { power: 30, cooldownMs: 8000 },
  Aura: { power: 8, cooldownMs: 12000 },
  Trap: { power: 25, cooldownMs: 10000 },
};
```

- [ ] **Step 9: Create `game/src/data/uniqueSkills.ts`**

```ts
import type { TrackedEvent } from '../core/events';
import type { SkillAction, SkillElement, SkillModifier } from '../core/types';
import { BALANCE } from './balance';

export interface UniqueContext { inGate: boolean }

export interface UniqueSkillDef {
  id: string;
  name: string;
  action: SkillAction;
  element: SkillElement;
  modifier: SkillModifier | null;
  /** Shown at 50% and 80% progress. */
  hints: [string, string];
  /** Update this skill's counters for one event. */
  update(c: Record<string, number>, e: TrackedEvent, ctx: UniqueContext): void;
  /** Progress from 0 to 1; reaching 1 unlocks the skill. */
  progress(c: Record<string, number>): number;
}

const n = (c: Record<string, number>, key: string): number => c[key] ?? 0;

export const UNIQUE_SKILLS: UniqueSkillDef[] = [
  {
    id: 'patient_angler', name: 'Patient Angler', action: 'Trap', element: 'Tide', modifier: 'Lingering',
    hints: ['The river rewards those who never let a bite slip away…', 'Your unbroken patience at the water is being recorded.'],
    update(c, e) {
      if (e.type === 'FishCaught') c.streak = n(c, 'streak') + 1;
      else if (e.type === 'BiteMissed') c.streak = 0;
    },
    progress: (c) => n(c, 'streak') / 20,
  },
  {
    id: 'untouched', name: 'Untouched', action: 'Dash', element: 'Shadow', modifier: 'Quick',
    hints: ['A gate entered is a promise. Keep yourself unmarked…', 'A flawless clear is within reach.'],
    update(c, e) {
      if (e.type === 'GateEntered') c.clean = 1;
      else if (e.type === 'DamageTaken' || e.type === 'GateFailed' || e.type === 'GateLeft') c.clean = 0;
      else if (e.type === 'GateCleared' && n(c, 'clean') === 1) c.done = 1;
    },
    progress: (c) => (n(c, 'done') === 1 ? 1 : n(c, 'clean') * 0.5),
  },
  {
    id: 'deep_vein', name: 'Deep Vein', action: 'Burst', element: 'Stone', modifier: 'Piercing',
    hints: ['The deepest ore hides beyond the gates…', 'Gate-born ore is resonating with you.'],
    update(c, e, ctx) {
      if (e.type === 'OreMined' && ctx.inGate) c.mined = n(c, 'mined') + 1;
    },
    progress: (c) => n(c, 'mined') / 30,
  },
  {
    id: 'tempered_hand', name: 'Tempered Hand', action: 'Aura', element: 'Stone', modifier: 'Lingering',
    hints: ['The anvil remembers every tome it binds…', 'Your binding work nears mastery.'],
    update(c, e) {
      if (e.type === 'TomeApplied') c.applied = n(c, 'applied') + 1;
      else if (e.type === 'TomesCombined') c.combined = n(c, 'combined') + 1;
    },
    progress: (c) => (Math.min(n(c, 'applied'), 10) + Math.min(n(c, 'combined'), 5)) / 15,
  },
  {
    id: 'unbroken_chain', name: 'Unbroken Chain', action: 'Strike', element: 'none', modifier: 'Chain',
    hints: ['Do not let the rhythm of battle break…', 'Your killing rhythm is being recorded.'],
    update(c, e) {
      if (e.type === 'Kill') c.chain = e.sinceLastKillMs <= BALANCE.chainKillMs ? n(c, 'chain') + 1 : 1;
    },
    progress: (c) => n(c, 'chain') / 10,
  },
];
```

- [ ] **Step 10: Create `game/src/data/index.ts`**

```ts
import { AFFIXES, type AffixDef } from './affixes';
import { FISH, ORES, type CatchDef } from './catches';
import { GEAR_BASES, type GearBase } from './gear';
import { MONSTERS, type MonsterDef } from './monsters';
import { RECIPES, type RecipeDef } from './recipes';
import { SKILL_PARTS, type TagParts } from './skillParts';
import { UNIQUE_SKILLS, type UniqueSkillDef } from './uniqueSkills';
import type { TagId } from '../core/types';

export interface GameData {
  affixes: AffixDef[];
  gearBases: GearBase[];
  recipes: RecipeDef[];
  fish: CatchDef[];
  ores: CatchDef[];
  monsters: MonsterDef[];
  skillParts: Record<TagId, TagParts>;
  uniqueSkills: UniqueSkillDef[];
}

export const DATA: GameData = {
  affixes: AFFIXES,
  gearBases: GEAR_BASES,
  recipes: RECIPES,
  fish: FISH,
  ores: ORES,
  monsters: MONSTERS,
  skillParts: SKILL_PARTS,
  uniqueSkills: UNIQUE_SKILLS,
};
```

- [ ] **Step 11: Write failing tests `game/tests/core/validate.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { assertValidData, validateData } from '../../src/core/validate';
import { DATA } from '../../src/data';

describe('validateData', () => {
  it('accepts the bundled data', () => {
    expect(validateData(DATA)).toEqual([]);
  });

  it('reports a recipe that uses an unknown material', () => {
    const bad = { ...DATA, recipes: [{ ...DATA.recipes[0]!, materials: { unobtainium: 1 } }] };
    expect(validateData(bad).join('\n')).toContain('recipe copper_sword: unknown material unobtainium');
  });

  it('reports a recipe for an unknown gear base', () => {
    const bad = { ...DATA, recipes: [{ ...DATA.recipes[0]!, gearBaseId: 'nope' }] };
    expect(validateData(bad).join('\n')).toContain('recipe copper_sword: unknown gear base nope');
  });

  it('reports a playable rank with no boss', () => {
    const bad = { ...DATA, monsters: DATA.monsters.filter((m) => !(m.boss && m.rank === 'D')) };
    expect(validateData(bad).join('\n')).toContain('rank D has no boss');
  });

  it('reports duplicate ids', () => {
    const bad = { ...DATA, affixes: [...DATA.affixes, DATA.affixes[0]!] };
    expect(validateData(bad).join('\n')).toContain('duplicate affix id keen');
  });

  it('assertValidData throws with every problem listed', () => {
    const bad = { ...DATA, fish: [] };
    expect(() => assertValidData(bad)).toThrow('Game data is invalid');
  });
});
```

- [ ] **Step 12: Write failing tests `game/tests/data/tagRules.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { tagGains } from '../../src/data/tagRules';

describe('tagGains', () => {
  it('rewards perfect dodges more than normal ones', () => {
    expect(tagGains({ type: 'Dodge', perfect: true })).toEqual({ evasion: 3 });
    expect(tagGains({ type: 'Dodge', perfect: false })).toEqual({ evasion: 1 });
  });

  it('scores a first-strike, low-HP chain kill on every matching tag', () => {
    expect(tagGains({ type: 'Kill', monsterId: 'slime', firstStrike: true, lowHp: true, sinceLastKillMs: 500 }))
      .toEqual({ aggression: 3, stealth: 3, endurance: 3 });
  });

  it('gives an ordinary kill a little aggression', () => {
    expect(tagGains({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 9000 }))
      .toEqual({ aggression: 1 });
  });

  it('adds patience only for long waits', () => {
    expect(tagGains({ type: 'FishCaught', waitMs: 9000 })).toEqual({ water: 1, patience: 2 });
    expect(tagGains({ type: 'FishCaught', waitMs: 1000 })).toEqual({ water: 1 });
  });

  it('gives nothing for events with no tag rule', () => {
    expect(tagGains({ type: 'GateLeft' })).toEqual({});
  });
});
```

- [ ] **Step 13: Run tests to verify they fail**

Run: `npx vitest run tests/core/validate.test.ts tests/data/tagRules.test.ts`
Expected: `validate.test.ts` FAILS (cannot find `../../src/core/validate`); `tagRules.test.ts` PASSES already (the data file exists).

- [ ] **Step 14: Implement `game/src/core/validate.ts`**

```ts
import type { GameData } from '../data';
import { BALANCE } from '../data/balance';
import { RANKS, TAGS, rankIndex } from './types';

export function validateData(d: GameData): string[] {
  const errors: string[] = [];

  const checkUnique = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`duplicate ${kind} id ${id}`);
      seen.add(id);
    }
  };
  checkUnique('affix', d.affixes.map((a) => a.id));
  checkUnique('gear base', d.gearBases.map((g) => g.id));
  checkUnique('recipe', d.recipes.map((r) => r.id));
  checkUnique('catch', [...d.fish, ...d.ores].map((c) => c.id));
  checkUnique('monster', d.monsters.map((m) => m.id));
  checkUnique('unique skill', d.uniqueSkills.map((u) => u.id));

  const materials = new Set([...d.fish, ...d.ores].map((c) => c.id));
  const bases = new Set(d.gearBases.map((g) => g.id));
  for (const r of d.recipes) {
    if (!bases.has(r.gearBaseId)) errors.push(`recipe ${r.id}: unknown gear base ${r.gearBaseId}`);
    for (const m of Object.keys(r.materials)) {
      if (!materials.has(m)) errors.push(`recipe ${r.id}: unknown material ${m}`);
    }
  }

  if (d.fish.length === 0) errors.push('no fish defined');
  if (d.ores.length === 0) errors.push('no ores defined');
  if (d.affixes.length === 0) errors.push('no affixes defined');

  for (const a of d.affixes) {
    if (a.perTier <= 0) errors.push(`affix ${a.id}: perTier must be positive`);
    if (a.slots.length === 0) errors.push(`affix ${a.id}: no gear slots`);
  }

  for (const rank of RANKS) {
    if (rankIndex(rank) > rankIndex(BALANCE.maxRank)) break;
    if (!d.monsters.some((m) => m.rank === rank && m.boss)) errors.push(`rank ${rank} has no boss`);
    if (!d.monsters.some((m) => m.rank === rank && !m.boss)) errors.push(`rank ${rank} has no normal monsters`);
  }

  for (const tag of TAGS) {
    const p = d.skillParts[tag];
    if (!p || p.actions.length === 0 || p.elements.length === 0 || p.modifiers.length === 0) {
      errors.push(`tag ${tag}: skill parts must list at least one action, element and modifier`);
    }
  }

  return errors;
}

export function assertValidData(d: GameData): void {
  const errors = validateData(d);
  if (errors.length > 0) throw new Error(`Game data is invalid:\n${errors.join('\n')}`);
}
```

- [ ] **Step 15: Run tests to verify they pass**

Run: `npx vitest run tests/core/validate.test.ts tests/data/tagRules.test.ts`
Expected: PASS (11 tests).

- [ ] **Step 16: Type-check and commit**

Run: `npm run typecheck` — expected exit code 0.

```bash
git add game/src/data game/src/core/validate.ts game/tests/core/validate.test.ts game/tests/data/tagRules.test.ts
git commit -m "feat(data): add game data tables and startup validation"
```

---

### Task 5: New-game state

**Files:**
- Create: `game/src/core/state.ts`
- Test: `game/tests/core/state.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { emptyInventory, mergeInventory, newGameState, newId, SAVE_VERSION } from '../../src/core/state';
import { DATA } from '../../src/data';

describe('newGameState', () => {
  it('starts at level 1, rank E, with zeroed tags and four empty hotkeys', () => {
    const s = newGameState(42);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.rngState).toBe(42);
    expect(s.player.level).toBe(1);
    expect(s.player.rank).toBe('E');
    expect(s.player.stats).toEqual({ str: 5, agi: 5, vit: 5, per: 5 });
    expect(s.player.masteries.fishing).toEqual({ level: 1, xp: 0 });
    expect(s.behaviour.tags.stealth).toBe(0);
    expect(s.hotkeys).toEqual([null, null, null, null]);
    expect(Object.keys(s.unique).sort()).toEqual(DATA.uniqueSkills.map((u) => u.id).sort());
  });
});

describe('newId', () => {
  it('gives increasing ids with the given prefix', () => {
    const s = newGameState(1);
    expect(newId(s, 'g')).toBe('g1');
    expect(newId(s, 't')).toBe('t2');
  });
});

describe('mergeInventory', () => {
  it('moves gear and tomes and adds material counts', () => {
    const a = emptyInventory();
    a.materials.copper = 2;
    const b = emptyInventory();
    b.materials.copper = 3;
    b.tomes.push({ id: 't1', affixId: 'keen', tier: 1 });
    mergeInventory(a, b);
    expect(a.materials.copper).toBe(5);
    expect(a.tomes).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/state.test.ts`
Expected: FAIL — cannot find module `../../src/core/state`.

- [ ] **Step 3: Implement `game/src/core/state.ts`**

```ts
import { DATA, type GameData } from '../data';
import { BALANCE } from '../data/balance';
import {
  ACTIVITIES, TAGS,
  type ActivityId, type GameState, type Inventory, type Mastery, type TagId,
} from './types';

export const SAVE_VERSION = 1;

export function emptyInventory(): Inventory {
  return { gear: [], tomes: [], materials: {} };
}

export function mergeInventory(into: Inventory, from: Inventory): void {
  into.gear.push(...from.gear);
  into.tomes.push(...from.tomes);
  for (const [id, qty] of Object.entries(from.materials)) {
    into.materials[id] = (into.materials[id] ?? 0) + qty;
  }
}

export function newId(state: GameState, prefix: string): string {
  return `${prefix}${state.nextId++}`;
}

export function newGameState(seed: number, data: GameData = DATA): GameState {
  const zeroTags = Object.fromEntries(TAGS.map((t) => [t, 0])) as Record<TagId, number>;
  const masteries = Object.fromEntries(
    ACTIVITIES.map((a) => [a, { level: 1, xp: 0 }]),
  ) as Record<ActivityId, Mastery>;

  return {
    version: SAVE_VERSION,
    rngState: seed >>> 0,
    nextId: 1,
    player: {
      level: 1,
      xp: 0,
      statPoints: 0,
      stats: { str: 5, agi: 5, vit: 5, per: 5 },
      rank: 'E',
      masteries,
    },
    behaviour: { tags: { ...zeroTags }, thresholdsHit: { ...zeroTags } },
    unique: Object.fromEntries(
      data.uniqueSkills.map((u) => [u.id, { counters: {}, hintsShown: 0, unlocked: false }]),
    ),
    skills: [],
    hotkeys: Array.from({ length: BALANCE.hotkeySlots }, () => null),
    inventory: emptyInventory(),
    equipped: { weapon: null, armor: null, tool: null },
    loot: { pity: 0, essence: 0 },
    world: { day: 1, gates: [], activeGate: null },
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/state.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/state.ts game/tests/core/state.test.ts
git commit -m "feat(core): add new-game state and inventory helpers"
```

---

### Task 6: Progression (XP, levels, mastery, rank, stat points)

**Files:**
- Create: `game/src/core/progression.ts`
- Test: `game/tests/core/progression.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import {
  addMasteryXp, addPlayerXp, canAttemptTrial, grantXp, nextRank, promote, spendStatPoint, xpToNext,
} from '../../src/core/progression';
import { newGameState } from '../../src/core/state';

const player = () => newGameState(1).player;

describe('xpToNext', () => {
  it('follows floor(50 × level^1.5)', () => {
    expect(xpToNext(1)).toBe(50);
    expect(xpToNext(2)).toBe(141);
    expect(xpToNext(4)).toBe(400);
    expect(xpToNext(9)).toBe(1350);
  });
});

describe('addPlayerXp', () => {
  it('levels up, grants 3 stat points and keeps overflow XP', () => {
    const p = player();
    const notices = addPlayerXp(p, 60);
    expect(p.level).toBe(2);
    expect(p.xp).toBe(10);
    expect(p.statPoints).toBe(3);
    expect(notices).toEqual([{ type: 'levelUp', level: 2 }]);
  });

  it('can gain several levels at once', () => {
    const p = player();
    addPlayerXp(p, 50 + 141);
    expect(p.level).toBe(3);
    expect(p.xp).toBe(0);
  });

  it('announces the rank trial when reaching the next rank level', () => {
    const p = player();
    p.level = 9;
    const notices = addPlayerXp(p, 1350);
    expect(notices).toContainEqual({ type: 'trialAvailable', rank: 'D' });
  });

  it('does not announce trials above the first-version max rank (D)', () => {
    const p = player();
    p.rank = 'D';
    p.level = 19;
    const notices = addPlayerXp(p, xpToNext(19));
    expect(p.level).toBe(20);
    expect(notices.some((n) => n.type === 'trialAvailable')).toBe(false);
  });
});

describe('mastery', () => {
  it('levels the activity and stops at 30', () => {
    const p = player();
    p.masteries.fishing.level = 29;
    const notices = addMasteryXp(p, 'fishing', 10_000_000);
    expect(p.masteries.fishing.level).toBe(30);
    expect(notices).toContainEqual({ type: 'masteryUp', activity: 'fishing', level: 30 });
  });

  it('grantXp feeds both the activity and the overall level', () => {
    const p = player();
    const notices = grantXp(p, 'mining', 50);
    expect(notices[0]).toEqual({ type: 'xp', activity: 'mining', amount: 50 });
    expect(p.masteries.mining.level).toBe(2);
    expect(p.level).toBe(2);
  });
});

describe('rank', () => {
  it('nextRank walks E→S and stops', () => {
    expect(nextRank('E')).toBe('D');
    expect(nextRank('S')).toBeNull();
  });

  it('needs the level before a trial can promote', () => {
    const p = player();
    expect(canAttemptTrial(p)).toBe(false);
    expect(promote(p)).toEqual([]);
    p.level = 10;
    expect(canAttemptTrial(p)).toBe(true);
    expect(promote(p)).toEqual([{ type: 'rankUp', rank: 'D' }]);
    expect(p.rank).toBe('D');
  });

  it('cannot promote past the first-version max rank', () => {
    const p = player();
    p.rank = 'D';
    p.level = 25;
    expect(canAttemptTrial(p)).toBe(false);
  });
});

describe('spendStatPoint', () => {
  it('refuses with no points, spends one otherwise', () => {
    const p = player();
    expect(spendStatPoint(p, 'str')).toEqual({ ok: false, reason: 'No stat points to spend.' });
    p.statPoints = 1;
    expect(spendStatPoint(p, 'str').ok).toBe(true);
    expect(p.stats.str).toBe(6);
    expect(p.statPoints).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/progression.test.ts`
Expected: FAIL — cannot find module `../../src/core/progression`.

- [ ] **Step 3: Implement `game/src/core/progression.ts`**

```ts
import { BALANCE } from '../data/balance';
import { fail, ok, type Notice, type Result } from './notices';
import { RANKS, rankIndex, type ActivityId, type PlayerState, type Rank, type StatId } from './types';

export function xpToNext(level: number): number {
  return Math.floor(50 * Math.pow(level, 1.5));
}

export function nextRank(rank: Rank): Rank | null {
  return RANKS[rankIndex(rank) + 1] ?? null;
}

function withinMaxRank(rank: Rank): boolean {
  return rankIndex(rank) <= rankIndex(BALANCE.maxRank);
}

export function addPlayerXp(p: PlayerState, amount: number): Notice[] {
  const notices: Notice[] = [];
  p.xp += amount;
  while (p.level < BALANCE.maxLevel && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level += 1;
    p.statPoints += BALANCE.statPointsPerLevel;
    notices.push({ type: 'levelUp', level: p.level });
    const next = nextRank(p.rank);
    if (next && withinMaxRank(next) && p.level === BALANCE.rankLevels[next]) {
      notices.push({ type: 'trialAvailable', rank: next });
    }
  }
  return notices;
}

export function addMasteryXp(p: PlayerState, activity: ActivityId, amount: number): Notice[] {
  const notices: Notice[] = [];
  const m = p.masteries[activity];
  m.xp += amount;
  while (m.level < BALANCE.maxMastery && m.xp >= xpToNext(m.level)) {
    m.xp -= xpToNext(m.level);
    m.level += 1;
    notices.push({ type: 'masteryUp', activity, level: m.level });
  }
  return notices;
}

/** One action's XP goes to the activity's mastery and to the overall level. */
export function grantXp(p: PlayerState, activity: ActivityId, amount: number): Notice[] {
  return [
    { type: 'xp', activity, amount },
    ...addMasteryXp(p, activity, amount),
    ...addPlayerXp(p, amount),
  ];
}

export function canAttemptTrial(p: PlayerState): boolean {
  const next = nextRank(p.rank);
  return next !== null && withinMaxRank(next) && p.level >= BALANCE.rankLevels[next];
}

/** Called when a trial gate of the player's current rank is cleared. */
export function promote(p: PlayerState): Notice[] {
  if (!canAttemptTrial(p)) return [];
  p.rank = nextRank(p.rank)!;
  return [{ type: 'rankUp', rank: p.rank }];
}

export function spendStatPoint(p: PlayerState, stat: StatId): Result {
  if (p.statPoints <= 0) return fail('No stat points to spend.');
  p.statPoints -= 1;
  p.stats[stat] += 1;
  return ok(undefined);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/progression.test.ts`
Expected: PASS (11 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/progression.ts game/tests/core/progression.test.ts
git commit -m "feat(core): add XP, levels, mastery, rank and stat points"
```

---

### Task 7: Behaviour tag thresholds

**Files:**
- Create: `game/src/core/behaviour.ts`
- Test: `game/tests/core/behaviour.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { applyTags } from '../../src/core/behaviour';
import { newGameState } from '../../src/core/state';

const behaviour = () => newGameState(1).behaviour;

describe('applyTags', () => {
  it('adds points without crossing anything below 100', () => {
    const b = behaviour();
    expect(applyTags(b, { stealth: 99 })).toEqual([]);
    expect(b.tags.stealth).toBe(99);
  });

  it('reports a tag once when it crosses 100', () => {
    const b = behaviour();
    applyTags(b, { stealth: 99 });
    expect(applyTags(b, { stealth: 3 })).toEqual(['stealth']);
    expect(applyTags(b, { stealth: 3 })).toEqual([]);
  });

  it('reports one entry per threshold crossed in a single jump', () => {
    const b = behaviour();
    expect(applyTags(b, { water: 350 })).toEqual(['water', 'water']);
    expect(b.thresholdsHit.water).toBe(2);
  });

  it('stops after the last threshold (700)', () => {
    const b = behaviour();
    expect(applyTags(b, { earth: 5000 })).toHaveLength(3);
    expect(applyTags(b, { earth: 5000 })).toEqual([]);
  });

  it('handles several tags in one call', () => {
    const b = behaviour();
    expect(applyTags(b, { stealth: 100, evasion: 100 }).sort()).toEqual(['evasion', 'stealth']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/behaviour.test.ts`
Expected: FAIL — cannot find module `../../src/core/behaviour`.

- [ ] **Step 3: Implement `game/src/core/behaviour.ts`**

```ts
import { BALANCE } from '../data/balance';
import { TAGS, type BehaviourState, type TagId } from './types';

/**
 * Adds tag points. Returns one entry per threshold crossed, in tag order,
 * so the caller can generate one skill per entry.
 */
export function applyTags(b: BehaviourState, gains: Partial<Record<TagId, number>>): TagId[] {
  const crossed: TagId[] = [];
  const thresholds = BALANCE.tagThresholds;
  for (const tag of TAGS) {
    const gain = gains[tag];
    if (!gain) continue;
    b.tags[tag] += gain;
    while (b.thresholdsHit[tag] < thresholds.length && b.tags[tag] >= thresholds[b.thresholdsHit[tag]]!) {
      b.thresholdsHit[tag] += 1;
      crossed.push(tag);
    }
  }
  return crossed;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/behaviour.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/behaviour.ts game/tests/core/behaviour.test.ts
git commit -m "feat(core): track behaviour tags and thresholds"
```

---

### Task 8: Generated skills and skill stats

**Files:**
- Create: `game/src/core/skills/generator.ts`, `game/src/core/skills/stats.ts`
- Test: `game/tests/core/skills/generator.test.ts`, `game/tests/core/skills/stats.test.ts`

- [ ] **Step 1: Write the failing generator test**

```ts
import { describe, expect, it } from 'vitest';
import { candidateSkills, generateSkill, rankTags, skillName } from '../../../src/core/skills/generator';
import { Rng } from '../../../src/core/rng';
import { newGameState } from '../../../src/core/state';
import { SKILL_PARTS } from '../../../src/data/skillParts';
import type { Skill, TagId } from '../../../src/core/types';

function tags(values: Partial<Record<TagId, number>>): Record<TagId, number> {
  return { ...newGameState(1).behaviour.tags, ...values };
}

const owned = (name: string): Skill => ({
  id: 'x', name, source: 'generated', action: 'Strike', element: 'none', modifier: null, uses: 0, level: 1,
});

describe('rankTags', () => {
  it('sorts by points and breaks ties by tag order', () => {
    expect(rankTags(tags({ water: 50, earth: 20 })).slice(0, 4)).toEqual(['water', 'earth', 'stealth', 'aggression']);
  });
});

describe('skillName', () => {
  it('leaves out the element when it is none', () => {
    expect(skillName({ action: 'Strike', element: 'none', modifier: 'Chain' })).toBe('Chain Strike');
    expect(skillName({ action: 'Burst', element: 'Tide', modifier: 'Lingering' })).toBe('Lingering Tide Burst');
  });
});

describe('candidateSkills', () => {
  it('takes the action from the crossing tag and element/modifier from the next two other tags', () => {
    const c = candidateSkills('stealth', tags({ stealth: 100, water: 50, earth: 20 }), SKILL_PARTS);
    expect(c).toHaveLength(4);
    for (const r of c) {
      expect(['Strike', 'Trap']).toContain(r.action);
      expect(['Tide', 'Frost']).toContain(r.element);
      expect(r.modifier).toBe('Piercing');
    }
  });
});

describe('generateSkill', () => {
  const t = tags({ stealth: 100, water: 50, earth: 20 });

  it('is deterministic for a seed', () => {
    const a = generateSkill('stealth', t, [], SKILL_PARTS, new Rng(5));
    const b = generateSkill('stealth', t, [], SKILL_PARTS, new Rng(5));
    expect(a).toEqual(b);
    expect(a.kind).toBe('new');
  });

  it('skips skills the player already owns', () => {
    const own = [owned('Piercing Tide Strike'), owned('Piercing Frost Strike'), owned('Piercing Tide Trap')];
    const out = generateSkill('stealth', t, own, SKILL_PARTS, new Rng(1));
    expect(out).toEqual({ kind: 'new', name: 'Piercing Frost Trap', recipe: { action: 'Trap', element: 'Frost', modifier: 'Piercing' } });
  });

  it('empowers the first candidate when every combination is owned', () => {
    const own = ['Piercing Tide Strike', 'Piercing Frost Strike', 'Piercing Tide Trap', 'Piercing Frost Trap'].map(owned);
    expect(generateSkill('stealth', t, own, SKILL_PARTS, new Rng(1))).toEqual({ kind: 'empower', name: 'Piercing Tide Strike' });
  });
});
```

- [ ] **Step 2: Write the failing stats test**

```ts
import { describe, expect, it } from 'vitest';
import { levelForUses, skillStats } from '../../../src/core/skills/stats';
import type { Skill } from '../../../src/core/types';

const skill = (over: Partial<Skill>): Skill => ({
  id: 's1', name: 'Test', source: 'generated', action: 'Strike', element: 'none', modifier: null, uses: 0, level: 1, ...over,
});

describe('skillStats', () => {
  it('uses the action base values at level 1', () => {
    expect(skillStats(skill({}))).toEqual({ power: 20, cooldownMs: 4000 });
  });

  it('adds 10% power and 3% shorter cooldown per level', () => {
    expect(skillStats(skill({ level: 3 }))).toEqual({ power: 24, cooldownMs: 3760 });
  });

  it('Quick cuts the cooldown by a quarter', () => {
    expect(skillStats(skill({ modifier: 'Quick' })).cooldownMs).toBe(3000);
  });
});

describe('levelForUses', () => {
  it('gains a level every 25 uses and caps at 10', () => {
    expect(levelForUses(0)).toBe(1);
    expect(levelForUses(24)).toBe(1);
    expect(levelForUses(25)).toBe(2);
    expect(levelForUses(10_000)).toBe(10);
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/core/skills`
Expected: FAIL — cannot find the `skills/generator` and `skills/stats` modules.

- [ ] **Step 4: Implement `game/src/core/skills/generator.ts`**

```ts
import type { TagParts } from '../../data/skillParts';
import type { Rng } from '../rng';
import { TAGS, type Skill, type SkillAction, type SkillElement, type SkillModifier, type TagId } from '../types';

export interface SkillRecipe {
  action: SkillAction;
  element: SkillElement;
  modifier: SkillModifier;
}

export type GenerateOutcome =
  | { kind: 'new'; name: string; recipe: SkillRecipe }
  | { kind: 'empower'; name: string };

export function rankTags(tags: Record<TagId, number>): TagId[] {
  return [...TAGS].sort((a, b) => tags[b] - tags[a] || TAGS.indexOf(a) - TAGS.indexOf(b));
}

export function skillName(r: { action: SkillAction; element: SkillElement; modifier: SkillModifier | null }): string {
  return [r.modifier, r.element === 'none' ? null : r.element, r.action].filter(Boolean).join(' ');
}

/** Every combination: action from `source`, element from the strongest other tag, modifier from the next. */
export function candidateSkills(
  source: TagId,
  tags: Record<TagId, number>,
  parts: Record<TagId, TagParts>,
): SkillRecipe[] {
  const [second, third] = rankTags(tags).filter((t) => t !== source) as [TagId, TagId];
  const out: SkillRecipe[] = [];
  for (const action of parts[source].actions) {
    for (const element of parts[second].elements) {
      for (const modifier of parts[third].modifiers) out.push({ action, element, modifier });
    }
  }
  return out;
}

export function generateSkill(
  source: TagId,
  tags: Record<TagId, number>,
  owned: readonly Skill[],
  parts: Record<TagId, TagParts>,
  rng: Rng,
): GenerateOutcome {
  const candidates = candidateSkills(source, tags, parts);
  const ownedNames = new Set(owned.map((s) => s.name));
  const fresh = candidates.filter((c) => !ownedNames.has(skillName(c)));
  if (fresh.length > 0) {
    const recipe = rng.pick(fresh);
    return { kind: 'new', name: skillName(recipe), recipe };
  }
  return { kind: 'empower', name: skillName(candidates[0]!) };
}
```

Note on the "skips owned skills" test: the four candidates in order are Strike/Tide, Strike/Frost, Trap/Tide, Trap/Frost; with three owned, only Trap/Frost remains, so the result does not depend on the seed.

- [ ] **Step 5: Implement `game/src/core/skills/stats.ts`**

```ts
import { BALANCE } from '../../data/balance';
import { ACTION_STATS } from '../../data/skillParts';
import type { Skill } from '../types';

export function skillStats(s: Skill): { power: number; cooldownMs: number } {
  const base = ACTION_STATS[s.action];
  const power = Math.round(base.power * (1 + 0.1 * (s.level - 1)));
  let cooldown = base.cooldownMs * Math.max(0.5, 1 - 0.03 * (s.level - 1));
  if (s.modifier === 'Quick') cooldown *= 0.75;
  return { power, cooldownMs: Math.round(cooldown) };
}

export function levelForUses(uses: number): number {
  return Math.min(BALANCE.maxSkillLevel, 1 + Math.floor(uses / BALANCE.skillUsesPerLevel));
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/core/skills`
Expected: PASS (10 tests).

- [ ] **Step 7: Commit**

```bash
git add game/src/core/skills game/tests/core/skills
git commit -m "feat(core): generate skills from behaviour tags"
```

---

### Task 9: Unique skills (hidden triggers and hints)

**Files:**
- Create: `game/src/core/skills/unique.ts`
- Test: `game/tests/core/skills/unique.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { trackUnique } from '../../../src/core/skills/unique';
import { newGameState } from '../../../src/core/state';
import { UNIQUE_SKILLS } from '../../../src/data/uniqueSkills';
import type { TrackedEvent } from '../../../src/core/events';

function run(events: TrackedEvent[], inGate = false) {
  const states = newGameState(1).unique;
  const hints: string[] = [];
  const unlocked: string[] = [];
  for (const e of events) {
    const out = trackUnique(states, UNIQUE_SKILLS, e, { inGate });
    hints.push(...out.hints.map((h) => (h.type === 'hint' ? h.uniqueId : '')));
    unlocked.push(...out.unlocked.map((u) => u.id));
  }
  return { states, hints, unlocked };
}

const fish = (count: number): TrackedEvent[] => Array.from({ length: count }, () => ({ type: 'FishCaught', waitMs: 100 }));

describe('Patient Angler', () => {
  it('hints at 10 and 16 fish in a row and unlocks at 20', () => {
    expect(run(fish(9)).hints).toEqual([]);
    expect(run(fish(10)).hints).toEqual(['patient_angler']);
    expect(run(fish(16)).hints).toEqual(['patient_angler', 'patient_angler']);
    const done = run(fish(20));
    expect(done.unlocked).toEqual(['patient_angler']);
    expect(done.states.patient_angler!.unlocked).toBe(true);
  });

  it('resets the streak when a bite is missed', () => {
    const r = run([...fish(15), { type: 'BiteMissed' }, ...fish(15)]);
    expect(r.unlocked).toEqual([]);
    expect(r.states.patient_angler!.counters.streak).toBe(15);
  });

  it('does not unlock twice', () => {
    expect(run(fish(45)).unlocked).toEqual(['patient_angler']);
  });
});

describe('Untouched', () => {
  it('unlocks on a gate cleared without damage', () => {
    expect(run([{ type: 'GateEntered', gateId: 'g' }, { type: 'GateCleared' }]).unlocked).toEqual(['untouched']);
  });

  it('does not unlock if damage was taken', () => {
    const r = run([{ type: 'GateEntered', gateId: 'g' }, { type: 'DamageTaken', amount: 3 }, { type: 'GateCleared' }]);
    expect(r.unlocked).toEqual([]);
  });
});

describe('Deep Vein', () => {
  it('only counts ore mined inside gates', () => {
    const ore = Array.from({ length: 30 }, (): TrackedEvent => ({ type: 'OreMined' }));
    expect(run(ore, false).unlocked).toEqual([]);
    expect(run(ore, true).unlocked).toEqual(['deep_vein']);
  });
});

describe('Tempered Hand', () => {
  it('needs 10 applies and 5 combines; extra applies do not count', () => {
    const applies = Array.from({ length: 30 }, (): TrackedEvent => ({ type: 'TomeApplied' }));
    const combines = Array.from({ length: 5 }, (): TrackedEvent => ({ type: 'TomesCombined' }));
    expect(run(applies).unlocked).toEqual([]);
    expect(run([...applies, ...combines]).unlocked).toEqual(['tempered_hand']);
  });
});

describe('Unbroken Chain', () => {
  it('unlocks after 10 kills each within 2 s', () => {
    const kill = (ms: number): TrackedEvent => ({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: ms });
    const chain = [kill(9000), ...Array.from({ length: 9 }, () => kill(1000))];
    expect(run(chain).unlocked).toEqual(['unbroken_chain']);
    expect(run([...chain.slice(0, 5), kill(5000), ...chain.slice(5)]).unlocked).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/skills/unique.test.ts`
Expected: FAIL — cannot find module `skills/unique`.

- [ ] **Step 3: Implement `game/src/core/skills/unique.ts`**

```ts
import type { UniqueContext, UniqueSkillDef } from '../../data/uniqueSkills';
import type { TrackedEvent } from '../events';
import type { Notice } from '../notices';
import type { UniqueState } from '../types';

const HINT_AT = [0.5, 0.8];

export function trackUnique(
  states: Record<string, UniqueState>,
  defs: readonly UniqueSkillDef[],
  e: TrackedEvent,
  ctx: UniqueContext,
): { unlocked: UniqueSkillDef[]; hints: Notice[] } {
  const unlocked: UniqueSkillDef[] = [];
  const hints: Notice[] = [];
  for (const def of defs) {
    const st = states[def.id];
    if (!st || st.unlocked) continue;
    def.update(st.counters, e, ctx);
    const p = def.progress(st.counters);
    if (p >= 1) {
      st.unlocked = true;
      unlocked.push(def);
      continue;
    }
    while (st.hintsShown < HINT_AT.length && p >= HINT_AT[st.hintsShown]!) {
      hints.push({ type: 'hint', uniqueId: def.id, text: def.hints[st.hintsShown as 0 | 1] });
      st.hintsShown += 1;
    }
  }
  return { unlocked, hints };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/skills/unique.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/skills/unique.ts game/tests/core/skills/unique.test.ts
git commit -m "feat(core): track unique skill triggers and hints"
```

---

### Task 10: Rarity weights and catch rolls

**Files:**
- Create: `game/src/core/loot/rarity.ts`, `game/src/core/loot/catch.ts`
- Test: `game/tests/core/loot/rarity.test.ts`, `game/tests/core/loot/catch.test.ts`

- [ ] **Step 1: Write the failing rarity test**

```ts
import { describe, expect, it } from 'vitest';
import { rarityWeights, rollRarity } from '../../../src/core/loot/rarity';
import { Rng } from '../../../src/core/rng';

const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

describe('rarityWeights', () => {
  it('equals the base table with no luck', () => {
    expect(rarityWeights(0)).toEqual({ common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 });
  });

  it('moves 0.2 points per Luck from Common to the others, in proportion', () => {
    const w = rarityWeights(50);
    expect(w.common).toBeCloseTo(50);
    expect(w.uncommon).toBeCloseTo(31.25);
    expect(w.rare).toBeCloseTo(12.5);
    expect(w.legendary).toBeCloseTo(1.25);
    expect(sum(w)).toBeCloseTo(100);
  });

  it('caps the shift at 30 points', () => {
    expect(rarityWeights(1000).common).toBeCloseTo(30);
  });
});

describe('rollRarity', () => {
  it('matches the base odds over many rolls', () => {
    const rng = new Rng(11);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 20000; i++) {
      const r = rollRarity(rng, 0);
      counts[r] = (counts[r] ?? 0) + 1;
    }
    expect(counts.common! / 20000).toBeGreaterThan(0.58);
    expect(counts.common! / 20000).toBeLessThan(0.62);
    expect(counts.rare! / 20000).toBeGreaterThan(0.09);
    expect(counts.rare! / 20000).toBeLessThan(0.11);
  });
});
```

- [ ] **Step 2: Write the failing catch test**

```ts
import { describe, expect, it } from 'vitest';
import { availableCatches, rollCatch } from '../../../src/core/loot/catch';
import { Rng } from '../../../src/core/rng';
import { FISH } from '../../../src/data/catches';

describe('availableCatches', () => {
  it('hides catches above the mastery level', () => {
    expect(availableCatches(FISH, 1).map((f) => f.id)).toEqual(['minnow', 'carp']);
  });
});

describe('rollCatch', () => {
  it('never returns a fish the player cannot catch yet', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 2000; i++) expect(['minnow', 'carp']).toContain(rollCatch(FISH, 1, 0, rng).id);
  });

  it('more Luck means more tier-3 catches', () => {
    const count = (luck: number) => {
      const rng = new Rng(8);
      let rare = 0;
      for (let i = 0; i < 20000; i++) if (rollCatch(FISH, 30, luck, rng).tier === 3) rare++;
      return rare;
    };
    expect(count(100)).toBeGreaterThan(count(0) * 2);
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/core/loot`
Expected: FAIL — cannot find `loot/rarity` and `loot/catch`.

- [ ] **Step 4: Implement `game/src/core/loot/rarity.ts`**

```ts
import { BALANCE } from '../../data/balance';
import type { Rng } from '../rng';
import { RARITIES, type Rarity } from '../types';

/** Base rarity weights (sum 100) with Luck moving weight off Common, in proportion to the other weights. */
export function rarityWeights(luck: number): Record<Rarity, number> {
  const base = BALANCE.rarityWeights;
  const shift = Math.min(Math.max(0, luck) * BALANCE.luckShiftPerPoint, BALANCE.maxLuckShift);
  const othersTotal = 100 - base.common;
  const w: Record<Rarity, number> = { ...base, common: base.common - shift };
  for (const r of ['uncommon', 'rare', 'epic', 'legendary'] as const) {
    w[r] = base[r] + (shift * base[r]) / othersTotal;
  }
  return w;
}

export function rollRarity(rng: Rng, luck: number): Rarity {
  const w = rarityWeights(luck);
  return rng.weighted(RARITIES.map((r) => ({ item: r, weight: w[r] })));
}
```

- [ ] **Step 5: Implement `game/src/core/loot/catch.ts`**

```ts
import { BALANCE } from '../../data/balance';
import type { CatchDef } from '../../data/catches';
import type { Rng } from '../rng';

export function availableCatches(table: readonly CatchDef[], mastery: number): CatchDef[] {
  return table.filter((c) => c.masteryRequired <= mastery);
}

/** Picks a fish or ore. Luck raises the weight of higher tiers. */
export function rollCatch(table: readonly CatchDef[], mastery: number, luck: number, rng: Rng): CatchDef {
  const pool = availableCatches(table, mastery);
  return rng.weighted(
    pool.map((c) => ({
      item: c,
      weight: c.weight * (1 + Math.max(0, luck) * BALANCE.catchLuckPerPoint * (c.tier - 1)),
    })),
  );
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/core/loot`
Expected: PASS (7 tests).

- [ ] **Step 7: Commit**

```bash
git add game/src/core/loot game/tests/core/loot
git commit -m "feat(core): add rarity weights with Luck and catch rolls"
```

---

### Task 11: Tome rarity with pity

**Files:**
- Create: `game/src/core/loot/tomes.ts`
- Test: `game/tests/core/loot/tomes.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { HIGH_RARITIES, pickAffixForRarity, rollTomeRarity } from '../../../src/core/loot/tomes';
import { Rng } from '../../../src/core/rng';
import { AFFIXES } from '../../../src/data/affixes';

/** An Rng that always rolls 0.999: the unluckiest possible player. */
class UnluckyRng extends Rng {
  override next(): number {
    return 0.999;
  }
}

describe('rollTomeRarity', () => {
  it('counts misses and resets after a Rare-or-better tome', () => {
    const loot = { pity: 0 };
    const rng = new Rng(21);
    for (let i = 0; i < 500; i++) {
      const before = loot.pity;
      const r = rollTomeRarity(loot, 0, rng);
      if (HIGH_RARITIES.includes(r)) expect(loot.pity).toBe(0);
      else expect(loot.pity).toBe(before + 1);
    }
  });

  it('guarantees Rare-or-better on the 40th roll for the unluckiest player', () => {
    const loot = { pity: 0 };
    const rng = new UnluckyRng(1);
    const rolls = Array.from({ length: 40 }, () => rollTomeRarity(loot, 0, rng));
    expect(rolls.slice(0, 39).every((r) => !HIGH_RARITIES.includes(r))).toBe(true);
    expect(HIGH_RARITIES).toContain(rolls[39]);
  });

  it('never goes more than 40 rolls without a Rare-or-better tome', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const loot = { pity: 0 };
      const rng = new Rng(seed);
      let gap = 0;
      for (let i = 0; i < 5000; i++) {
        gap++;
        if (HIGH_RARITIES.includes(rollTomeRarity(loot, 0, rng))) {
          expect(gap).toBeLessThanOrEqual(40);
          gap = 0;
        }
      }
    }
  });
});

describe('pickAffixForRarity', () => {
  it('picks an affix of the rolled rarity', () => {
    expect(pickAffixForRarity(AFFIXES, 'epic', new Rng(1)).id).toBe('tempest');
  });

  it('falls back to a lower rarity when none exists', () => {
    const noEpic = AFFIXES.filter((a) => a.rarity !== 'epic');
    expect(pickAffixForRarity(noEpic, 'epic', new Rng(1)).rarity).toBe('rare');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/loot/tomes.test.ts`
Expected: FAIL — cannot find module `loot/tomes`.

- [ ] **Step 3: Implement `game/src/core/loot/tomes.ts`**

```ts
import type { AffixDef } from '../../data/affixes';
import { BALANCE } from '../../data/balance';
import type { Rng } from '../rng';
import { RARITIES, rarityIndex, type Rarity } from '../types';
import { rarityWeights } from './rarity';

export const HIGH_RARITIES: readonly Rarity[] = ['rare', 'epic', 'legendary'];
const LOW_RARITIES: readonly Rarity[] = ['common', 'uncommon'];

/**
 * Rolls a tome's rarity. Each miss (Common/Uncommon) adds pityStepPct to the
 * Rare-or-better chance; the pityLimit-th roll since the last hit is guaranteed.
 */
export function rollTomeRarity(loot: { pity: number }, luck: number, rng: Rng): Rarity {
  const w = rarityWeights(luck);
  const guaranteed = loot.pity >= BALANCE.pityLimit - 1;
  const baseHigh = (w.rare + w.epic + w.legendary) / 100;
  const chance = guaranteed ? 1 : Math.min(1, baseHigh + (loot.pity * BALANCE.pityStepPct) / 100);
  const high = rng.chance(chance);
  const pool = high ? HIGH_RARITIES : LOW_RARITIES;
  const rarity = rng.weighted(pool.map((r) => ({ item: r, weight: w[r] })));
  loot.pity = high ? 0 : loot.pity + 1;
  return rarity;
}

/** Picks an affix of the given rarity, falling back to the next lower rarity if none exists. */
export function pickAffixForRarity(affixes: readonly AffixDef[], rarity: Rarity, rng: Rng): AffixDef {
  for (let i = rarityIndex(rarity); i >= 0; i--) {
    const pool = affixes.filter((a) => a.rarity === RARITIES[i]);
    if (pool.length > 0) return rng.pick(pool);
  }
  throw new Error(`No affix at or below rarity ${rarity}`);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/loot/tomes.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/loot/tomes.ts game/tests/core/loot/tomes.test.ts
git commit -m "feat(core): roll tome rarity with a pity counter"
```

---

### Task 12: Gear creation and random affixes

**Files:**
- Create: `game/src/core/items/gear.ts`
- Test: `game/tests/core/items/gear.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { freeSlots, gearName, makeGear, rollGear, rollGearAffixes } from '../../../src/core/items/gear';
import { Rng } from '../../../src/core/rng';
import { AFFIXES } from '../../../src/data/affixes';
import { GEAR_BASES } from '../../../src/data/gear';

const base = (id: string) => GEAR_BASES.find((b) => b.id === id)!;

describe('rollGearAffixes', () => {
  it('leaves one slot free: Common gets none, Legendary gets three', () => {
    expect(rollGearAffixes(base('iron_sword'), 'common', AFFIXES, new Rng(1))).toEqual([]);
    const legendary = rollGearAffixes(base('iron_sword'), 'legendary', AFFIXES, new Rng(1));
    expect(legendary).toHaveLength(3);
    expect(new Set(legendary.map((a) => a.affixId)).size).toBe(3);
  });

  it('only rolls affixes allowed on the slot and not above the gear rarity', () => {
    for (let seed = 1; seed < 200; seed++) {
      for (const a of rollGearAffixes(base('iron_pickaxe'), 'rare', AFFIXES, new Rng(seed))) {
        const def = AFFIXES.find((d) => d.id === a.affixId)!;
        expect(def.slots).toContain('tool');
        expect(['common', 'uncommon', 'rare']).toContain(def.rarity);
      }
    }
  });
});

describe('makeGear', () => {
  it('names gear by rarity and counts free slots', () => {
    const g = makeGear('g1', base('iron_sword'), 'rare', [{ affixId: 'keen', tier: 1 }]);
    expect(g.name).toBe('Rare Iron Sword');
    expect(freeSlots(g)).toBe(1);
    expect(gearName(base('iron_sword'), 'common')).toBe('Iron Sword');
  });
});

describe('rollGear', () => {
  it('only drops weapons or armor up to the given tier', () => {
    for (let seed = 1; seed < 100; seed++) {
      const g = rollGear('g1', GEAR_BASES, 1, 0, AFFIXES, new Rng(seed));
      expect(['copper_sword', 'copper_armor']).toContain(g.baseId);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/items/gear.test.ts`
Expected: FAIL — cannot find module `items/gear`.

- [ ] **Step 3: Implement `game/src/core/items/gear.ts`**

```ts
import type { AffixDef } from '../../data/affixes';
import { BALANCE } from '../../data/balance';
import type { GearBase } from '../../data/gear';
import { rollRarity } from '../loot/rarity';
import type { Rng } from '../rng';
import { rarityIndex, type AffixRoll, type Gear, type Rarity } from '../types';

export function affixSlots(rarity: Rarity): number {
  return BALANCE.affixSlots[rarity];
}

export function freeSlots(g: Gear): number {
  return affixSlots(g.rarity) - g.affixes.length;
}

export function gearName(base: GearBase, rarity: Rarity): string {
  if (rarity === 'common') return base.name;
  return `${rarity[0]!.toUpperCase()}${rarity.slice(1)} ${base.name}`;
}

/** Fills all but one affix slot with distinct tier-I affixes, leaving room for a tome. */
export function rollGearAffixes(base: GearBase, rarity: Rarity, affixes: readonly AffixDef[], rng: Rng): AffixRoll[] {
  const count = Math.max(0, affixSlots(rarity) - 1);
  const pool = affixes.filter((a) => a.slots.includes(base.slot) && rarityIndex(a.rarity) <= rarityIndex(rarity));
  const chosen: AffixRoll[] = [];
  while (chosen.length < count && pool.length > 0) {
    const a = rng.pick(pool);
    pool.splice(pool.indexOf(a), 1);
    chosen.push({ affixId: a.id, tier: 1 });
  }
  return chosen;
}

export function makeGear(id: string, base: GearBase, rarity: Rarity, affixes: AffixRoll[]): Gear {
  return { id, baseId: base.id, name: gearName(base, rarity), slot: base.slot, rarity, affixes };
}

/** A monster drop: a random weapon or armor up to `maxTier`, with rolled rarity and affixes. */
export function rollGear(
  id: string,
  bases: readonly GearBase[],
  maxTier: number,
  luck: number,
  affixes: readonly AffixDef[],
  rng: Rng,
): Gear {
  const base = rng.pick(bases.filter((b) => b.tier <= maxTier && b.slot !== 'tool'));
  const rarity = rollRarity(rng, luck);
  return makeGear(id, base, rarity, rollGearAffixes(base, rarity, affixes, rng));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/items/gear.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/items/gear.ts game/tests/core/items/gear.test.ts
git commit -m "feat(core): create gear with rarity and random affixes"
```

---

### Task 13: Anvil rules and smithing checks

**Files:**
- Create: `game/src/core/items/anvil.ts`, `game/src/core/items/smithing.ts`
- Test: `game/tests/core/items/anvil.test.ts`, `game/tests/core/items/smithing.test.ts`

- [ ] **Step 1: Write the failing anvil test**

```ts
import { describe, expect, it } from 'vitest';
import { applyTomeToGear, canBuyTome, combineTomePair, salvageValue } from '../../../src/core/items/anvil';
import { makeGear } from '../../../src/core/items/gear';
import { AFFIXES } from '../../../src/data/affixes';
import { GEAR_BASES } from '../../../src/data/gear';
import type { Tome } from '../../../src/core/types';

const sword = () => makeGear('g1', GEAR_BASES.find((b) => b.id === 'iron_sword')!, 'common', []);
const tome = (affixId: string, tier: 1 | 2 | 3 = 1, id = 't1'): Tome => ({ id, affixId, tier });

describe('applyTomeToGear', () => {
  it('adds the affix into a free slot', () => {
    const g = sword();
    expect(applyTomeToGear(g, tome('keen'), AFFIXES).ok).toBe(true);
    expect(g.affixes).toEqual([{ affixId: 'keen', tier: 1 }]);
  });

  it('refuses when no slot is free', () => {
    const g = sword();
    applyTomeToGear(g, tome('keen'), AFFIXES);
    expect(applyTomeToGear(g, tome('swift'), AFFIXES)).toEqual({ ok: false, reason: 'Iron Sword has no free affix slot.' });
  });

  it('upgrades an existing affix to a higher tier even when slots are full', () => {
    const g = sword();
    applyTomeToGear(g, tome('keen'), AFFIXES);
    expect(applyTomeToGear(g, tome('keen', 2), AFFIXES).ok).toBe(true);
    expect(g.affixes).toEqual([{ affixId: 'keen', tier: 2 }]);
  });

  it('refuses a same-or-lower tier of an affix the gear already has', () => {
    const g = sword();
    applyTomeToGear(g, tome('keen', 2), AFFIXES);
    expect(applyTomeToGear(g, tome('keen', 1), AFFIXES).ok).toBe(false);
  });

  it('refuses an affix that does not fit the gear slot', () => {
    expect(applyTomeToGear(sword(), tome('angler'), AFFIXES)).toEqual({ ok: false, reason: 'Angler cannot be applied to weapon gear.' });
  });
});

describe('combineTomePair', () => {
  it('turns two identical tomes into the next tier', () => {
    expect(combineTomePair(tome('swift', 1, 'a'), tome('swift', 1, 'b'))).toEqual({
      ok: true, value: { affixId: 'swift', tier: 2 }, notices: [],
    });
  });

  it('refuses mismatched tomes, the same tome twice, and tier III', () => {
    expect(combineTomePair(tome('swift', 1, 'a'), tome('keen', 1, 'b')).ok).toBe(false);
    expect(combineTomePair(tome('swift', 1, 'a'), tome('swift', 2, 'b')).ok).toBe(false);
    expect(combineTomePair(tome('swift', 1, 'a'), tome('swift', 1, 'a')).ok).toBe(false);
    expect(combineTomePair(tome('swift', 3, 'a'), tome('swift', 3, 'b'))).toEqual({ ok: false, reason: 'Tier III is the highest tier.' });
  });
});

describe('Essence', () => {
  it('salvages for 1 / 3 / 9', () => {
    expect([1, 2, 3].map((t) => salvageValue(tome('keen', t as 1 | 2 | 3)))).toEqual([1, 3, 9]);
  });

  it('buying needs 20 Essence and a known affix', () => {
    expect(canBuyTome(19, 'keen', AFFIXES)).toEqual({ ok: false, reason: 'Need 20 Essence; you have 19.' });
    expect(canBuyTome(20, 'nope', AFFIXES)).toEqual({ ok: false, reason: 'Unknown affix nope.' });
    expect(canBuyTome(20, 'keen', AFFIXES).ok).toBe(true);
  });
});
```

- [ ] **Step 2: Write the failing smithing test**

```ts
import { describe, expect, it } from 'vitest';
import { checkRecipe, consumeMaterials } from '../../../src/core/items/smithing';
import { RECIPES } from '../../../src/data/recipes';

const recipe = (id: string) => RECIPES.find((r) => r.id === id)!;

describe('checkRecipe', () => {
  it('needs the Smithing level', () => {
    expect(checkRecipe(recipe('iron_sword'), { iron: 99, copper: 99 }, 4)).toEqual({ ok: false, reason: 'Requires Smithing 5.' });
  });

  it('needs every material', () => {
    expect(checkRecipe(recipe('iron_sword'), { iron: 5, copper: 1 }, 5)).toEqual({
      ok: false, reason: 'Not enough copper: need 2, have 1.',
    });
  });

  it('passes with enough of everything', () => {
    expect(checkRecipe(recipe('iron_sword'), { iron: 5, copper: 2 }, 5).ok).toBe(true);
  });
});

describe('consumeMaterials', () => {
  it('removes the recipe materials', () => {
    const mats = { iron: 6, copper: 2 };
    consumeMaterials(mats, recipe('iron_sword'));
    expect(mats).toEqual({ iron: 1, copper: 0 });
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/core/items/anvil.test.ts tests/core/items/smithing.test.ts`
Expected: FAIL — cannot find `items/anvil` and `items/smithing`.

- [ ] **Step 4: Implement `game/src/core/items/anvil.ts`**

```ts
import type { AffixDef } from '../../data/affixes';
import { BALANCE } from '../../data/balance';
import { fail, ok, type Result } from '../notices';
import type { Gear, Tome, TomeTier } from '../types';
import { freeSlots } from './gear';

/** Adds or upgrades the tome's affix on the gear. Only mutates the gear on success. */
export function applyTomeToGear(gear: Gear, tome: Tome, affixes: readonly AffixDef[]): Result {
  const def = affixes.find((a) => a.id === tome.affixId);
  if (!def) return fail(`Unknown affix ${tome.affixId}.`);
  if (!def.slots.includes(gear.slot)) return fail(`${def.name} cannot be applied to ${gear.slot} gear.`);

  const existing = gear.affixes.find((a) => a.affixId === tome.affixId);
  if (existing) {
    if (tome.tier <= existing.tier) {
      return fail(`${gear.name} already has ${def.name} at tier ${existing.tier} or higher.`);
    }
    existing.tier = tome.tier;
    return ok(undefined);
  }
  if (freeSlots(gear) <= 0) return fail(`${gear.name} has no free affix slot.`);
  gear.affixes.push({ affixId: tome.affixId, tier: tome.tier });
  return ok(undefined);
}

export function combineTomePair(a: Tome, b: Tome): Result<{ affixId: string; tier: TomeTier }> {
  if (a.id === b.id) return fail('Pick two different tomes.');
  if (a.affixId !== b.affixId || a.tier !== b.tier) {
    return fail('Only two identical tomes (same affix and tier) can be combined.');
  }
  if (a.tier >= 3) return fail('Tier III is the highest tier.');
  return ok({ affixId: a.affixId, tier: (a.tier + 1) as TomeTier });
}

export function salvageValue(t: Tome): number {
  return BALANCE.essencePerTier[t.tier - 1]!;
}

export function canBuyTome(essence: number, affixId: string, affixes: readonly AffixDef[]): Result {
  if (!affixes.some((a) => a.id === affixId)) return fail(`Unknown affix ${affixId}.`);
  const cost = BALANCE.essenceTomeCost;
  if (essence < cost) return fail(`Need ${cost} Essence; you have ${essence}.`);
  return ok(undefined);
}
```

- [ ] **Step 5: Implement `game/src/core/items/smithing.ts`**

```ts
import type { RecipeDef } from '../../data/recipes';
import { fail, ok, type Result } from '../notices';

export function checkRecipe(recipe: RecipeDef, materials: Record<string, number>, smithingLevel: number): Result {
  if (smithingLevel < recipe.masteryRequired) return fail(`Requires Smithing ${recipe.masteryRequired}.`);
  for (const [id, need] of Object.entries(recipe.materials)) {
    const have = materials[id] ?? 0;
    if (have < need) return fail(`Not enough ${id}: need ${need}, have ${have}.`);
  }
  return ok(undefined);
}

export function consumeMaterials(materials: Record<string, number>, recipe: RecipeDef): void {
  for (const [id, need] of Object.entries(recipe.materials)) {
    materials[id] = (materials[id] ?? 0) - need;
  }
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/core/items`
Expected: PASS (all items tests, 17 in total including Task 12).

- [ ] **Step 7: Commit**

```bash
git add game/src/core/items/anvil.ts game/src/core/items/smithing.ts game/tests/core/items/anvil.test.ts game/tests/core/items/smithing.test.ts
git commit -m "feat(core): add anvil and smithing rules"
```

---

### Task 14: Dungeon generation

**Files:**
- Create: `game/src/core/gates/dungeon.ts`
- Test: `game/tests/core/gates/dungeon.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { distancesFrom, generateDungeon } from '../../../src/core/gates/dungeon';
import { MONSTERS } from '../../../src/data/monsters';

describe('generateDungeon', () => {
  it('is the same for the same seed', () => {
    expect(generateDungeon(77, 'E', MONSTERS)).toEqual(generateDungeon(77, 'E', MONSTERS));
  });

  it('always has 5–8 connected rooms with the boss farthest from the entrance', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const d = generateDungeon(seed, 'D', MONSTERS);
      expect(d.rooms.length).toBeGreaterThanOrEqual(5);
      expect(d.rooms.length).toBeLessThanOrEqual(8);
      const dist = distancesFrom(d.rooms, d.entranceId);
      expect(dist.every((x) => x >= 0)).toBe(true);
      expect(d.bossId).not.toBe(d.entranceId);
      expect(dist[d.bossId]).toBe(Math.max(...dist));
    }
  });

  it('links rooms both ways and only to grid neighbours', () => {
    const d = generateDungeon(5, 'E', MONSTERS);
    for (const room of d.rooms) {
      for (const nId of room.neighbors) {
        const other = d.rooms[nId]!;
        expect(other.neighbors).toContain(room.id);
        expect(Math.abs(other.x - room.x) + Math.abs(other.y - room.y)).toBe(1);
      }
    }
  });

  it('puts the rank boss in the boss room and rank monsters elsewhere', () => {
    const d = generateDungeon(9, 'E', MONSTERS);
    expect(d.rooms[d.bossId]!.monsterIds).toEqual(['slime_king']);
    expect(d.rooms[d.entranceId]!.monsterIds).toEqual([]);
    for (const room of d.rooms.filter((r) => r.kind === 'normal')) {
      expect(room.monsterIds.length).toBeGreaterThanOrEqual(2);
      for (const m of room.monsterIds) expect(['slime', 'wolf']).toContain(m);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/gates/dungeon.test.ts`
Expected: FAIL — cannot find module `gates/dungeon`.

- [ ] **Step 3: Implement `game/src/core/gates/dungeon.ts`**

```ts
import { BALANCE } from '../../data/balance';
import type { MonsterDef } from '../../data/monsters';
import { Rng } from '../rng';
import type { Rank } from '../types';

export interface Room {
  id: number;
  x: number;
  y: number;
  kind: 'entrance' | 'normal' | 'boss';
  neighbors: number[];
  monsterIds: string[];
}

export interface Dungeon {
  seed: number;
  rank: Rank;
  rooms: Room[];
  entranceId: number;
  bossId: number;
}

const DIRS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Breadth-first distances from `start`; -1 means unreachable. */
export function distancesFrom(rooms: readonly Room[], start: number): number[] {
  const dist = rooms.map(() => -1);
  dist[start] = 0;
  const queue = [start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const n of rooms[id]!.neighbors) {
      if (dist[n] === -1) {
        dist[n] = dist[id]! + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

/** Grows a tree of rooms on a grid from the entrance; the farthest room holds the boss. */
export function generateDungeon(seed: number, rank: Rank, monsters: readonly MonsterDef[]): Dungeon {
  const rng = new Rng(seed);
  const count = rng.int(BALANCE.dungeonRooms.min, BALANCE.dungeonRooms.max);
  const rooms: Room[] = [{ id: 0, x: 0, y: 0, kind: 'entrance', neighbors: [], monsterIds: [] }];
  const taken = new Set(['0,0']);

  while (rooms.length < count) {
    const from = rng.pick(rooms);
    const [dx, dy] = rng.pick(DIRS);
    const x = from.x + dx;
    const y = from.y + dy;
    if (taken.has(`${x},${y}`)) continue;
    const room: Room = { id: rooms.length, x, y, kind: 'normal', neighbors: [from.id], monsterIds: [] };
    from.neighbors.push(room.id);
    rooms.push(room);
    taken.add(`${x},${y}`);
  }

  const dist = distancesFrom(rooms, 0);
  const far = Math.max(...dist);
  const bossId = dist.indexOf(far);
  rooms[bossId]!.kind = 'boss';

  const boss = monsters.find((m) => m.rank === rank && m.boss);
  const normals = monsters.filter((m) => m.rank === rank && !m.boss);
  if (!boss || normals.length === 0) throw new Error(`No monsters for rank ${rank}`);

  for (const room of rooms) {
    if (room.kind === 'boss') room.monsterIds = [boss.id];
    else if (room.kind === 'normal') {
      room.monsterIds = Array.from({ length: rng.int(2, 4) }, () => rng.pick(normals).id);
    }
  }

  return { seed, rank, rooms, entranceId: 0, bossId };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/gates/dungeon.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/gates/dungeon.ts game/tests/core/gates/dungeon.test.ts
git commit -m "feat(core): generate seeded gate dungeons"
```

---

### Task 15: Daily gate spawning

**Files:**
- Create: `game/src/core/gates/spawner.ts`
- Test: `game/tests/core/gates/spawner.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { rollDailyGates } from '../../../src/core/gates/spawner';
import { Rng } from '../../../src/core/rng';

const ids = () => {
  let n = 0;
  return () => `gate${++n}`;
};

describe('rollDailyGates', () => {
  it('opens 1–2 gates on distinct spawn points', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const gates = rollDailyGates('E', ['a', 'b', 'c'], new Rng(seed), ids());
      expect(gates.length).toBeGreaterThanOrEqual(1);
      expect(gates.length).toBeLessThanOrEqual(2);
      expect(new Set(gates.map((g) => g.spawnPointId)).size).toBe(gates.length);
      for (const g of gates) expect(g.trial).toBe(false);
    }
  });

  it('opens nothing without spawn points', () => {
    expect(rollDailyGates('E', [], new Rng(1), ids())).toEqual([]);
  });

  it('is one rank higher about a quarter of the time', () => {
    let higher = 0;
    let total = 0;
    for (let seed = 1; seed <= 400; seed++) {
      for (const g of rollDailyGates('E', ['a', 'b', 'c'], new Rng(seed), ids())) {
        total++;
        if (g.rank === 'D') higher++;
      }
    }
    expect(higher / total).toBeGreaterThan(0.18);
    expect(higher / total).toBeLessThan(0.32);
  });

  it('never goes above the first-version max rank', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const g of rollDailyGates('D', ['a', 'b'], new Rng(seed), ids())) expect(g.rank).toBe('D');
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/gates/spawner.test.ts`
Expected: FAIL — cannot find module `gates/spawner`.

- [ ] **Step 3: Implement `game/src/core/gates/spawner.ts`**

```ts
import { BALANCE } from '../../data/balance';
import { nextRank } from '../progression';
import type { Rng } from '../rng';
import { rankIndex, type Gate, type Rank } from '../types';

export function rollDailyGates(
  playerRank: Rank,
  spawnPointIds: readonly string[],
  rng: Rng,
  makeId: () => string,
): Gate[] {
  const free = [...spawnPointIds];
  const count = rng.int(BALANCE.gatesPerDay.min, BALANCE.gatesPerDay.max);
  const gates: Gate[] = [];
  while (gates.length < count && free.length > 0) {
    const spawnPointId = rng.pick(free);
    free.splice(free.indexOf(spawnPointId), 1);
    let rank = playerRank;
    if (rng.chance(BALANCE.gateRankUpChance)) {
      const up = nextRank(playerRank);
      if (up && rankIndex(up) <= rankIndex(BALANCE.maxRank)) rank = up;
    }
    gates.push({ id: makeId(), rank, seed: rng.int(1, 2147483646), spawnPointId, trial: false });
  }
  return gates;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/gates/spawner.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/gates/spawner.ts game/tests/core/gates/spawner.test.ts
git commit -m "feat(core): spawn daily gates"
```

---

### Task 16: GameCore — events, drops and gates

**Files:**
- Create: `game/src/core/GameCore.ts`
- Test: `game/tests/core/GameCore.events.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { newGameState } from '../../src/core/state';
import type { ActionEvent } from '../../src/core/events';
import type { Notice } from '../../src/core/notices';

const kill = (over: Partial<Extract<ActionEvent, { type: 'Kill' }>> = {}): ActionEvent => ({
  type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: 10000, ...over,
});
const types = (ns: Notice[]) => ns.map((n) => n.type);

describe('GameCore events', () => {
  it('gives combat XP for a kill', () => {
    const core = GameCore.newGame(1);
    const notices = core.handle(kill());
    expect(notices[0]).toEqual({ type: 'xp', activity: 'combat', amount: 10 });
    expect(core.state.player.masteries.combat.xp).toBe(10);
  });

  it('refuses unknown monsters and skills with a warning and no side effects', () => {
    const core = GameCore.newGame(1);
    expect(core.handle(kill({ monsterId: 'dragon' }))).toEqual([{ type: 'warning', message: 'Unknown monster dragon.' }]);
    expect(core.handle({ type: 'SkillUsed', skillId: 's99' })).toEqual([{ type: 'warning', message: 'Unknown skill s99.' }]);
    expect(core.state.player.xp).toBe(0);
  });

  it('catches a fish the player can catch and stores it as a material', () => {
    const core = GameCore.newGame(3);
    core.handle({ type: 'FishCaught', waitMs: 100 });
    const mats = Object.keys(core.state.inventory.materials);
    expect(mats).toHaveLength(1);
    expect(['minnow', 'carp']).toContain(mats[0]);
  });

  it('unlocks a stealth skill after enough first-strike kills and puts it on a hotkey', () => {
    const core = GameCore.newGame(4);
    const all: Notice[] = [];
    for (let i = 0; i < 34; i++) all.push(...core.handle(kill({ firstStrike: true })));
    const unlocked = all.find((n) => n.type === 'skillUnlocked');
    expect(unlocked).toBeDefined();
    if (unlocked?.type !== 'skillUnlocked') throw new Error('unreachable');
    expect(unlocked.skill.source).toBe('generated');
    expect(['Strike', 'Trap']).toContain(unlocked.skill.action);
    expect(core.state.hotkeys[0]).toBe(unlocked.skill.id);
  });

  it('levels a skill with use', () => {
    const core = GameCore.newGame(4);
    for (let i = 0; i < 34; i++) core.handle(kill({ firstStrike: true }));
    const id = core.state.skills[0]!.id;
    const notices: Notice[] = [];
    for (let i = 0; i < 25; i++) notices.push(...core.handle({ type: 'SkillUsed', skillId: id }));
    expect(types(notices)).toContain('skillLevelUp');
    expect(core.state.skills[0]!.level).toBe(2);
  });

  it('opens 1–2 gates a day', () => {
    const core = GameCore.newGame(5);
    const opened = core.advanceDay(['p1', 'p2', 'p3']);
    expect(opened.length).toBeGreaterThanOrEqual(1);
    expect(core.state.world.gates).toHaveLength(opened.length);
    expect(core.state.world.day).toBe(2);
  });

  it('loses gate loot on death and keeps it on a clear', () => {
    const core = GameCore.newGame(6);
    core.advanceDay(['p1', 'p2', 'p3']);
    const gateId = core.state.world.gates[0]!.id;
    core.handle({ type: 'GateEntered', gateId });
    const mined = core.handle({ type: 'OreMined' });
    expect(mined).toContainEqual({ type: 'materialGained', materialId: 'copper', qty: 1, pending: true });
    expect(core.handle({ type: 'GateFailed' })).toContainEqual({ type: 'gateLootLost' });
    expect(core.state.inventory.materials.copper).toBeUndefined();

    core.advanceDay(['p1', 'p2', 'p3']);
    core.handle({ type: 'GateEntered', gateId: core.state.world.gates[0]!.id });
    core.handle({ type: 'OreMined' });
    core.handle({ type: 'GateCleared' });
    expect(core.state.inventory.materials.copper).toBe(1);
    expect(core.state.world.activeGate).toBeNull();
  });

  it('refuses gate events that do not fit the current state', () => {
    const core = GameCore.newGame(7);
    expect(core.handle({ type: 'GateCleared' })).toEqual([{ type: 'warning', message: 'Not inside a gate.' }]);
    expect(core.handle({ type: 'GateEntered', gateId: 'nope' })).toEqual([{ type: 'warning', message: 'Unknown gate nope.' }]);
  });

  it('keeps the active gate when a new day starts', () => {
    const core = GameCore.newGame(8);
    core.advanceDay(['p1', 'p2', 'p3']);
    const gateId = core.state.world.gates[0]!.id;
    core.handle({ type: 'GateEntered', gateId });
    core.advanceDay(['p1', 'p2', 'p3']);
    expect(core.state.world.gates.some((g) => g.id === gateId)).toBe(true);
  });

  it('opens a trial gate at level 10 and promotes to D when it is cleared', () => {
    const st = newGameState(9);
    st.player.level = 10;
    const core = new GameCore(st);
    core.advanceDay(['p1', 'p2', 'p3', 'p4']);
    const trial = core.state.world.gates.find((g) => g.trial);
    expect(trial?.rank).toBe('E');
    core.handle({ type: 'GateEntered', gateId: trial!.id });
    expect(core.handle({ type: 'GateCleared' })).toContainEqual({ type: 'rankUp', rank: 'D' });
    expect(core.state.player.rank).toBe('D');
  });

  it('builds the dungeon for a gate', () => {
    const core = GameCore.newGame(10);
    core.advanceDay(['p1']);
    const r = core.dungeonFor(core.state.world.gates[0]!.id);
    expect(r.ok).toBe(true);
    expect(core.dungeonFor('nope')).toEqual({ ok: false, reason: 'Unknown gate nope.' });
  });

  it('is deterministic: same seed and events give the same state', () => {
    const play = () => {
      const core = GameCore.newGame(42);
      core.advanceDay(['p1', 'p2']);
      for (let i = 0; i < 50; i++) {
        core.handle(kill({ firstStrike: i % 2 === 0 }));
        core.handle({ type: 'FishCaught', waitMs: 9000 });
        core.handle({ type: 'OreMined' });
      }
      return JSON.stringify(core.snapshot());
    };
    expect(play()).toBe(play());
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/GameCore.events.test.ts`
Expected: FAIL — cannot find module `../../src/core/GameCore`.

- [ ] **Step 3: Implement `game/src/core/GameCore.ts`**

The import block already includes what Task 17 needs.

```ts
import { DATA, type GameData } from '../data';
import { AFFIX_EFFECTS, type AffixEffect } from '../data/affixes';
import { BALANCE } from '../data/balance';
import type { CatchDef } from '../data/catches';
import { tagGains } from '../data/tagRules';
import type { UniqueContext } from '../data/uniqueSkills';
import { applyTags } from './behaviour';
import type { ActionEvent, TrackedEvent } from './events';
import { generateDungeon, type Dungeon } from './gates/dungeon';
import { rollDailyGates } from './gates/spawner';
import { applyTomeToGear, canBuyTome, combineTomePair, salvageValue } from './items/anvil';
import { makeGear, rollGear, rollGearAffixes } from './items/gear';
import { checkRecipe, consumeMaterials } from './items/smithing';
import { rollCatch } from './loot/catch';
import { rollRarity } from './loot/rarity';
import { pickAffixForRarity, rollTomeRarity } from './loot/tomes';
import { fail, ok, type Notice, type Result } from './notices';
import { canAttemptTrial, grantXp, promote, spendStatPoint } from './progression';
import { Rng } from './rng';
import { generateSkill } from './skills/generator';
import { levelForUses } from './skills/stats';
import { trackUnique } from './skills/unique';
import { emptyInventory, mergeInventory, newGameState, newId } from './state';
import { assertValidData } from './validate';
import {
  rankIndex,
  type ActivityId, type GameState, type Gear, type GearSlot, type Inventory,
  type Skill, type StatId, type TagId, type Tome, type TomeTier,
} from './types';

export interface DerivedStats {
  maxHp: number;
  attack: number;
  defense: number;
  attackSpeed: number;
  moveSpeed: number;
  critChance: number;
  dodgeCooldownMs: number;
  lifesteal: number;
  slowOnHit: number;
  chainHit: number;
}

/**
 * The one entry point for the game layer. Send ActionEvents to handle(),
 * call commands for UI actions, and show the returned Notices.
 */
export class GameCore {
  readonly data: GameData;
  private s: GameState;
  private rng: Rng;

  constructor(state: GameState, data: GameData = DATA) {
    assertValidData(data);
    this.data = data;
    this.s = state;
    this.rng = new Rng(state.rngState);
  }

  static newGame(seed: number, data: GameData = DATA): GameCore {
    return new GameCore(newGameState(seed, data), data);
  }

  get state(): Readonly<GameState> {
    return this.s;
  }

  /** A deep copy of the current state, ready to save. */
  snapshot(): GameState {
    this.sync();
    return structuredClone(this.s);
  }

  handle(e: ActionEvent): Notice[] {
    const refused = this.refuse(e);
    if (refused) return [{ type: 'warning', message: refused }];
    const ctx = this.ctx();
    const notices: Notice[] = [];
    switch (e.type) {
      case 'Kill': notices.push(...this.onKill(e)); break;
      case 'FishCaught': notices.push(...this.onCatch('fishing', this.data.fish)); break;
      case 'OreMined': notices.push(...this.onCatch('mining', this.data.ores)); break;
      case 'SkillUsed': notices.push(...this.onSkillUsed(e.skillId)); break;
      case 'GateEntered': this.s.world.activeGate = { gateId: e.gateId, loot: emptyInventory() }; break;
      case 'GateLeft': notices.push(...this.closeGate(true)); break;
      case 'GateCleared': notices.push(...this.onGateCleared()); break;
      case 'GateFailed': notices.push(...this.closeGate(false)); break;
      default: break;
    }
    notices.push(...this.track(e, ctx));
    this.sync();
    return notices;
  }

  /** Called by the game layer when an in-game day ends. Replaces yesterday's ordinary gates. */
  advanceDay(spawnPointIds: string[]): Notice[] {
    const w = this.s.world;
    w.day += 1;
    const activeId = w.activeGate?.gateId;
    w.gates = w.gates.filter((g) => g.trial || g.id === activeId);
    const used = new Set(w.gates.map((g) => g.spawnPointId));
    const free = spawnPointIds.filter((id) => !used.has(id));
    const fresh = rollDailyGates(this.s.player.rank, free, this.rng, () => newId(this.s, 'gate'));

    if (canAttemptTrial(this.s.player) && !w.gates.some((g) => g.trial)) {
      const left = free.filter((id) => !fresh.some((g) => g.spawnPointId === id));
      if (left.length > 0) {
        fresh.push({
          id: newId(this.s, 'gate'),
          rank: this.s.player.rank,
          seed: this.rng.int(1, 2147483646),
          spawnPointId: this.rng.pick(left),
          trial: true,
        });
      }
    }

    w.gates.push(...fresh);
    this.sync();
    return fresh.map((gate): Notice => ({ type: 'gateOpened', gate }));
  }

  dungeonFor(gateId: string): Result<Dungeon> {
    const gate = this.s.world.gates.find((g) => g.id === gateId);
    if (!gate) return fail(`Unknown gate ${gateId}.`);
    return ok(generateDungeon(gate.seed, gate.rank, this.data.monsters));
  }

  /** PER + the activity's mastery level + gear Luck bonuses. */
  luck(activity: ActivityId): number {
    const p = this.s.player;
    const b = this.gearBonuses();
    let luck = p.stats.per + p.masteries[activity].level + b.luck + b.allStats;
    if (activity === 'fishing') luck += b.fishingLuck;
    if (activity === 'mining') luck += b.miningLuck;
    return luck;
  }

  /** Sum of affix effects on equipped gear. */
  gearBonuses(): Record<AffixEffect, number> {
    const totals = Object.fromEntries(AFFIX_EFFECTS.map((e) => [e, 0])) as Record<AffixEffect, number>;
    for (const id of Object.values(this.s.equipped)) {
      const gear = id ? this.s.inventory.gear.find((g) => g.id === id) : undefined;
      if (!gear) continue;
      for (const roll of gear.affixes) {
        const def = this.data.affixes.find((a) => a.id === roll.affixId);
        if (def) totals[def.effect] += def.perTier * roll.tier;
      }
    }
    return totals;
  }

  // ---- internals ----

  private sync(): void {
    this.s.rngState = this.rng.state;
  }

  private ctx(): UniqueContext {
    return { inGate: this.s.world.activeGate !== null };
  }

  private refuse(e: ActionEvent): string | null {
    const w = this.s.world;
    if (e.type === 'GateEntered') {
      if (w.activeGate) return 'Already inside a gate.';
      if (!w.gates.some((g) => g.id === e.gateId)) return `Unknown gate ${e.gateId}.`;
    }
    if ((e.type === 'GateLeft' || e.type === 'GateCleared' || e.type === 'GateFailed') && !w.activeGate) {
      return 'Not inside a gate.';
    }
    if (e.type === 'Kill' && !this.data.monsters.some((m) => m.id === e.monsterId)) return `Unknown monster ${e.monsterId}.`;
    if (e.type === 'SkillUsed' && !this.s.skills.some((s) => s.id === e.skillId)) return `Unknown skill ${e.skillId}.`;
    return null;
  }

  /** Behaviour tags and unique-skill triggers for any event, including internal ones. */
  private track(e: TrackedEvent, ctx: UniqueContext): Notice[] {
    const notices: Notice[] = [];
    for (const tag of applyTags(this.s.behaviour, tagGains(e))) notices.push(this.growSkill(tag));
    const { unlocked, hints } = trackUnique(this.s.unique, this.data.uniqueSkills, e, ctx);
    notices.push(...hints);
    for (const def of unlocked) {
      notices.push(this.addSkill({
        name: def.name, source: 'unique', action: def.action, element: def.element, modifier: def.modifier,
      }));
    }
    return notices;
  }

  private growSkill(tag: TagId): Notice {
    const out = generateSkill(tag, this.s.behaviour.tags, this.s.skills, this.data.skillParts, this.rng);
    if (out.kind === 'new') return this.addSkill({ name: out.name, source: 'generated', ...out.recipe });
    const skill = this.s.skills.find((s) => s.name === out.name)!;
    skill.uses += BALANCE.skillUsesPerLevel;
    skill.level = levelForUses(skill.uses);
    return { type: 'skillEmpowered', skill: { ...skill } };
  }

  private addSkill(parts: Omit<Skill, 'id' | 'uses' | 'level'>): Notice {
    const skill: Skill = { id: newId(this.s, 's'), uses: 0, level: 1, ...parts };
    this.s.skills.push(skill);
    const free = this.s.hotkeys.indexOf(null);
    if (free !== -1) this.s.hotkeys[free] = skill.id;
    return { type: 'skillUnlocked', skill: { ...skill } };
  }

  private onKill(e: Extract<ActionEvent, { type: 'Kill' }>): Notice[] {
    const m = this.data.monsters.find((x) => x.id === e.monsterId)!;
    const notices = grantXp(this.s.player, 'combat', m.xp);
    const luck = this.luck('combat');
    if (m.boss || this.rng.chance(BALANCE.gearDropChance)) {
      const gear = rollGear(newId(this.s, 'g'), this.data.gearBases, rankIndex(m.rank) + 1, luck, this.data.affixes, this.rng);
      notices.push(this.gainGear(gear));
    }
    if (m.boss || this.rng.chance(BALANCE.tomeChance.kill)) {
      const tier: TomeTier = m.boss && this.rng.chance(BALANCE.bossTomeTier2Chance) ? 2 : 1;
      notices.push(this.gainTome(luck, tier));
    }
    return notices;
  }

  private onCatch(activity: 'fishing' | 'mining', table: CatchDef[]): Notice[] {
    const luck = this.luck(activity);
    const caught = rollCatch(table, this.s.player.masteries[activity].level, luck, this.rng);
    const notices = grantXp(this.s.player, activity, caught.xp);
    notices.push(this.gainMaterial(caught.id, 1));
    if (this.rng.chance(BALANCE.tomeChance[activity])) notices.push(this.gainTome(luck, 1));
    return notices;
  }

  private onSkillUsed(skillId: string): Notice[] {
    const skill = this.s.skills.find((s) => s.id === skillId)!;
    skill.uses += 1;
    const level = levelForUses(skill.uses);
    if (level === skill.level) return [];
    skill.level = level;
    return [{ type: 'skillLevelUp', skill: { ...skill } }];
  }

  private onGateCleared(): Notice[] {
    const gate = this.s.world.gates.find((g) => g.id === this.s.world.activeGate!.gateId);
    const notices = this.closeGate(true);
    if (gate?.trial && gate.rank === this.s.player.rank) notices.push(...promote(this.s.player));
    return notices;
  }

  private closeGate(keepLoot: boolean): Notice[] {
    const active = this.s.world.activeGate!;
    this.s.world.activeGate = null;
    this.s.world.gates = this.s.world.gates.filter((g) => g.id !== active.gateId);
    if (!keepLoot) return [{ type: 'gateLootLost' }];
    mergeInventory(this.s.inventory, active.loot);
    return [];
  }

  /** Inside a gate, loot is held separately until the gate is cleared or left. */
  private target(): Inventory {
    return this.s.world.activeGate?.loot ?? this.s.inventory;
  }

  private pending(): boolean {
    return this.s.world.activeGate !== null;
  }

  private gainGear(gear: Gear): Notice {
    this.target().gear.push(gear);
    return { type: 'gearGained', gear, pending: this.pending() };
  }

  private gainTome(luck: number, tier: TomeTier): Notice {
    const rarity = rollTomeRarity(this.s.loot, luck, this.rng);
    const affix = pickAffixForRarity(this.data.affixes, rarity, this.rng);
    const tome: Tome = { id: newId(this.s, 't'), affixId: affix.id, tier };
    this.target().tomes.push(tome);
    return { type: 'tomeGained', tome, pending: this.pending() };
  }

  private gainMaterial(materialId: string, qty: number): Notice {
    const inv = this.target();
    inv.materials[materialId] = (inv.materials[materialId] ?? 0) + qty;
    return { type: 'materialGained', materialId, qty, pending: this.pending() };
  }
}
```

Note: Task 17 adds the command methods and `derivedStats()` inside this class; some imports above (`spendStatPoint`, `checkRecipe`, …, `GearSlot`, `StatId`) are used only from Task 17 on.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/GameCore.events.test.ts`
Expected: PASS (12 tests).

If "gives combat XP for a kill" fails because a level-up also happened, check the slime XP is 10 (`monsters.ts`) — the first notice must still be the `xp` notice.

- [ ] **Step 5: Type-check and commit**

Run: `npm run typecheck` — expected exit code 0.

```bash
git add game/src/core/GameCore.ts game/tests/core/GameCore.events.test.ts
git commit -m "feat(core): add GameCore event handling, drops and gates"
```

---

### Task 17: GameCore — commands and derived stats

**Files:**
- Modify: `game/src/core/GameCore.ts` (add public methods after `gearBonuses()`)
- Test: `game/tests/core/GameCore.commands.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { makeGear } from '../../src/core/items/gear';
import { newGameState } from '../../src/core/state';
import { GEAR_BASES } from '../../src/data/gear';

const base = (id: string) => GEAR_BASES.find((b) => b.id === id)!;

describe('GameCore commands', () => {
  it('spends stat points', () => {
    const st = newGameState(1);
    st.player.statPoints = 1;
    const core = new GameCore(st);
    expect(core.allocateStat('vit').ok).toBe(true);
    expect(core.allocateStat('vit')).toEqual({ ok: false, reason: 'No stat points to spend.' });
  });

  it('crafts gear, uses materials and gives Smithing XP', () => {
    const st = newGameState(2);
    st.inventory.materials.copper = 5;
    const core = new GameCore(st);
    const r = core.craft('copper_sword');
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    expect(r.value.baseId).toBe('copper_sword');
    expect(core.state.inventory.materials.copper).toBe(0);
    expect(core.state.inventory.gear).toHaveLength(1);
    expect(r.notices).toContainEqual({ type: 'xp', activity: 'smithing', amount: 10 });
  });

  it('refuses crafting without materials or with an unknown recipe', () => {
    const core = GameCore.newGame(3);
    expect(core.craft('copper_sword')).toEqual({ ok: false, reason: 'Not enough copper: need 5, have 0.' });
    expect(core.craft('laser_sword')).toEqual({ ok: false, reason: 'Unknown recipe laser_sword.' });
  });

  it('applies a tome and removes it from the inventory', () => {
    const st = newGameState(4);
    st.inventory.gear.push(makeGear('g1', base('copper_sword'), 'common', []));
    st.inventory.tomes.push({ id: 't1', affixId: 'keen', tier: 1 });
    const core = new GameCore(st);
    expect(core.applyTome('g1', 't1').ok).toBe(true);
    expect(core.state.inventory.gear[0]!.affixes).toEqual([{ affixId: 'keen', tier: 1 }]);
    expect(core.state.inventory.tomes).toEqual([]);
    expect(core.applyTome('g1', 't1')).toEqual({ ok: false, reason: 'That tome is not in your inventory.' });
  });

  it('combines, salvages and buys tomes', () => {
    const st = newGameState(5);
    st.inventory.tomes.push({ id: 'a', affixId: 'swift', tier: 1 }, { id: 'b', affixId: 'swift', tier: 1 });
    const core = new GameCore(st);
    const combined = core.combineTomes('a', 'b');
    expect(combined.ok).toBe(true);
    if (!combined.ok) throw new Error('unreachable');
    expect(combined.value.tier).toBe(2);
    expect(core.state.inventory.tomes).toHaveLength(1);

    expect(core.salvageTome(combined.value.id)).toEqual({ ok: true, value: 3, notices: [] });
    expect(core.state.loot.essence).toBe(3);
    expect(core.buyTome('keen')).toEqual({ ok: false, reason: 'Need 20 Essence; you have 3.' });

    st.loot.essence = 20;
    const bought = core.buyTome('keen');
    expect(bought.ok).toBe(true);
    expect(core.state.loot.essence).toBe(0);
  });

  it('moves a skill between hotkeys and rejects bad slots', () => {
    const st = newGameState(6);
    st.skills.push({ id: 's1', name: 'Quick Strike', source: 'generated', action: 'Strike', element: 'none', modifier: 'Quick', uses: 0, level: 1 });
    st.hotkeys[0] = 's1';
    const core = new GameCore(st);
    expect(core.setHotkey(2, 's1').ok).toBe(true);
    expect(core.state.hotkeys).toEqual([null, null, 's1', null]);
    expect(core.setHotkey(4, 's1')).toEqual({ ok: false, reason: 'Hotkey slot must be between 0 and 3.' });
    expect(core.setHotkey(0, 's9')).toEqual({ ok: false, reason: 'Unknown skill.' });
  });

  it('derives stats from base stats and equipped gear', () => {
    const st = newGameState(7);
    st.inventory.gear.push(
      makeGear('a1', base('iron_armor'), 'rare', [{ affixId: 'vigor', tier: 2 }]),
      makeGear('w1', base('iron_sword'), 'common', []),
    );
    const core = new GameCore(st);
    expect(core.derivedStats().maxHp).toBe(150);
    expect(core.equip('a1').ok).toBe(true);
    expect(core.equip('w1').ok).toBe(true);
    const d = core.derivedStats();
    expect(d.maxHp).toBe(170);
    expect(d.defense).toBe(10);
    expect(d.attack).toBe(10 + 5 * 2 + 14);
    expect(core.equip('nope')).toEqual({ ok: false, reason: 'That gear is not in your inventory.' });
  });

  it('counts anvil work toward Tempered Hand', () => {
    const st = newGameState(8);
    st.inventory.gear.push(makeGear('g1', base('iron_sword'), 'legendary', []));
    st.inventory.tomes.push({ id: 't1', affixId: 'keen', tier: 1 });
    const core = new GameCore(st);
    core.applyTome('g1', 't1');
    expect(core.state.unique.tempered_hand!.counters.applied).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/GameCore.commands.test.ts`
Expected: FAIL — `core.allocateStat is not a function` (and similar).

- [ ] **Step 3: Add the methods to `GameCore` (inside the class, directly after `gearBonuses()`)**

```ts
  allocateStat(stat: StatId): Result {
    return spendStatPoint(this.s.player, stat);
  }

  setHotkey(slot: number, skillId: string | null): Result {
    const keys = this.s.hotkeys;
    if (!Number.isInteger(slot) || slot < 0 || slot >= keys.length) {
      return fail(`Hotkey slot must be between 0 and ${keys.length - 1}.`);
    }
    if (skillId !== null && !this.s.skills.some((s) => s.id === skillId)) return fail('Unknown skill.');
    if (skillId !== null) {
      const previous = keys.indexOf(skillId);
      if (previous !== -1) keys[previous] = null;
    }
    keys[slot] = skillId;
    return ok(undefined);
  }

  equip(gearId: string): Result {
    const gear = this.s.inventory.gear.find((g) => g.id === gearId);
    if (!gear) return fail('That gear is not in your inventory.');
    this.s.equipped[gear.slot] = gear.id;
    return ok(undefined);
  }

  craft(recipeId: string): Result<Gear> {
    const recipe = this.data.recipes.find((r) => r.id === recipeId);
    if (!recipe) return fail(`Unknown recipe ${recipeId}.`);
    const check = checkRecipe(recipe, this.s.inventory.materials, this.s.player.masteries.smithing.level);
    if (!check.ok) return fail(check.reason);

    consumeMaterials(this.s.inventory.materials, recipe);
    const base = this.data.gearBases.find((b) => b.id === recipe.gearBaseId)!;
    const rarity = rollRarity(this.rng, this.luck('smithing'));
    const gear = makeGear(newId(this.s, 'g'), base, rarity, rollGearAffixes(base, rarity, this.data.affixes, this.rng));
    this.s.inventory.gear.push(gear);

    const notices: Notice[] = [
      { type: 'gearGained', gear, pending: false },
      ...grantXp(this.s.player, 'smithing', recipe.xp),
      ...this.track({ type: 'Crafted', recipeId }, this.ctx()),
    ];
    this.sync();
    return ok(gear, notices);
  }

  applyTome(gearId: string, tomeId: string): Result {
    const inv = this.s.inventory;
    const gear = inv.gear.find((g) => g.id === gearId);
    if (!gear) return fail('That gear is not in your inventory.');
    const tome = inv.tomes.find((t) => t.id === tomeId);
    if (!tome) return fail('That tome is not in your inventory.');

    const r = applyTomeToGear(gear, tome, this.data.affixes);
    if (!r.ok) return r;
    inv.tomes = inv.tomes.filter((t) => t.id !== tomeId);
    const notices = this.track({ type: 'TomeApplied' }, this.ctx());
    this.sync();
    return ok(undefined, notices);
  }

  combineTomes(tomeIdA: string, tomeIdB: string): Result<Tome> {
    const inv = this.s.inventory;
    const a = inv.tomes.find((t) => t.id === tomeIdA);
    const b = inv.tomes.find((t) => t.id === tomeIdB);
    if (!a || !b) return fail('That tome is not in your inventory.');

    const r = combineTomePair(a, b);
    if (!r.ok) return fail(r.reason);
    inv.tomes = inv.tomes.filter((t) => t.id !== a.id && t.id !== b.id);
    const tome: Tome = { id: newId(this.s, 't'), ...r.value };
    inv.tomes.push(tome);
    const notices = this.track({ type: 'TomesCombined' }, this.ctx());
    this.sync();
    return ok(tome, notices);
  }

  salvageTome(tomeId: string): Result<number> {
    const inv = this.s.inventory;
    const tome = inv.tomes.find((t) => t.id === tomeId);
    if (!tome) return fail('That tome is not in your inventory.');
    const value = salvageValue(tome);
    inv.tomes = inv.tomes.filter((t) => t.id !== tomeId);
    this.s.loot.essence += value;
    return ok(value);
  }

  buyTome(affixId: string): Result<Tome> {
    const check = canBuyTome(this.s.loot.essence, affixId, this.data.affixes);
    if (!check.ok) return fail(check.reason);
    this.s.loot.essence -= BALANCE.essenceTomeCost;
    const tome: Tome = { id: newId(this.s, 't'), affixId, tier: 1 };
    this.s.inventory.tomes.push(tome);
    return ok(tome);
  }

  /** Combat numbers for the game layer: base stats plus equipped gear. */
  derivedStats(): DerivedStats {
    const p = this.s.player.stats;
    const b = this.gearBonuses();
    const equippedBase = (slot: GearSlot) => {
      const id = this.s.equipped[slot];
      const gear = id ? this.s.inventory.gear.find((g) => g.id === id) : undefined;
      return gear ? this.data.gearBases.find((x) => x.id === gear.baseId) : undefined;
    };
    const str = p.str + b.allStats;
    const agi = p.agi + b.allStats;
    const vit = p.vit + b.allStats;
    const per = p.per + b.allStats;
    return {
      maxHp: 100 + vit * 10 + b.maxHp,
      attack: 10 + str * 2 + (equippedBase('weapon')?.attack ?? 0),
      defense: (equippedBase('armor')?.defense ?? 0) + b.defense,
      attackSpeed: 1 + b.attackSpeed,
      moveSpeed: 1 + agi * 0.01 + b.moveSpeed,
      critChance: 0.05 + per * 0.005 + b.critChance,
      dodgeCooldownMs: Math.max(400, 1000 - agi * 10),
      lifesteal: b.lifesteal,
      slowOnHit: b.slowOnHit,
      chainHit: b.chainHit,
    };
  }
```

Check against the test: base VIT 5 → maxHp 150; Vigor tier 2 = +20 → 170; iron armor defense 10; attack = 10 + 5×2 + 14 = 34.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/core/GameCore.commands.test.ts tests/core/GameCore.events.test.ts`
Expected: PASS (20 tests).

- [ ] **Step 5: Type-check and commit**

Run: `npm run typecheck` — expected exit code 0.

```bash
git add game/src/core/GameCore.ts game/tests/core/GameCore.commands.test.ts
git commit -m "feat(core): add GameCore commands and derived stats"
```

---

### Task 18: Saves (versioned, two rotating slots, import/export)

**Files:**
- Create: `game/src/core/save.ts`
- Test: `game/tests/core/save.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import {
  exportSave, importSave, loadSave, memoryStore, migrate, SAVE_KEYS, writeSave,
} from '../../src/core/save';
import { newGameState } from '../../src/core/state';

describe('writeSave / loadSave', () => {
  it('returns nothing for a fresh store', () => {
    expect(loadSave(memoryStore())).toEqual({ state: null, notices: [] });
  });

  it('alternates slots and loads the latest', () => {
    const store = memoryStore();
    const s = newGameState(1);
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.latest)).toBe(SAVE_KEYS.a);
    s.player.level = 7;
    writeSave(store, s);
    expect(store.getItem(SAVE_KEYS.latest)).toBe(SAVE_KEYS.b);
    expect(loadSave(store).state?.player.level).toBe(7);
  });

  it('falls back to the previous save and keeps the damaged copy', () => {
    const store = memoryStore();
    const s = newGameState(1);
    s.player.level = 3;
    writeSave(store, s);
    s.player.level = 4;
    writeSave(store, s);
    store.setItem(SAVE_KEYS.b, '{not json');
    const loaded = loadSave(store);
    expect(loaded.state?.player.level).toBe(3);
    expect(loaded.notices[0]?.type).toBe('warning');
    expect(store.getItem(SAVE_KEYS.corrupt)).toBe('{not json');
  });

  it('never silently returns a new game when both slots are damaged', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEYS.a, 'x');
    store.setItem(SAVE_KEYS.b, 'y');
    store.setItem(SAVE_KEYS.latest, SAVE_KEYS.a);
    const loaded = loadSave(store);
    expect(loaded.state).toBeNull();
    expect(loaded.notices).toHaveLength(1);
  });
});

describe('migrate', () => {
  it('runs migrations in order up to the target version', () => {
    const migrations = {
      0: (s: any) => ({ ...s, loot: { pity: 0, essence: 0 } }),
    };
    const out = migrate({ version: 0, player: {} }, migrations, 1);
    expect(out).toEqual({ version: 1, player: {}, loot: { pity: 0, essence: 0 } });
  });

  it('refuses a missing migration or a newer save', () => {
    expect(() => migrate({ version: 0 }, {}, 1)).toThrow('No migration from save version 0.');
    expect(() => migrate({ version: 5 }, {}, 1)).toThrow('Save version 5 is newer than this game (1).');
  });
});

describe('export / import', () => {
  it('round-trips a played game', () => {
    const core = GameCore.newGame(9);
    for (let i = 0; i < 20; i++) core.handle({ type: 'FishCaught', waitMs: 9000 });
    const snap = core.snapshot();
    const r = importSave(exportSave(snap));
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    expect(r.value).toEqual(snap);
    expect(new GameCore(r.value).state.player.level).toBe(snap.player.level);
  });

  it('rejects files that are not saves', () => {
    expect(importSave('hello')).toEqual({ ok: false, reason: 'Save file is not valid JSON.' });
    expect(importSave('{}')).toEqual({ ok: false, reason: 'Save file has no version.' });
    expect(importSave('{"version":1}')).toEqual({ ok: false, reason: 'Save file is missing required fields.' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/save.test.ts`
Expected: FAIL — cannot find module `../../src/core/save`.

- [ ] **Step 3: Implement `game/src/core/save.ts`**

```ts
import { fail, ok, type Notice, type Result } from './notices';
import { SAVE_VERSION } from './state';
import type { GameState } from './types';

/** Anything with getItem/setItem — browser localStorage fits as-is. */
export interface SaveStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SAVE_KEYS = {
  a: 'ascent.save.a',
  b: 'ascent.save.b',
  latest: 'ascent.save.latest',
  corrupt: 'ascent.save.corrupt',
};

// Migrations work on untyped JSON from older versions.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Migration = (state: any) => any;

/** Key = the version a migration upgrades FROM. Add one entry whenever SAVE_VERSION goes up. */
export const MIGRATIONS: Record<number, Migration> = {};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrate(raw: { version: number }, migrations: Record<number, Migration> = MIGRATIONS, target = SAVE_VERSION): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let s: any = raw;
  if (s.version > target) throw new Error(`Save version ${s.version} is newer than this game (${target}).`);
  while (s.version < target) {
    const step = migrations[s.version];
    if (!step) throw new Error(`No migration from save version ${s.version}.`);
    s = { ...step(s), version: s.version + 1 };
  }
  return s;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function looksLikeGameState(x: any): x is GameState {
  return (
    !!x && typeof x === 'object' &&
    typeof x.version === 'number' &&
    typeof x.rngState === 'number' &&
    typeof x.nextId === 'number' &&
    !!x.player && typeof x.player.level === 'number' &&
    !!x.behaviour && !!x.behaviour.tags &&
    Array.isArray(x.skills) && Array.isArray(x.hotkeys) &&
    !!x.inventory && Array.isArray(x.inventory.gear) && Array.isArray(x.inventory.tomes) &&
    !!x.loot && typeof x.loot.pity === 'number' &&
    !!x.world && Array.isArray(x.world.gates)
  );
}

export function exportSave(state: GameState): string {
  return JSON.stringify(state);
}

export function importSave(text: string, migrations: Record<number, Migration> = MIGRATIONS): Result<GameState> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('Save file is not valid JSON.');
  }
  if (!raw || typeof raw.version !== 'number') return fail('Save file has no version.');
  let migrated: unknown;
  try {
    migrated = migrate(raw, migrations);
  } catch (e) {
    return fail((e as Error).message);
  }
  if (!looksLikeGameState(migrated)) return fail('Save file is missing required fields.');
  return ok(migrated);
}

/** Writes to the slot that is not the latest, then points `latest` at it. */
export function writeSave(store: SaveStore, state: GameState): void {
  const slot = store.getItem(SAVE_KEYS.latest) === SAVE_KEYS.a ? SAVE_KEYS.b : SAVE_KEYS.a;
  store.setItem(slot, exportSave(state));
  store.setItem(SAVE_KEYS.latest, slot);
}

/**
 * Loads the latest save; if it is damaged, keeps a copy and loads the other slot.
 * Returns state null with a warning (never a silent new game) if nothing is readable.
 */
export function loadSave(store: SaveStore, migrations: Record<number, Migration> = MIGRATIONS): { state: GameState | null; notices: Notice[] } {
  const latest = store.getItem(SAVE_KEYS.latest);
  if (!latest) return { state: null, notices: [] };
  const other = latest === SAVE_KEYS.a ? SAVE_KEYS.b : SAVE_KEYS.a;

  const first = store.getItem(latest);
  if (first !== null) {
    const r = importSave(first, migrations);
    if (r.ok) return { state: r.value, notices: [] };
    store.setItem(SAVE_KEYS.corrupt, first);
  }

  const second = store.getItem(other);
  if (second !== null) {
    const r = importSave(second, migrations);
    if (r.ok) {
      return {
        state: r.value,
        notices: [{ type: 'warning', message: 'Your latest save was damaged, so the previous save was loaded. The damaged copy was kept.' }],
      };
    }
  }

  return {
    state: null,
    notices: [{ type: 'warning', message: 'No readable save was found. The damaged copy was kept; choose whether to start a new game.' }],
  };
}

/** In-memory SaveStore for tests and for running without a browser. */
export function memoryStore(): SaveStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
  };
}
```

The `eslint-disable` comments are harmless without ESLint and keep the file clean if Plan 2 adds it.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/save.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add game/src/core/save.ts game/tests/core/save.test.ts
git commit -m "feat(core): add versioned saves with rotating slots"
```

---

### Task 19: Simulation test

**Files:**
- Test: `game/tests/simulation.test.ts`

This checks the spec's balance promises end to end. No new source code.

- [ ] **Step 1: Write the test**

```ts
import { describe, expect, it } from 'vitest';
import { GameCore } from '../src/core/GameCore';
import { HIGH_RARITIES, rollTomeRarity } from '../src/core/loot/tomes';
import { rollRarity } from '../src/core/loot/rarity';
import { Rng } from '../src/core/rng';
import { exportSave, importSave } from '../src/core/save';

describe('simulation: drop rates', () => {
  it('rarity rolls match the table within 1.5 points', () => {
    const rng = new Rng(2026);
    const n = 20000;
    const counts: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const r = rollRarity(rng, 0);
      counts[r] = (counts[r] ?? 0) + 1;
    }
    const expected: Record<string, number> = { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 };
    for (const [r, pct] of Object.entries(expected)) {
      expect(Math.abs(((counts[r] ?? 0) / n) * 100 - pct)).toBeLessThan(1.5);
    }
  });
});

describe('simulation: hard work catches up with luck', () => {
  it('the unluckiest player gets a Rare-or-better tome by roll 40, every time', () => {
    class Unlucky extends Rng {
      override next(): number {
        return 0.999;
      }
    }
    const loot = { pity: 0 };
    const rng = new Unlucky(1);
    for (let cycle = 0; cycle < 5; cycle++) {
      let rolls = 0;
      let rarity;
      do {
        rarity = rollTomeRarity(loot, 0, rng);
        rolls++;
      } while (!HIGH_RARITIES.includes(rarity));
      expect(rolls).toBe(40);
    }
  });
});

describe('simulation: 10,000 actions of play', () => {
  it('runs without errors, grows skills, unlocks Patient Angler and saves cleanly', () => {
    const core = GameCore.newGame(777);
    for (let i = 0; i < 5000; i++) {
      core.handle({ type: 'FishCaught', waitMs: 9000 });
      core.handle({ type: 'OreMined' });
    }
    const s = core.state;
    expect(s.player.level).toBeGreaterThan(10);
    expect(s.player.masteries.fishing.level).toBeGreaterThan(10);
    expect(s.skills.some((k) => k.name === 'Patient Angler')).toBe(true);
    expect(s.skills.filter((k) => k.source === 'generated').length).toBeGreaterThanOrEqual(3);
    expect(s.inventory.tomes.length).toBeGreaterThan(0);

    const snap = core.snapshot();
    const back = importSave(exportSave(snap));
    expect(back.ok && back.value).toEqual(snap);
  });
});
```

- [ ] **Step 2: Run the test**

Run: `npx vitest run tests/simulation.test.ts`
Expected: PASS (3 tests). No implementation step: every module already exists. If the 10,000-action test fails on a threshold (e.g. level), read the actual value from the failure message and check it against the balance numbers before changing either.

- [ ] **Step 3: Commit**

```bash
git add game/tests/simulation.test.ts
git commit -m "test(core): add simulation of drop rates, pity and long play"
```

---

### Task 20: README and full verification

**Files:**
- Create: `game/README.md`

- [ ] **Step 1: Write `game/README.md`**

```markdown
# Ascent — game

A single-player 2D action RPG where skills grow from how you play.
Design: `../docs/superpowers/specs/2026-12-11-skill-leveling-rpg-design.md`.

## Status

Plan 1 (rules core) is done: all game rules live in `src/core` and `src/data`, with tests.
The playable world (Phaser) comes in Plan 2.

## Commands (run in this folder)

- `npm install` — install dev tools
- `npm test` — run all tests
- `npm run test:watch` — re-run tests on save
- `npm run typecheck` — TypeScript check

## How it fits together

- `src/data/` — tables: affixes, gear, recipes, fish, ores, monsters, tag rules, skill parts,
  unique skills, and `balance.ts` for every tunable number. Add content here.
- `src/core/GameCore.ts` — the only thing the game layer talks to:
  - `handle(event)` for things that happen in the world (kills, dodges, catches, gates)
  - commands for UI actions (`craft`, `applyTome`, `combineTomes`, `salvageTome`, `buyTome`,
    `equip`, `setHotkey`, `allocateStat`, `advanceDay`, `dungeonFor`)
  - every call returns `Notice`s for the System window
- `src/core/save.ts` — `writeSave(localStorage, core.snapshot())` and `loadSave(localStorage)`.
```

- [ ] **Step 2: Run the whole suite and the type-check**

Run: `npm test`
Expected: all test files pass (about 125 tests), 0 failures.
Run: `npm run typecheck`
Expected: exit code 0.

- [ ] **Step 3: Commit**

```bash
git add game/README.md
git commit -m "docs(game): add README for the rules core"
```

---

## Spec coverage (Plan 1)

| Spec item | Task |
|---|---|
| Activities give overall + mastery XP | 6, 16, 17 |
| Tomes: apply / combine / salvage, Essence shop | 13, 17 |
| Pity counter (+0.5 pts/miss, guaranteed by 40) | 11, 19 |
| Mastery adds Luck; rarer catches | 10, 16 |
| Tag rules, thresholds 100/300/700 | 4, 7 |
| Generated skills (crossing tag + two strongest others), empower on duplicates | 8, 16 |
| 4 hotkeys, skill levels from use | 8, 16, 17 |
| 5 unique skills, hints at 50% / 80% | 4, 9 |
| XP curve, 3 stat points/level, STR/AGI/VIT/PER | 6, 17 |
| Rank E–S by level + trial gate, max D in v1 | 6, 15, 16 |
| Rarity odds, Luck shift, affix slots, random affixes | 10, 12 |
| Gates: 1–2/day, 25% one rank up, generated 5–8 rooms, boss farthest | 14, 15, 16 |
| Gate death loses gate loot; gear never lost | 16 |
| Versioned saves, migrations, 2 slots, export/import, damaged-save fallback | 18 |
| Data checked on load | 4, 16 |
| Refused actions return reasons | 6, 13, 16, 17 |
| Simulation test | 19 |
| Autosave timing, Playwright smoke test, everything visual | Plan 2 |
