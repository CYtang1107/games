# Plan 4: Gear screen and weapon types — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Gear tab with item pictures to the System panel, and six weapon types (sword, dagger, axe, spear, hammer, bow), each with a tap attack, a hold attack, its own effect and sound. Arrows are made at the anvil.

**Architecture:**
- Rules data and core changes are small: new gear bases with a `weapon` kind, recipes that can output a material (arrows), a `supplies` material list, and core commands `unequip` and `spendArrow`.
- Weapon feel lives in a new pure module `src/game/weapons.ts`: specs, hit shapes, charge and auto-aim, all unit-tested.
- Phaser glue in `ArenaScene` runs attacks, projectiles and the spin. `UIScene` draws the Gear tab, and a new `src/scenes/itemIcons.ts` maps items to pictures.

**Tech stack:** TypeScript, Phaser 3.90, Vitest, Playwright (Edge). The design is in `docs/superpowers/specs/2026-12-12-gear-weapons-login-ai-design.md`, sections 1 and 2.

---

## Ground rules (read first)

- Work in `game/`. Commands: `npm test`, `npx tsc --noEmit`, `npm run e2e`.
  - **Never** run `npx playwright install`; the C: drive is nearly full.
- Files mix CRLF and LF. Keep each file's existing line endings: no whole-file rewrites of CRLF files with LF.
- `game/README.md` is cp1252, so add ASCII only.
- There is no `@types/node`. Tests must not import `node:*`.
- Don't commit `.claude/`, `.impeccable/` or `game-gear-mockup.png`. Don't touch the Flask app (app.py, templates/, static/).
- End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Every new user-visible string goes in `src/i18n/en.ts` with zh and ja translations. The coverage tests fail otherwise.
  - Item, material and affix names stay English (the language rule from Plan 2F).
  - Glossary: 附魔书 / 魔導書, 精华 / エッセンス, 词条 / 効果, 阶 / ティア.
  - Weapon words: zh 剑 匕首 斧 枪 锤 弓 箭; ja 剣 短剣 斧 槍 ハンマー 弓 矢.
- The canvas is 480×270 with pixel art; text uses `font(base)` from UIScene. Use the existing `this.text`, `this.button` and `panelLayer` helpers.
- The dev hook is `globalThis.ascentGame`. The UI scene key is `'ui'`.

---

### Task 1: Data — weapon kinds, new bases, arrows, material-output recipes

**Files:**
- Modify: `src/data/gear.ts`
- Modify: `src/data/recipes.ts`
- Modify: `src/data/catches.ts` (or wherever `DATA.ores`/`DATA.fish` are defined), `src/data/index.ts`
- Modify: `src/core/validate.ts`, `src/core/save.ts` (material checks), `src/game/noticeText.ts` (`materialName`)
- Test: `tests/data/weapons-data.test.ts` (new)

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, expect, it } from 'vitest';
import { DATA } from '../../src/data';
import { validateData } from '../../src/core/validate';

