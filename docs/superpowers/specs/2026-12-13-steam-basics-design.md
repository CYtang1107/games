# Steam basics: controller, settings, key rebinding

Date: 13 Dec 2026. Branch `claude/ascent-steam-basics` (built on the boss work). Paths are under `game/`.

## Goal

Make Ascent feel like a polished Steam release: it plays fully on an Xbox or PlayStation pad, it has
a Settings menu (fullscreen, sound, motion, language, key rebinding), and all of it is kept in the
browser, never in the game save, and gives no gameplay advantage.

## Controller

Phaser's gamepad plugin is turned on in the game config (`input.gamepad: true`). The first connected
pad with the standard mapping is read each frame. Button names follow the Xbox layout; PlayStation
buttons sit in the same places (Cross = A, Circle = B, Square = X, Triangle = Y, L1 = LB, ...).

| Pad | Action |
| --- | --- |
| Left stick or d-pad | move |
| A (hold) | attack (hold for the weapon hold attacks) |
| B | roll |
| LB or LT (hold) | guard |
| X (hold) | interact |
| Y / RB / RT / R3 | skill slot 1 / 2 / 3 / 4 |
| L3 | soul skill |
| Right stick | aim: the hero faces where it points, and the bow shoots straight that way (no auto-aim) |
| Start | System panel |
| Back / Select | map |

Skill slots: Y, RB and RT are the three easiest buttons to reach while A attacks and B rolls, so they
take slots 1-3 in that order; slot 4 goes on R3 (click the right stick). This keeps every slot one
press away, with no modifier to hold.

Stick dead zone 0.35; a stick past it counts as a direction (the game moves in 8 directions).

### Panels

A focus model is added on top of the panels instead of rewriting them. Every panel already builds
its controls as interactive objects (buttons, cards, rows) with a `pointerdown` handler inside the
panel container. `PanelFocus` collects those objects after each redraw, in screen order, and keeps
one focused:

- D-pad or left stick moves the focus to the nearest control in that direction (pure
  `nextFocus`, tested). Holding repeats after 300 ms, every 120 ms.
- A fires the focused control's `pointerdown` (exactly what a click does).
- B goes back: closes the panel (the choice and death screens cannot be closed, as today).
- The focused control gets a gold outline and its `pointerover` (so hover tips show).
- After a redraw the focus goes to the control nearest to where it was, so it does not jump.

This covers the System tabs, Gear, Merchant, Quest board, Lucky Draw, the anvil, the choice and death
screens and the Settings menu. The title screen already has a selection; the pad moves it and A
presses it.

### Keys help and note

The keys help under the minimap shows pad glyphs (LS, A, B, X, Y/RB/RT/R3, LB/LT, Start, Back, RS)
when a pad was the last input used, and the bound keyboard keys otherwise. Any key or mouse press
switches back. When a pad is first seen, a System line says it was detected, and the title shows a
small "Controller detected" line.

## Settings menu

A new `SettingsScene` drawn over the title screen or the System panel. It opens from a new
**Settings** item on the title menu and a **[ Settings ]** button on the System panel (Status tab).
Arrows / mouse / pad move and choose; Esc, B or **[ Close ]** go back.

Rows:

- **Fullscreen** On/Off: `scale.startFullscreen()` / `stopFullscreen()`. F11 and Alt+Enter toggle it
  too (handled on the page's own `keydown`, so the browser treats it as a user gesture). The choice is
  stored; when it is On, the next page load goes fullscreen on the first click or key press
  (browsers refuse fullscreen without one).
- **Music** and **Effects** volume (-/+ in quarters) and **Sound** on/off: the existing controls move
  here from the Status tab (the N key still mutes).
- **Screen shake** On/Off: off stops camera shake.
- **Reduced motion** On/Off: starts from the system setting (`prefers-reduced-motion`); when on there
  is no shake and no hit-stop, as today.
- **Language**: the existing cycle.
- **Controls...**: opens the rebind page.

### Key rebinding

Actions: up, down, left, right, attack, guard, roll, interact, skills 1-4, soul, System, map. Each
has a main and a second key (defaults: W/Up, S/Down, A/Left, D/Right, Space/J, Q/-, Shift/K, E/-,
1-4, R/-, Tab/I, M/-). The mouse buttons stay as they are (left attacks, right guards).

- Choose a slot, then press a key. Esc cancels. Backspace or Delete clears a second key (the main key
  cannot be empty).
- A key already used by another action is refused, with a line saying which action has it. So two
  actions never share a key.
- Reserved keys cannot be bound: Esc, Enter, Backspace, Delete, F11, N (mute), H (hide keys), and
  +/- (zoom).
- **Reset to defaults** restores the table.
- Stored as JSON under `ascent.keys`. A damaged or invalid table (unknown action, duplicate key,
  reserved key, empty main key) falls back to the defaults.
- Every place that reads game keys uses the table: play controls, the System and map keys, the death
  screen (up/down, attack/interact to wake), fishing (attack key casts), the keys help and the HUD
  "+points (Tab)" hint. Menu keys (arrows, Enter, Esc) stay fixed.

Pad button rebinding is skipped (costly; the layout above is standard).

## Storage

All in localStorage next to zoom and language: `ascent.keys` (bindings), `ascent.display`
(`{ fullscreen, shake, reduceMotion }`, `reduceMotion` null = follow the system), and the existing
`ascent.audio` and `ascent.lang`. Nothing goes in the save or the cloud bundle.

## Testing

- vitest: bindings (defaults, read/write, validation, rebind refusals, reset), pad mapping (stick dead
  zone, buttons to actions, edges, repeat), focus navigation, display prefs.
- e2e `e2e/settings.spec.ts`: rebind attack to a new key and see it attack; toggle fullscreen (or
  check the stored setting); stub `navigator.getGamepads` in an init script and check that the stick
  moves the hero and Start opens the System panel, and that A presses a focused control.
