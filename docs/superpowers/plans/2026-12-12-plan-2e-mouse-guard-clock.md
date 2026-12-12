# Plan 2E: mouse attack, shield block and clock — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Left-click attacks. Holding right-click or Q raises a shield that blocks (a quarter of the damage) or parries (no damage, and the monster is staggered). Blocking builds a new `guard` behaviour tag. An in-game clock shows under the minimap.

**Architecture:** The core gets a `Block` event, a `guard` tag and save version 3. Pure helpers (`src/game/guard.ts`, `stagger` in `combat.ts`, `clockText`/`isNight` in `daylight.ts`) are unit-tested. `Controls` reads the mouse; `Player` owns the guard state and the shield sprite; `ArenaScene` resolves strikes against the guard; `UIScene` draws the clock and the GRD pad. Spec: `docs/superpowers/specs/2026-12-12-mouse-guard-clock-design.md`.

**Tech Stack:** TypeScript, Phaser 3.90, Vitest, Playwright (installed Edge; never run `npx playwright install`).

**Rules for every task:**
- Work in `game/`.
- Files mix CRLF and LF: use the Edit tool.
- Never commit `.impeccable/` or `.claude/`. Do not push.
- `README.md` is cp1252, not UTF-8: keep it that way and use only ASCII in new text.
- Commit messages end with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before each commit, run `npm test` and `npx tsc --noEmit`. From Task 3 on, also run `npm run e2e`.

---

### Task 1: Core — `Block` event, `guard` tag, save version 3

**Files:**
- Modify: `src/core/types.ts`, `src/core/events.ts`, `src/data/tagRules.ts`, `src/data/skillParts.ts`, `src/core/state.ts`, `src/core/save.ts`
- Test: `tests/data/tagRules.test.ts`, `tests/core/GameCore.events.test.ts`, `tests/core/save.test.ts`

- [ ] **Step 1: Write the failing tests.**