describe('weapon data', () => {
  it('has copper and iron versions of six weapon kinds', () => {
    const kinds = ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow'] as const;
    for (const k of kinds) {
      for (const metal of ['copper', 'iron']) {
        const b = DATA.gearBases.find((g) => g.id === `${metal}_${k}`);
        expect(b, `${metal}_${k}`).toBeDefined();
        expect(b!.slot).toBe('weapon');
        expect(b!.weapon).toBe(k);
      }
    }
  });
  it('makes 20 arrows from 1 copper', () => {
    const r = DATA.recipes.find((x) => x.id === 'arrows')!;
    expect(r.materials).toEqual({ copper: 1 });
    expect(r.output).toEqual({ material: 'arrow', qty: 20 });
    expect(r.gearBaseId).toBeUndefined();
  });
  it('knows arrow as a material and still validates', () => {
    expect(DATA.supplies.map((s) => s.id)).toContain('arrow');
    expect(validateData(DATA)).toEqual([]);
  });
});
```

(Check the real export names of `validateData` and `DATA` first. Use whatever `src/core/validate.ts` and `src/data/index.ts` export, and adjust the import.)

- [ ] **Step 2: Run** `npx vitest run tests/data/weapons-data.test.ts`. Expected: it fails.

- [ ] **Step 3: Implement.**
  - `src/data/gear.ts`:
    - Add `export type WeaponKind = 'sword' | 'dagger' | 'axe' | 'spear' | 'hammer' | 'bow';` and `weapon?: WeaponKind` on `GearBase`.
    - Set `weapon: 'sword'` on both swords.
    - Add the new bases (name, tier, attack):
      - copper_dagger 'Copper Dagger' 1/6, iron_dagger 'Iron Dagger' 2/11;
      - copper_axe 'Copper Axe' 1/10, iron_axe 'Iron Axe' 2/17;
      - copper_spear 'Copper Spear' 1/9, iron_spear 'Iron Spear' 2/15;
      - copper_hammer 'Copper Hammer' 1/12, iron_hammer 'Iron Hammer' 2/20;
      - copper_bow 'Copper Bow' 1/7, iron_bow 'Iron Bow' 2/12.
    - All are `slot: 'weapon'`, `defense: 0`.
  - `src/data/recipes.ts`:
    - Make `gearBaseId?: string` and add `output?: { material: string; qty: number }`.
    - Add recipes (copper versions mastery 1, iron versions mastery 5). XP: copper 8–14, iron 22–30.

      | Weapon | Copper recipe | Iron recipe |
      |---|---|---|
      | dagger | copper 3 | iron 3 + copper 1 |
      | axe | copper 6 | iron 6 + copper 2 |
      | spear | copper 6 | iron 6 + copper 2 |
      | hammer | copper 8 | iron 8 + copper 2 |
      | bow | copper 4 | iron 4 + copper 2 |

    - Add `{ id: 'arrows', materials: { copper: 1 }, output: { material: 'arrow', qty: 20 }, masteryRequired: 1, xp: 2 }`.
  - Add `supplies: [{ id: 'arrow', name: 'Arrow' }]` to the game data. Give it the same item shape as ores minus the fields that don't apply; a `{ id; name }` type `SupplyDef` is fine.
  - Every place that builds the set of known materials from `[...d.fish, ...d.ores]` must include `d.supplies`. Grep for `d.fish, ...d.ores`, `DATA.fish, ...DATA.ores` and `fish, ...ores`. At least `validate.ts`, `save.ts` (checkMaterials) and `noticeText.ts` `materialName`.
  - `validate.ts`:
    - A recipe must have exactly one of `gearBaseId` or `output`.
    - `gearBaseId` must exist.
    - `output.material` must be a known material, with `qty > 0`.
- [ ] **Step 4: Run** the new test and `npm test`. Fix anything the type change breaks: `GameCore.craft` uses `recipe.gearBaseId!` until Task 2, and `UIScene.drawCraft` must handle missing `gearBaseId`.
- [ ] **Step 5: Commit** "feat(data): six weapon kinds in copper and iron, arrows from the anvil".

### Task 2: Core — craft materials, spend arrows, unequip

**Files:**
- Modify: `src/core/GameCore.ts`
- Test: `tests/core/weapons-core.test.ts` (new; copy setup from an existing GameCore test, for example how other tests create a core with a fresh state and give materials)

- [ ] **Step 1: Write failing tests:**
  - `craft('arrows')` with copper 1 gives `materials.arrow === 20`, removes 1 copper, grants smithing XP and returns a `materialGained` notice (`{ type: 'materialGained', materialId: 'arrow', qty: 20 }`, or whatever that notice's real shape is; check `src/core/notices.ts`). No gear is added.
  - `spendArrow()` with arrow 2 → ok, arrow 1. With 0 → `ok: false`, reason `'No arrows: make some at the anvil.'`
  - `unequip('weapon')` → `equipped.weapon === null`. With an empty slot → `ok: false`, reason `'Nothing is equipped there.'`
  - Crafting `copper_bow` makes a gear item whose `baseId` is `copper_bow`.
- [ ] **Step 2: Run them.** Expected: they fail.
- [ ] **Step 3: Implement.**
  - `craft`: if `recipe.output`, add `qty` to `materials[output.material]` and push the material notice; otherwise make gear as today. Both get XP and `track({ type: 'Crafted', recipeId })`. Return type becomes `Result<Gear | null>`; check callers.
  - `spendArrow(): Result`: decrement `materials.arrow`, no notices, no `sync()` churn beyond what other commands do.
  - `unequip(slot: GearSlot): Result`.
  - Also add `equippedWeaponKind(): WeaponKind | null` to GameCore. It returns the equipped weapon base's `weapon`, or null.
- [ ] **Step 4: Add refusal translations.**
  - Add both new refusal messages to `src/i18n/refusals.ts`, with keys `refuse.noArrows` and `refuse.nothingEquipped`, plus en/zh/ja.
  - The `tests/i18n/coreRefusals.ts` list (or equivalent) must include them.
  - In `translateRefusal`, when `params.item` is present, replace it with `materialName(params.item)`. This fixes "[系统] copper 不足" → "Copper Ore 不足". English goes through the same path.
  - Add a test for the Chinese and English text.
- [ ] **Step 5: Run** `npm test` and `npx tsc --noEmit`. **Commit** "feat(core): craft arrows, spend arrows, unequip; refusals name the material".

### Task 3: Pure weapon rules — `src/game/weapons.ts`

**Files:**
- Create: `src/game/weapons.ts`
- Test: `tests/game/weapons.test.ts`

- [ ] **Step 1: Write the module's tests first.** Cover:
  - `inArc`: a point straight ahead within reach is hit; one behind is not; one at 60° is hit for a 150° arc but not a 90° arc; the target radius is counted.
  - `inLine`: hits along the facing within reach and half-width; misses beyond reach or to the side.
  - `inCircle`.
  - `chargeFraction(heldMs, spec)`: 0 below `HOLD_START_MS` (250); reaches 1 at `HOLD_START_MS + chargeMs`; clamps.
  - `autoAim`: picks the nearest monster inside the cone and range over a nearer one outside the cone; falls back to the nearest within range; null when nothing is in range.
  - `lerpCharge(spec.hold, f)` for the hammer radius (20→40) and the bow multiplier (0.9→2.2).
  - `WEAPONS` has an entry for every `WeaponKind` plus `'none'`.
- [ ] **Step 2: Implement.** Use this shape (numbers from the spec):

```ts
import type { WeaponKind } from '../data/gear';

