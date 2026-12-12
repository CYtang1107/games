# Ascent: mouse attack, shield block and clock (Plan 2E design)

Approved 12 Dec 2026. Builds on Plans 2A–2D (`game/`).

## Mouse

- **Attack.** Left-click attacks the way the player faces, the same as Space or J. A click on a HUD control (hotkey box, minimap, panel button) is not an attack: Phaser's `globalTopOnly` gives it to the UI scene. Touch taps never attack; touch has the ATK pad.
- **Guard.** Hold right-click, or Q on the keyboard, to guard. Touch screens get a held GRD pad.
- **Right-click menu.** The browser menu is disabled over the game.

## Shield block

- **While guarding:**
  - a small shield shows in front of the player;
  - movement drops to 40% speed;
  - attacking, rolling and casting are ignored;
  - no guard during a roll, while a panel is open, or after falling.
- **Block.** A monster strike on a guarding player who is open to hits (not rolling, not invulnerable) is blocked.
  - The player takes `ceil(damage / 4)` and sparks fly.
  - Blocking works from any direction.
- **Parry.** If the guard went up at most 200 ms before the strike lands:
  - the player takes no damage;
  - the monster is staggered for 1000 ms: its brain goes to `recover` with that timer, so it neither moves nor strikes;
  - it shows a dazed tint;
  - a 60 ms hit-stop marks the moment.
- **Behaviour.**
  - Each block sends `{ type: 'Block', parry }` to the core.
  - A new tag, `guard`, gains 1 per block and 3 per parry, the same as evasion from dodges.
  - Guard skill parts: actions Strike and Aura, elements Stone and none, modifiers Quick and Lingering.
- **Save.**
  - Adding a tag raises the save version from 2 to 3.
  - Migration 2 → 3 adds `guard: 0` to `behaviour.tags` and to `behaviour.thresholdsHit`.

## Clock

- **Where.** Text under the minimap at the top right, for example `Day 2 · 14:30`.
- **Time.** In 10-minute steps; the day runs from 06:00 to 06:00 (`06:00 + fraction × 24 h`).
- **Colour.** Yellow by day, blue at night (night = darker than half the deepest night).
- **In a gate.** It stands still, because the day clock does.
- **Hiding.** It hides while a panel is open.
- **Layout.**
  - The controls list moves below the clock and gains the mouse rows (`LMB/Space attack`, `RMB/Q guard`).
  - On touch screens, the SYS and MAP pads move from y 96 to y 104, clear of the clock.

## Testing

- **Pure helpers:**
  - `blockOutcome` (open, block, parry, the 200 ms edge);
  - `stagger`;
  - `clockText`, including 06:00 at both ends;
  - `isNight`.
- **Core:**
  - `Block` tag gains;
  - a `Block` event raises `guard`;
  - migration 2 → 3, and a v1 save still loads.
- **e2e:**
  - holding Q raises the guard, and releasing lowers it;
  - the clock text reads `Day N · HH:MM`.
- **By hand in the browser:** left-click attack, right-click guard, block, parry.