In `tests/data/tagRules.test.ts`, add (match the file's existing import of `tagGains`):

```ts
  it('gives guard for blocks, more for a parry', () => {
    expect(tagGains({ type: 'Block', parry: false })).toEqual({ guard: 1 });
    expect(tagGains({ type: 'Block', parry: true })).toEqual({ guard: 3 });
  });
```

In `tests/core/GameCore.events.test.ts`, add (import `GameCore` and `newGameState` if the file does not already):

```ts
  it('counts blocks and parries toward the guard tag', () => {
    const core = new GameCore(newGameState(1));
    core.handle({ type: 'Block', parry: false });
    core.handle({ type: 'Block', parry: true });
    expect(core.state.behaviour.tags.guard).toBe(4);
  });
```

In `tests/core/save.test.ts`, inside `describe('shrines in saves', ...)`, add:

```ts
  it('upgrades a version 2 save with the guard tag at zero', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = newGameState(1) as any;
    delete old.behaviour.tags.guard;
    delete old.behaviour.thresholdsHit.guard;
    old.version = 2;
    const r = importSave(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.version).toBe(SAVE_VERSION);
    expect(r.value.behaviour.tags.guard).toBe(0);
    expect(r.value.behaviour.thresholdsHit.guard).toBe(0);
  });
```

The existing "upgrades a version 1 save" test must keep passing: it now runs both migrations.

- [ ] **Step 2: Run the tests and check that they fail.**

Run `npx vitest run tests/data tests/core`.

- [ ] **Step 3: Implement.**

`src/core/types.ts`: add `'guard'` at the end of `TAGS`:

```ts
export const TAGS = [
  'stealth', 'aggression', 'evasion', 'precision',
  'endurance', 'patience', 'water', 'earth', 'guard',
] as const;
```

`src/core/events.ts`: add to `ActionEvent`, after the `Dodge` line:

```ts
  | { type: 'Block'; parry: boolean }
```

`src/data/tagRules.ts`: add a case after `Dodge`:

```ts
    case 'Block':
      return { guard: e.parry ? 3 : 1 };
```

`src/data/skillParts.ts`: add to `SKILL_PARTS`:

```ts
  guard: { actions: ['Strike', 'Aura'], elements: ['Stone', 'none'], modifiers: ['Quick', 'Lingering'] },
```

`src/core/state.ts`: change `SAVE_VERSION` to `3`.

`src/core/save.ts`: add a second migration to `MIGRATIONS`:

```ts
  // Version 3 added the guard tag (shield blocks).
  2: (s) => (s.behaviour && typeof s.behaviour === 'object' && s.behaviour.tags && s.behaviour.thresholdsHit
    ? { ...s, behaviour: { ...s.behaviour, tags: { ...s.behaviour.tags, guard: 0 }, thresholdsHit: { ...s.behaviour.thresholdsHit, guard: 0 } } }
    : s),
```

Fix any other compile errors tsc reports from the new tag (any `Record<TagId, ...>` table must list `guard`). No other gameplay changes in this task.

- [ ] **Step 4: Run every check.**

Run `npm test` and `npx tsc --noEmit`. Both must pass.

- [ ] **Step 5: Commit.**

Message: `feat(core): Block event and guard tag (save version 3)`.

---

### Task 2: Pure helpers — block, stagger, clock

**Files:**
- Create: `src/game/guard.ts`
- Modify: `src/game/combat.ts`, `src/game/daylight.ts`
- Test: `tests/game/guard.test.ts`, `tests/game/combat.test.ts`, `tests/game/daylight.test.ts`

- [ ] **Step 1: Write the failing tests.**

`tests/game/guard.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { blockOutcome, PARRY_MS } from '../../src/game/guard';

describe('blockOutcome', () => {
  it('takes full damage with the guard down', () => {
    expect(blockOutcome(10, null, 5000)).toEqual({ taken: 10, blocked: false, parry: false });
  });
  it('blocks to a quarter (rounded up) with the guard up', () => {
    expect(blockOutcome(10, 1000, 5000)).toEqual({ taken: 3, blocked: true, parry: false });
    expect(blockOutcome(1, 1000, 5000)).toEqual({ taken: 1, blocked: true, parry: false });
  });
  it('parries a strike that lands within PARRY_MS of raising the guard', () => {
    expect(blockOutcome(10, 5000 - PARRY_MS, 5000)).toEqual({ taken: 0, blocked: true, parry: true });
    expect(blockOutcome(10, 5000 - PARRY_MS - 1, 5000).parry).toBe(false);
  });
});
```

In `tests/game/combat.test.ts`, add (import `stagger` and `newBrain` from `../../src/game/combat`, and `stepBrain` if needed):

```ts
  it('stagger holds a monster in recover, so it does not strike', () => {
    const b = newBrain();
    b.state = 'telegraph';
    b.timer = 10;
    stagger(b, 1000);
    expect(b.state).toBe('recover');
    expect(stepBrain(b, 5, 500).strikes).toBe(false);
    expect(b.state).toBe('recover');
    stepBrain(b, 5, 600);
    expect(b.state).toBe('chase');
  });
```

In `tests/game/daylight.test.ts`, add (import `clockText` and `isNight`):

```ts
  it('shows the clock from 06:00 round to 06:00 in 10-minute steps', () => {
    expect(clockText(0)).toBe('06:00');
    expect(clockText(0.25)).toBe('12:00');
    expect(clockText(0.6)).toBe('20:20');
    expect(clockText(0.75)).toBe('00:00');
    expect(clockText(1)).toBe('06:00');
  });
  it('calls it night once it is darker than half the deepest night', () => {
    expect(isNight(0.3)).toBe(false);
    expect(isNight(0.8)).toBe(true);
    expect(isNight(0.99)).toBe(false);
  });
```

- [ ] **Step 2: Run the tests and check that they fail.**

- [ ] **Step 3: Implement.**

`src/game/guard.ts`:

```ts
/** Shield block numbers. */
export const GUARD_SPEED = 0.4;   // movement while guarding, as a fraction
export const PARRY_MS = 200;      // a strike this soon after raising the guard is parried
export const STAGGER_MS = 1000;   // how long a parried monster reels

/**
 * What a monster's strike does to the player. `guardSince` is the game time the guard went up,
 * or null while it is down. Blocked: a quarter of the damage (rounded up). Parried: none.
 */
export function blockOutcome(raw: number, guardSince: number | null, now: number): { taken: number; blocked: boolean; parry: boolean } {
  if (guardSince === null) return { taken: raw, blocked: false, parry: false };
  if (now - guardSince <= PARRY_MS) return { taken: 0, blocked: true, parry: true };
  return { taken: Math.ceil(raw / 4), blocked: true, parry: false };
}
```

`src/game/combat.ts`: add after `alert`:

```ts
/** A parry: the monster reels for `ms`, neither moving nor striking, then chases again. */
export function stagger(b: Brain, ms: number): void {
  b.state = 'recover';
  b.timer = ms;
}
```

`src/game/daylight.ts`: add:

```ts
/** The in-game clock, "HH:MM" in 10-minute steps. Each day runs from 06:00 to 06:00. */
export function clockText(fraction: number): string {
  const minutes = (6 * 60 + Math.floor((clamp01(fraction) * 24 * 60) / 10) * 10) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Night for the clock's colour: darker than half the deepest night. */
export function isNight(fraction: number): boolean {
  return nightDarkness(fraction) > MAX_NIGHT / 2;
}
```

- [ ] **Step 4: Run every check.**

Run `npm test` and `npx tsc --noEmit`.

- [ ] **Step 5: Commit.**

Message: `feat(game): block, parry, stagger and clock helpers`.

---

### Task 3: Mouse input, the shield and blocking in play

**Files:**
- Modify: `src/game/touch.ts`, `src/scenes/controls.ts`, `src/scenes/textures.ts`, `src/entities/Player.ts`, `src/entities/Monster.ts`, `src/scenes/ArenaScene.ts`

- [ ] **Step 1: Add a touch flag (`src/game/touch.ts`).**

Add `guardHeld: false,` after `interactHeld: false,`.

- [ ] **Step 2: Read the mouse in `src/scenes/controls.ts`.**

- Add `guard: boolean;` to `InputSnapshot`, with the comment `/** Held: right mouse button, Q or the GRD pad. */`.
- Add `'Q'` to `KeyName` and to the `addKeys` string.
- Add these fields to the class:

```ts
  private clicked = false;
  private readonly mouse: Phaser.Input.Pointer | undefined;
```

- At the end of the constructor, add:

```ts
    // A left click on the world attacks. Clicks on HUD controls never get here (the UI scene takes them),
    // and touch taps do not count: touch has the ATK pad.
    this.mouse = scene.input.mousePointer;
    const onDown = (p: Phaser.Input.Pointer) => { if (!p.wasTouch && p.leftButtonDown()) this.clicked = true; };
    scene.input.on('pointerdown', onDown);
    scene.events.once('shutdown', () => scene.input.off('pointerdown', onDown));
```

- In `read()`:
  - add `|| this.clicked` to `attack`;
  - add `guard: k.Q.isDown || touch.guardHeld || (this.mouse !== undefined && !this.mouse.wasTouch && this.mouse.rightButtonDown()),`;
  - after building `snap`, add `this.clicked = false;`.

- [ ] **Step 3: Add the shield texture (`src/scenes/textures.ts`).**

Inside `makeTextures`, add:

```ts
  bake(scene, 'shield', 7, 9, (g) => {
    g.fillStyle(0x5a6a80).fillRect(0, 0, 7, 6).fillTriangle(0, 6, 7, 6, 3.5, 9);
    g.fillStyle(0xc8d4e4).fillRect(1, 1, 5, 4);
    g.fillStyle(0x7fd0ff).fillRect(3, 1, 1, 6);
  });
```

- [ ] **Step 4: Give the player a guard (`src/entities/Player.ts`).**

- Import `GUARD_SPEED` from `'../game/guard'`.
- Fields:

```ts
  /** Game time the guard went up, or null while it is down. */
  guardSince: number | null = null;
  private shield!: Phaser.GameObjects.Image;
```

- At the end of the constructor, add `this.shield = scene.add.image(x, y, 'shield').setVisible(false);`.
- In `preUpdate`, after `this.look.update(delta);`, add:

```ts
    // The shield is held in front: drawn behind the player when facing up, in front otherwise.
    this.shield.setPosition(this.x + this.facing.x * 6, this.y + this.facing.y * 4 + 2)
      .setDepth(this.facing.y < -0.5 ? 4.9 : 5.1).setFlipX(this.facing.x < 0);
```

- In `destroy`, add `this.shield?.destroy();` before `super.destroy(fromScene);`.
- Add:

```ts
  /** Raise or lower the guard. `now` is game time. */
  setGuard(up: boolean, now: number): void {
    if (up) this.guardSince ??= now;
    else this.guardSince = null;
    this.shield.setVisible(up);
  }

  /** Can a strike reach the player right now (not rolling, not invulnerable)? */
  exposed(now: number): boolean {
    return !this.dodging(now) && now >= this.invulnUntil;
  }
```

- In `steer`, change the speed line to `v.scale(PLAYER_SPEED * stats.moveSpeed * (this.guardSince !== null ? GUARD_SPEED : 1));`.
- In `fall()`, add `this.setGuard(false, 0);` as the first line.

- [ ] **Step 5: Show a stagger on monsters (`src/entities/Monster.ts`).**

- Add the field:

```ts
  /** Game time until which a parried monster reels (for its dazed tint). */
  staggerUntil = 0;
```

- In `showState`, add this branch after the flash branch:

```ts
    else if (now < this.staggerUntil) this.setTint(0xb8b8b8);
```

- [ ] **Step 6: Resolve strikes against the guard (`src/scenes/ArenaScene.ts`).**

- Imports:
  - `blockOutcome, STAGGER_MS` from `'../game/guard'`;
  - add `stagger` to the `'../game/combat'` import.
- In `update`, replace:

```ts
    this.player.steer(input, stats, now, this.uiOpen);

    if (!this.uiOpen) {
```

with:

```ts
    // Guarding: slow, and no attacks, rolls or casts until the guard comes down.
    const guarding = !this.uiOpen && input.guard && !this.player.dodging(now);
    this.player.setGuard(guarding, now);
    this.player.steer(input, stats, now, this.uiOpen);

    if (!this.uiOpen && !guarding) {
```

- In `updateMonsters`, replace the body of `if (strikes && d <= reach + 6 + rollReach) { ... }` with:

```ts
        const raw = damage(m.def.damage, stats.defense, false);
        const g = blockOutcome(raw, this.player.guardSince, now);
        if (g.blocked && this.player.exposed(now)) {
          session().send({ type: 'Block', parry: g.parry });
          this.fx.hit(this.player.x + this.player.facing.x * 6, this.player.y + this.player.facing.y * 4, g.parry);
          if (g.parry) {
            stagger(m.brain, STAGGER_MS);
            m.staggerUntil = now + STAGGER_MS;
            this.fx.hitStop(60);
          }
        }
        const taken = g.taken > 0 ? this.player.struck(now, g.taken) : 0;
        if (taken > 0) {
          session().send({ type: 'DamageTaken', amount: taken });
          this.lastHitBy = m.def.name;
          this.fx.shake();
          this.fx.number(this.player.x, this.player.y - 10, taken, 'taken');
        }
```

(Keep `this.lastHitBy = m.def.name;` inside `if (taken > 0)`, where Plan 2D put it.)

- [ ] **Step 7: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 8: Commit.**

Message: `feat(game): left-click attacks; hold right-click or Q to block, parry staggers`.

---

### Task 4: HUD — clock, controls list, GRD pad, no right-click menu

**Files:**
- Modify: `src/scenes/UIScene.ts`

- [ ] **Step 1: Make the changes.**

- Import `clockText, dayFraction, isNight` from `'../game/daylight'`.
- `KEY_LINES` becomes:

```ts
const KEY_LINES: readonly [string, string][] = [
  ['WASD', 'move'], ['LMB/Space', 'attack'], ['RMB/Q', 'guard'], ['Shift', 'roll'], ['E', 'interact'],
  ['1-4', 'skills'], ['Tab', 'System'], ['M', 'map'], ['Wheel', 'zoom'], ['H', 'hide keys'],
];
```

- Add `private clock!: Phaser.GameObjects.Text;`.
- In `create()`, before the controls list, add:

```ts
    // The in-game clock, at the edge under the minimap.
    this.clock = this.add.text(VIEW_W - 6, MM_Y + MM_H + 3, '', FONT).setOrigin(1, 0).setDepth(5);
    // Right-click guards, so the browser's menu stays shut over the game.
    this.input.mouse?.disableContextMenu();
```

- In the controls-list code:
  - change `const whatCol = this.add.text(38, 3, ...` to `const whatCol = this.add.text(keyCol.width + 10, 3, ...`;
  - change `boxW` to `keyCol.width + 10 + whatCol.width + 4`;
  - change the container's y from `MM_Y + MM_H + 6` to `MM_Y + MM_H + 18`.
- In `update()`, after the `this.keysText.setVisible(...)` line, add:

```ts
    const f = dayFraction(s.nextDayInMs);
    this.clock.setText(`Day ${st.world.day} \u00b7 ${clockText(f)}`).setColor(isNight(f) ? '#9ab8ff' : '#ffe08a')
      .setVisible(this.panel === 'none');
```

- In `addTouchControls`:
  - change both `96` y values (SYS and MAP pads) to `104`;
  - add a held GRD pad:

```ts
    pad(VIEW_W - 94, VIEW_H - 72, 'GRD', () => { touch.guardHeld = true; }, () => { touch.guardHeld = false; });
```

- [ ] **Step 2: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 3: Commit.**

Message: `feat(game): clock under the minimap; controls list shows mouse; GRD touch pad`.

---

### Task 5: Browser test and README

**Files:**
- Modify: `e2e/smoke.spec.ts`, `README.md`

- [ ] **Step 1: Extend the browser test.**

In `e2e/smoke.spec.ts`, after the controls-list (H) checks, add:

```ts
  // The clock shows under the minimap.
  const clock = await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').clock.text as string);
  expect(clock).toMatch(/^Day \d+ \u00b7 \d\d:\d\d$/);

  // Holding Q raises the guard; letting go lowers it.
  await page.keyboard.down('q');
  await expect.poll(() => inWorld(page, 'w.player.guardSince !== null')).toBe(true);
  await page.keyboard.up('q');
  await expect.poll(() => inWorld(page, 'w.player.guardSince === null')).toBe(true);
```

- [ ] **Step 2: Update the README (ASCII only, file stays cp1252).**

- Under "Graphics and map", add after the **Controls list.** bullet:

```md
- **Clock.** The in-game time sits under the minimap (each 20-minute day runs 06:00 to 06:00; blue at night). It stands still inside gates.
```

- Add a short section before "## How it fits together":

```md
## Mouse and shield

- **Left-click** attacks the way you face (Space and J still work).
- **Hold right-click** (or **Q**, or the GRD touch pad) to raise a shield: you move slowly and cannot attack, roll or cast.
- A blocked hit does a quarter of its damage. Raise the shield just before a hit lands (within 0.2 s) to **parry**: no damage, and the monster reels for a second.
- Blocking builds the **Guard** behaviour (1 per block, 3 per parry), which can unlock Stone Auras and Quick Strikes.
```

- [ ] **Step 3: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 4: Commit.**

Message: `test(game): smoke test covers the clock and guarding; README`.