export type AttackKind = WeaponKind | 'none';
export const HOLD_START_MS = 250;

export type Shape =
  | { kind: 'arc'; reach: number; arcDeg: number }
  | { kind: 'line'; reach: number; width: number }
  | { kind: 'circle'; ahead: number; radius: number };

export interface TapSpec { shape: Shape; cooldownMs: number; mult: number; hits?: number; gapMs?: number; critBonus?: number; knockback?: number }

export type HoldSpec =
  | { kind: 'dash'; chargeMs: number; distance: number; width: number; mult: number }
  | { kind: 'knives'; chargeMs: number; count: number; spreadDeg: number; range: number; mult: number }
  | { kind: 'spin'; chargeMs: number; radius: number; tickMs: number; mult: number; maxMs: number; dizzyMs: number; speed: number }
  | { kind: 'thrust'; chargeMs: number; reach: number; width: number; mult: number; knockback: number }
  | { kind: 'slam'; chargeMs: number; minMs: number; radius: [number, number]; mult: [number, number]; knockback: number; stunMs: number }
  | { kind: 'shot'; chargeMs: number; range: [number, number]; mult: [number, number]; pierceAtFull: number };

export interface WeaponSpec { tap: TapSpec; hold: HoldSpec | null; ranged?: { range: number; coneDeg: number; speed: number } }

