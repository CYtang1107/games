# Plan 8: Steam basics

Design: `docs/superpowers/specs/2026-12-13-steam-basics-design.md`. Branch `claude/ascent-steam-basics`.
All paths are under `game/`. One commit per task; pure rules start with a failing vitest test.

## How the code works today

- `src/scenes/controls.ts` `Controls.read()` turns fixed keys (WASD/arrows, Space/J, Shift/K, E, Q,
  1-4, R), the mouse and the touch pads into an `InputSnapshot` each frame for the play scenes.
- `UIScene` adds its own keys (Tab/I System, M map, N mute, H hide, Esc, +/-, death-screen keys) and
  draws every panel into `panelLayer` with interactive Text buttons and cards (`pointerdown`).
- `TitleScene` has an item list with `sel`, moved by arrows and pressed by Enter/Space.
- Sound volume rows live on the Status tab; language is a button there and on the title.
- `fx.ts` `reducedMotion()` follows `prefers-reduced-motion`; `Fx.shake` and `hitStop` respect it.

## Tasks

1. **Pad mapping (pure).** `src/game/padMap.ts`: standard button indices, `padFrame(buttons, axes)`
   with dead zone, `PadEdges` (just-pressed), `NavRepeat` (300/120 ms). Tests in
   `tests/game/padMap.test.ts`.
2. **Pad in play.** Enable `input.gamepad` in `main.ts`. `src/scenes/pad.ts` reads pad 1 from the
   scene's gamepad plugin. `Controls` merges pad move, attack (held), roll, guard, interact, skills,
   soul and right-stick aim into `InputSnapshot` (`aimX/aimY`). `Player.steer` faces the aim;
   `fireBow` / reticle skip auto-aim while aiming. `UIScene` maps Start/Back to System/map, notes
   "controller detected", tracks the last input device (`src/game/inputMode.ts`).
3. **Display prefs (pure) + Settings scene.** `src/game/prefs.ts` (`ascent.display`) with tests.
   `SettingsScene` with fullscreen, music/effects/mute, shake, reduced motion, language. Opens from
   the title menu and a System-panel button; volume rows move off the Status tab. F11 / Alt+Enter in
   `main.ts`. `Fx` reads shake and reduced motion live. Fullscreen restore on first input.
4. **Bindings (pure) + rebinding.** `src/game/bindings.ts` (`ascent.keys`): defaults, validate, rebind
   refusals, clear, reset, labels; tests. A Controls page in `SettingsScene`. `Controls`, `UIScene`
   (System, map, death screen, keys help, HUD hint) and `FishingScene` read the bindings.
5. **Focus navigation (pure) + pad focus in panels.** `src/game/focusNav.ts` `nextFocus` with tests.
   `src/scenes/panelFocus.ts` `PanelFocus` used by `UIScene` (all panels) and `SettingsScene`; title
   menu on the pad.
6. **Pad glyphs.** Keys help shows pad labels when the pad was used last; the title shows a
   controller line.
7. **e2e + README.** `e2e/settings.spec.ts` (rebind, fullscreen/stored, stubbed gamepad), README
   "Controller and settings" section (ASCII), screenshots.

## Checks

`npm test`, `npx tsc --noEmit`; e2e on a temporary config at port 5201 (5199 is taken), three passes.
