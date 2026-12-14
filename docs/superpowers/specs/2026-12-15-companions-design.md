# Companions: elites and bound shades

Date: 15 Dec 2026. Roadmap item 6 ("companions bound from elites"). Built on `claude/ascent-classes`.

## Why

The game has bosses, souls, classes and a tower, but the player always fights alone. A "bind the monster you just beat" moment gives every gate floor a small jackpot, gives the player a growing roster to collect and level, and is the kind of moment players clip and share.

## Elites

- In a gate (not the arena, not the overworld), each floor's normal monsters have a 50% chance that one of them is an **elite**. The tower's Elite modifier makes it certain and adds a second elite.
- An elite is the same monster at 1.35× size with a gold glow under it and a small "Elite" label above it.
- It has ×3 HP, ×1.5 damage and gives ×3 XP. Its gear drop chance is doubled.
- Bosses and boss adds are never elites.

## Binding

- When an elite dies, its body stays for 5 seconds as a dark silhouette, with a prompt: "Bind [interact key]" (keyboard key, or the gamepad button bound to interact).
- Binding rolls once per elite. Chance = 55% + 1% per PER point above 5 + half the Luck crit bonus, capped at 90%. The roll uses the game's own `Rng` so it is replayable.
- Success: purple rise effect, the "skShadowStep" sound, a toast "Shade bound: Grey Wolf", and the shade joins the roster.
- Failure: the body crumbles to dust with a toast "The shade slipped away".
- If the roster is full (12), the prompt reads "Roster full" and binding is not offered.

## Shades (companions)

- Saved as `state.companions: Companion[]` and `state.activeShades: string[]` (ids).
  - `Companion = { id, monsterId, level, xp }`. Level 1–10.
- Active slots: 1 at ranks E–C, 2 at rank B and A, 3 at rank S.
- Only active shades appear, and only in gates and the tower. They spawn next to the player on every floor.
- Look: the monster's sprite, dark purple tint, 0.8 alpha, a faint trail.
- Behaviour: follow the player within 40 px. If a monster is within 110 px of the player, move to the nearest one and attack when in reach. Monsters keep targeting the player; shades take no damage.
- Damage per hit = monster damage × (0.5 + 0.07 × level). Attack interval comes from the kind (below). Shades do not hit boss shields or puzzles; they do hit bosses.
- Shade XP: each kill a shade lands gives it the monster's XP / 4. Level n needs 60 × n² XP. Level-up shows a toast.

### Kind perks

| Monster | Interval | Perk |
|---|---|---|
| Slime | 1.2 s | Hits slow 30% for 1.5 s |
| Grey Wolf | 0.8 s | Quick: moves 25% faster |
| Tusk Boar | 1.3 s | Hits knock back hard |
| Stone Imp | 1.6 s | Heavy: +50% damage |
| Cave Bat | 0.7 s | Quick: moves 25% faster |
| Ember Crab | 1.4 s | Hits burn: 20% extra damage over 2 s |
| Hive Drone | 1.1 s | Leech: each hit heals the player 1% max HP |
| Void Acolyte | 1.5 s | Pierce: hits every monster in a short line |

Unknown monster ids fall back to Slime's row.

## Shades tab

- A new System tab, "Shades", after Souls.
- It lists the roster as cards: a monster picture in shade colours, name, level, an XP bar, and the perk in one line.
- Each card has **Set active** / **Rest** and **Release** buttons. Release asks to confirm.
- The header shows "Active 1/2".
- Keyboard, mouse and gamepad all work through the existing panel focus code.

## Achievements

- **Arise:** bind your first shade.
- **Legion:** have 8 shades at once.
- **Kinship:** raise a shade to level 10.

## Save

- SAVE_VERSION 10. The migration adds `companions: []` and `activeShades: []`.
- `validate.ts` checks the ids, monster ids, levels (1–10), the roster cap, and that active ids exist and fit the slot count.
- Imported saves with too many active shades are trimmed rather than refused.

## Text

All new text in en, zh and ja.

## Tests

- Unit tests (`tests/core/companions.test.ts`):
  - bind chance and cap;
  - active slots by rank;
  - XP and levelling;
  - roster cap;
  - set active and rest;
  - release;
  - perks table fallback.
- Save tests: migration from v9, validation.
- Achievement tests.
- e2e `e2e/companions.spec.ts`:
  - with a test hook, spawn an elite in a gate;
  - kill it, bind it with a forced roll, and see the shade in the Shades tab;
  - set it active, and see it spawn beside the player on the next floor.

## Out of scope

- Shades in the overworld or town.
- Shade skills, equipment or names.
- Shades taking damage.