export const WEAPONS: Record<AttackKind, WeaponSpec> = {
  none: { tap: { shape: { kind: 'arc', reach: 18, arcDeg: 90 }, cooldownMs: 450, mult: 1 }, hold: null },
  sword: {
    tap: { shape: { kind: 'arc', reach: 26, arcDeg: 110 }, cooldownMs: 450, mult: 1 },
    hold: { kind: 'dash', chargeMs: 600, distance: 48, width: 14, mult: 1.6 },
  },
  dagger: {
    tap: { shape: { kind: 'line', reach: 18, width: 10 }, cooldownMs: 300, mult: 0.6, hits: 2, gapMs: 120, critBonus: 0.1 },
    hold: { kind: 'knives', chargeMs: 500, count: 3, spreadDeg: 15, range: 90, mult: 0.8 },
  },
  axe: {
    tap: { shape: { kind: 'arc', reach: 26, arcDeg: 150 }, cooldownMs: 650, mult: 1.4 },
    hold: { kind: 'spin', chargeMs: 500, radius: 26, tickMs: 250, mult: 0.6, maxMs: 3000, dizzyMs: 500, speed: 0.5 },
  },
  spear: {
    tap: { shape: { kind: 'line', reach: 36, width: 10 }, cooldownMs: 550, mult: 1.1 },
    hold: { kind: 'thrust', chargeMs: 700, reach: 56, width: 12, mult: 1.8, knockback: 4 },
  },
  hammer: {
    tap: { shape: { kind: 'circle', ahead: 16, radius: 16 }, cooldownMs: 800, mult: 1.8, knockback: 2 },
    hold: { kind: 'slam', chargeMs: 1200, minMs: 400, radius: [20, 40], mult: [1.5, 2.5], knockback: 5, stunMs: 600 },
  },
  bow: {
    tap: { shape: { kind: 'line', reach: 140, width: 6 }, cooldownMs: 500, mult: 0.9 },
    hold: { kind: 'shot', chargeMs: 1000, range: [140, 170], mult: [0.9, 2.2], pierceAtFull: 3 },
    ranged: { range: 140, coneDeg: 70, speed: 260 },
  },
};
```

  Export pure helpers. Each takes plain `{x,y}` points and a facing unit vector, with no Phaser imports:
  - `inArc(origin, facing, target, targetRadius, reach, arcDeg)`
  - `inLine(origin, facing, target, targetRadius, reach, width)`
  - `inCircle(center, target, targetRadius, radius)`
  - `chargeFraction(heldMs, chargeMs)`
  - `lerpCharge([a, b], f)`
  - `autoAim(origin, facing, targets, range, coneDeg)`, returning the target or null
  - `fanDirections(facing, count, spreadDeg)`
  - `hammerReady(heldMs, spec)` (true once `heldMs - HOLD_START_MS >= minMs`)

- [ ] **Step 3: Run** the tests. **Commit** "feat(game): weapon specs, hit shapes, charge and auto-aim".

### Task 4: Pictures — item icons, weapon-in-hand, effect textures

**Files:**
- Create: `src/scenes/itemIcons.ts`
- Modify: `src/scenes/textures.ts`
- Test: `tests/scenes/itemIcons.test.ts` (pure mapping only)

- [ ] **Step 1: Pure mapping.** `iconFor(item)` returns `{ texture: string; frame?: number; tint?: number }`, for:
  - gear by `baseId`;
  - materials by id;
  - tomes by affix id.

  Mapping:
  - **Kenney** `'dungeon'` sheet frames: iron_sword 104, copper_sword 107, daggers 103, axes 119, spears 131, hammers 117. Copper versions of dagger, axe, spear and hammer get tint `0xe0a070`.
  - **Generated** textures (keys `icon_<id>`): copper_bow, iron_bow, arrow, copper_armor, iron_armor, iron_pickaxe, silver_rod, copper, iron, silver, mythril, each fish id, and `icon_tome`. The tome is tinted per affix rarity colour.
  - **Fallback:** `icon_unknown`.

  Also export `RARITY_COLOR: Record<Rarity, number>` with the spec's colours.

  Test that every gear base, every material (fish, ores, supplies) and the tome resolve to a non-fallback icon.
- [ ] **Step 2: Draw the generated icons** in `textures.ts` as 16×16 pixel art. Add a small `pixels(scene, key, rows: string[], palette: Record<string, number>)` helper that bakes a texture from 16 strings of 16 characters (`.` = transparent).
  - Match the Kenney style: dark outline `#2a1d23`, two or three shades per object.
  - Ores: a grey rock with coloured flecks (copper orange, iron tan, silver white-blue, mythril teal).
  - Fish: a side-view fish in each fish's colour.
  - Others: a bow (brown curve and string), an arrow, armor (a tunic in copper or steel), a pickaxe, a fishing rod, a tome (a book with a light page edge, drawn white so it can be tinted), and `icon_unknown` ('?').
- [ ] **Step 3: Effect textures**, baked once:
  - `fx_crescent` (white, 28×28, a curved slash);
  - `fx_streak` (thin line, 20×3);
  - `fx_ring` (white ring, 32×32, drawn at radius 15, scaled at runtime);
  - `fx_crack` (dark ground crack, 32×16);
  - `fx_arrow` (8×3);
  - `fx_knife` (6×3);
  - `fx_whirl` (a broken ring, 40×40);
  - `fx_reticle` (corner brackets, 13×13);
  - `fx_spark` (3×3).

  Everything is white or neutral so it can be tinted.
- [ ] **Step 4: Commit** "feat(art): item icons and weapon effect textures".

### Task 5: Input — hold to charge

**Files:**
- Modify: `src/scenes/controls.ts`, `src/game/touch.ts`, the UIScene ATK pad handler

- [ ] **Step 1: Input changes.**
  - Add `attackHeld: boolean` to `InputSnapshot`: Space or J down, the left mouse button down on the world (only if the press started on the world, so keep a flag set on world `pointerdown` and cleared on `pointerup`), or `touch.attackHeld`.
  - Keep `attack` as the one-frame press.
  - In UIScene, the ATK pad sets `touch.attackHeld = true` on down and false on up or out (follow the GRD pad's pattern).
- [ ] **Step 2: Run** `npx tsc --noEmit`. **Commit** "feat(controls): attack can be held".

### Task 6: ArenaScene — weapon attacks, hold attacks, projectiles

**Files:**
- Modify: `src/scenes/ArenaScene.ts`, `src/entities/Player.ts`, `src/scenes/fx.ts`, `src/game/tuning.ts` (only if a constant moves)
- Modify: `src/audio/sounds.ts` (new sounds, Task 7 can be done together)

Replace `swing()` with a weapon-driven attack system. Behaviour:

- `const kind = core.equippedWeaponKind() ?? 'none'`, read each frame; the spec is `WEAPONS[kind]`. The rarity of the equipped weapon gives the effect tint (`RARITY_COLOR`, with gold motes via `fx.motes` for legendary).
- **Cooldown:** `spec.tap.cooldownMs / attackSpeed`. Move cooldown handling into Player: `tryAttack(now, cooldownMs)`.
- **Melee tap** (every kind except bow): on the press (`input.attack`), if ready, strike the tap shape from the player's position along `facing`:
  - each live monster whose position satisfies the shape (target radius `6 * m.size`) takes `damage(stats.attack * mult, 0, crit)`, with crit chance `stats.critChance + (critBonus ?? 0)`;
  - `hitMonster` handles knockback, slow, kill, lifesteal and sounds; pass `knockback`;
  - keep Tempest chain (`stats.chainHit`) for the first target, as today;
  - **dagger** `hits: 2`: a second identical strike `gapMs` later (`this.time.delayedCall`);
  - each kind gets its own effect texture and sound (Task 7).
- **Charging** (melee kinds with a `hold`, and bow): while `input.attackHeld`, count `heldMs` from the press. Once `heldMs >= HOLD_START_MS`:
  - show a charge bar under the player (a 14×2 rectangle: grey back, fill in the rarity colour, flashing white when full);
  - move at half speed: give `Player.steer` a speed factor argument;
  - play `chargeReady` once when `chargeFraction` reaches 1.
  - Blocking (guard) cancels a charge. Rolling cancels a charge. Opening a panel cancels a charge.
- **On release** after `HOLD_START_MS` (for melee: the tap already fired on the press; that is intended):
  - **dash** (sword): needs full charge, otherwise nothing extra. Move the player `distance` px along facing over 180 ms (velocity, stopping at walls), `grantInvuln(now, 220)`, and hit every monster within `width` of the path segment once, ×1.6. Effect: streaks along the path.
  - **knives** (dagger, full charge): three projectiles along `fanDirections`, speed 220, range 90, ×0.8, each hits one monster.
  - **spin** (axe): starts as soon as the charge is full, while still held, not on release.
    - Every `tickMs` it hits all within `radius` for ×0.6 with knockback 1.
    - The whirl texture spins around the player, the `whirl` sound plays each tick, and you move at `speed`.
    - It ends on release or after `maxMs`. After `maxMs` the player is dizzy for `dizzyMs`: no moving, attacking, rolling or casting, with a few stars or a wobble.
  - **thrust** (spear, full charge): the line shape with the hold's reach and width, ×1.8, knockback +4.
  - **slam** (hammer): needs `hammerReady`; f = `chargeFraction`.
    - Radius = `lerpCharge(radius, f)` and mult = `lerpCharge(mult, f)` at the player's feet, knockback 5, and `stagger(m.brain, stunMs)` with `m.staggerUntil` set.
    - The player hops: a 120 ms tween up 6 px and down, then the slam lands.
    - On landing: the ring effect expands to the radius, `fx.shake(true)`, and the crack decal stays for 1.5 s and fades.
- **Bow:**
  - On release only: under `HOLD_START_MS` it's a quick shot; otherwise f = `chargeFraction(heldMs, 1000)`.
  - Before firing, call `core.spendArrow()` through `session().run(...)` so a refusal shows as a note. Throttle the note to once per 2 s. If it refuses, don't fire.
  - Aim: `autoAim(player, facing, liveMonsters, range, 70)`. If found, fly toward it; otherwise along facing.
  - Range = `lerpCharge(range, f)` (tap: 140), mult = `lerpCharge(mult, f)` (tap: 0.9), pierce = full charge ? 3 : 1.
  - While held past `HOLD_START_MS`, draw `fx_reticle` on the current auto-aim target, updated every frame.
  - Sounds: `bowDraw` when charging starts, `arrowShot` on fire, `arrowHit` on a hit.
- **Projectiles:** a small list in ArenaScene, each `{ sprite, vx, vy, left, pierce, mult, hitIds }`. Each frame:
  - move it;
  - remove it when `left <= 0` or it reaches a solid tile (`isSolid(this.grid, …)`);
  - hit live monsters within `6 * m.size + 3` that aren't in `hitIds`, and decrement `pierce`.

  Damage uses `stats.attack` captured at fire time. Clean up on scene shutdown.
- **Weapon in hand:**
  - Player shows a small weapon image: the item icon at scale 0.6 near the facing hand, depth like the shield, hidden while guarding. Bare hands show nothing.
  - On a tap it rotates through a quick arc (about 120 ms); for a thrust it pokes forward.
  - It updates when the equipped weapon changes; check the kind and base id each frame and swap the texture when different.
- **HUD arrows:** when a bow is equipped, UIScene shows the arrow icon and count near the hotkeys. Add i18n key `hud.arrows` if any text is needed; an icon plus a number needs none.
- All attacks still count as today for behaviour tracking: whatever events `swing()` sent, such as `CriticalHit` and kills via `hitMonster`. Don't send new core events in this plan.
- Hits from the spin, knives and arrows go through `hitMonster`.

- [ ] **Step 1:** Implement the melee taps and the per-kind effects. Run tsc, play-check through the dev server if possible, and commit "feat(game): weapon tap attacks by kind".
- [ ] **Step 2:** Implement charging, the charge bar and the hold attacks (dash, thrust, slam, spin, knives). Commit "feat(game): hold attacks: dash slash, knives, tornado spin, long thrust, ground slam".
- [ ] **Step 3:** Implement the bow, projectiles, auto-aim reticle, arrows and HUD count. Commit "feat(game): bow with auto-aim and charged shots; arrows".
- [ ] **Step 4:** Implement the weapon in hand. Commit "feat(game): equipped weapon shown in hand".

### Task 7: Sounds

**Files:**
- Modify: `src/audio/sounds.ts`
- Test: `tests/audio/sounds.test.ts` (existing; the id list must grow)

- [ ] Add `SfxId`s with chiptune recipes in the existing `Voice` format, following the style of `swing`, `hit` and `parry`:

  | Sound | Recipe | Length | vol (at most) |
  |---|---|---|---|
  | `stab` | short high noise tick and a square blip | ≤ 70 ms | 0.25 |
  | `cleave` | lower, longer noise swoosh | ≤ 160 ms | 0.3 |
  | `whirl` | noise with a falling pitch | ≤ 120 ms | 0.18 |
  | `thrust` | quick rising square | ≤ 120 ms | 0.25 |
  | `smash` | low sine thump and noise | ≤ 200 ms | 0.35 |
  | `slam` | deeper and longer smash, sine 120→40 Hz with a noise burst | ≤ 450 ms | 0.4 |
  | `bowDraw` | soft rising triangle creak | ≤ 300 ms | 0.12 |
  | `arrowShot` | short noise twang and triangle pluck | ≤ 120 ms | 0.25 |
  | `arrowHit` | tick | ≤ 60 ms | 0.25 |
  | `chargeReady` | two-note high square chime | ≤ 160 ms | 0.18 |

  Keep the peak of any sound under 0.95 after `renderVoices`; the existing tests check this. Wire them into Task 6's calls.
- [ ] **Commit** "feat(audio): weapon sounds".

### Task 8: Gear tab in the System panel

**Files:**
- Modify: `src/scenes/UIScene.ts`, `src/i18n/en.ts`, `zh.ts`, `ja.ts`
- Test: i18n coverage runs automatically

- [ ] **Step 1: Tabs.**
  - Add `type SystemTab = 'status' | 'gear'` and a field, defaulting to `'status'`.
  - Header row: `[SYSTEM]` title, then the tab buttons `[Status]` and `<Gear>`, with the selected tab in `<>`, the same pattern as the anvil tabs, measured by width. Keys `sys.tabStatus` and `sys.tabGear`.
  - Status shows what `drawSystem` shows today, minus the old gear list and materials line (they move to Gear). Keep the skills, the sound rows, the loot line, Save data and Language.
  - The tab is remembered while the game runs.
- [ ] **Step 2: Gear tab layout** (canvas 480×270; the panel spans x 20–460, y 20–250; check the real panel bounds in `drawPanel`):
  - **Character box:** x 28–148, y 40–150. Inside it, the player sprite (`'dungeon'` frame `DUNGEON.player`) at scale 4, centred, plus the equipped weapon icon at scale 3 by the right hand. No armor overlay.
  - **Slots:** under the box, at y 158, three 20×20 slots (Weapon, Armor, Tool) at x 32, 72 and 112, labelled underneath with `slot.weapon`, `slot.armor` and `slot.tool`. The border is the rarity colour, or dark grey `#3a4656` when empty.
    - Click a filled slot to call `core.unequip(slot)`.
    - Hover shows the tooltip.
  - **Stats:** below, at y 196: `t('gear.stats', { atk, def, hp })` → "ATK {atk}  DEF {def}  HP {hp}".
  - **Bag:** `t('gear.bag')` "Bag (click to equip)" at x 160, y 32. Grid 8×2 of 20×20 cells with a 4 px gap, starting at (160, 44). Each cell shows the icon at scale 1, centred, with a rarity border; the equipped item's cell gets a small `E` marker or a brighter border.
    - With more than 16 items, show `[<]` and `[>]` buttons and `t('gear.page', { n, total })`.
    - Clicking a cell calls `core.equip(id)`.
  - **Materials:** `t('gear.materials')` at y 100, with a row of icons and counts (only those with qty > 0, at most 9; then `+n`).
  - **Tomes:** `t('gear.tomes')` at y 136, with icons and tier numerals. Hover or click shows the tome's tooltip: `tomeLabel` plus the affix effect text, the same text the anvil uses if it has one.
  - **Loot line:** at the bottom, y 230: `t('gear.loot', { essence, pity, limit })` → "Essence {essence}   Pity {pity}/{limit}".
  - **Tooltip:** a dark box (fill `0x0a0e14`, 1 px border in the rarity colour), kept inside the panel. Lines:
    1. the name in its rarity colour;
    2. `t('gear.tipLine', { rarity, type, stat })`, for example "Rare sword  ATK +14". `type` uses new keys `weapon.sword` … `weapon.bow` and `slot.armor` / `slot.tool` for non-weapons; `stat` is "ATK +n" or "DEF +n";
    3. one line per affix: `tomeLabel(affix)` and its effect;
    4. if another item is equipped in that slot: `t('gear.tipEquipped', { name, stat })` → "(equipped: {name} {stat})" in grey.
  - **Touch:** when `touch.active`, the first tap on a bag cell selects it (tooltip shown) and a second tap on the same cell equips. On desktop, use hover (`pointerover` / `pointerout`) for the tooltip and click to equip.
- [ ] **Step 3: Anvil Craft tab.** Draw the recipe's icon (16×16) left of each Craft button and shift the text right by 20 px. For the arrows recipe, the label is `t('anvil.craftAmmo', { name: 'Arrow', qty: 20 })` → "Craft {name} ×{qty}".
- [ ] **Step 4: Check** by eye with the dev server (`npm run dev`, port 5173) in English, Chinese and Japanese: nothing overlaps or runs out of the panel. Commit "feat(ui): Gear tab with pictures, tooltips and equipment slots; recipe icons".

### Task 9: Smoke test and README

**Files:**
- Modify: `e2e/smoke.spec.ts`, `game/README.md`

- [ ] **Step 1: Extend the smoke test.** Use the `tap(key)` helper already in the file; key presses must be held.
  - Give the player copper and craft a bow and arrows through the dev hook:

    ```js
    page.evaluate(() => {
      const s = (globalThis as any).ascentGame.registry … ;
      …
    })
    ```

    Find how the existing test reaches the session/core, then call `core.craft('copper_bow')` and `core.craft('arrows')` after setting `materials.copper = 10`.
  - Equip the bow by opening the System panel (Tab), switching to the Gear tab (call the UI scene's tab method or click the tab button), and clicking the bow's bag cell.
  - Assert `equipped.weapon` is the bow's id.
  - Press and release attack (Space) and assert the arrow count dropped by 1. No page errors.
- [ ] **Step 2: README.** ASCII only: document the weapon types, tap and hold, arrows, and the Gear tab.
- [ ] **Step 3: Final checks.** `npm test`, `npx tsc --noEmit`, `npm run e2e` (run e2e 3 times; all must pass). Commit "test(game): smoke test equips a bow and fires; README".

---

## Self-review notes

- Spec coverage:
  - Gear tab, slots, tooltips, bag, materials, tomes and recipe icons: Tasks 4 and 8.
  - Refusal fix: Task 2.
  - Six weapons, ATK values and recipes: Task 1.
  - Arrows: Tasks 1, 2 and 6.
  - Tap and hold attacks: Tasks 3, 5 and 6.
  - Effects and rarity tint: Tasks 4 and 6.
  - Sounds: Task 7.
  - Weapon in hand: Task 6.
  - HUD arrows: Task 6.
- Weapon-based behaviour tags and skills are Plan 6, not here.
