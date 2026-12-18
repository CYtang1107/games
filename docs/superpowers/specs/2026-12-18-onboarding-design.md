# Onboarding: a story intro and first-steps quests

Date: 18 Dec 2026. Roadmap item 8. Built on main (3e6205e).

## Why

A new player now lands in the field with only a key list and a goal line. Steam players decide in the first few minutes, so a new game should:

- explain why the player is here;
- teach move, attack, roll, guard and parry by doing them;
- end at the first gate.

It must cost nothing to someone who has played before.

## 1. Story intro (`IntroScene`)

- Plays once, the first time a **new game** starts, before the world. It never plays for a loaded or imported save.
- It has four panels. Each is a short line of text fading in over a simple backdrop painted with Phaser graphics (no new image files). Panels advance after about 4 s, or on any key, click, tap or gamepad button. **Esc** or **Start** skips to the world, and the bottom corner says so: "Esc: skip".
- The story is original to Ascent:
  1. A night valley; a thin crack of light opens in the sky. "Ten winters ago, the first Gate opened above the valley."
  2. Many small gates glow along hills. "Since then they open every dawn. Monsters walk out; treasure waits inside."
  3. A lantern-lit house; a small figure. "Hunters climb them for a living. You were never one of them."
  4. A blue System frame flickers on. "[SYSTEM] Climber found. The Ascent begins." Then fade to the world.
- The pause journal gets a **Replay intro** button.
- All text is in en, zh and ja. Reduce motion swaps the fades for plain cuts.

## 2. First-steps quests

- A short chain of System quests, shown as a small "[QUEST]" card under the goal line. A step's card replaces the goal line while that step is active.
- Each finished step pays a small Essence reward, shown in the System log with a chime.

| # | Quest | Done when | Reward |
|---|---|---|---|
| 1 | Move | walked 6 tiles | 10 |
| 2 | Strike the training dummy 3 times | 3 hits on the dummy | 10 |
| 3 | Roll | 1 roll | 10 |
| 4 | Guard the dummy's swing | 1 blocked hit (guard or parry) | 15 |
| 5 | Parry it: guard just as it swings | 1 perfect parry | 25 |
| 6 | Use the Lucky Draw | first draw (existing) | — (the draw itself) |
| 7 | Equip your weapon | weapon equipped | 10 |
| 8 | Defeat a monster in the field | first kill | 15 |
| 9 | Enter a gate | entered any gate | 30 + achievement **First Light** |

- Steps show their key from the player's own bindings (keyboard or gamepad, whichever was used last), e.g. "Press Shift to roll".
- After step 9, the quest card goes away and the normal goal line takes over.
- Settings gets a **Tutorial: on/off** toggle. Turning it off ends the chain at once with no rewards. The Status tab says it can be turned back on only from a new game.

## 3. Training dummy

- A straw dummy stands a few tiles from the home house, inside the home region, on a walkable tile. It is added to the map legend as a new character, or placed by code at a fixed tile; whichever fits the map code better.
- It takes hits with a flash, a wobble and damage numbers, and never dies. It is solid.
- While quest step 4 or 5 is active and the player is within 3 tiles, it winds up for 0.8 s (a clear red tell) and swings every 3 s. A swing deals 0 damage but counts as a hit the player could block or parry, using the same guard and parry code as monsters.
- Hits on the dummy give no XP, drops, tags or weapon tallies. That keeps skill and behaviour systems from being farmed.
- It stays after the tutorial as a practice target.

## Save

- SAVE_VERSION 12.
- `tutorial?: { step: number; done: boolean }`.
- `introSeen?: boolean` on `world`.
- **Migration from v11:** `tutorial = { step: 9, done: true }` and `introSeen = true`, so existing players never see either.
- `Session.fresh` starts `{ step: 0, done: false }` with `introSeen: false`.
- Validation: step must be 0–9, and `done` a boolean.

## Achievement

- **First Light:** finish the first-steps quests.

## Tests

- Unit tests (`tests/core/tutorial.test.ts`):
  - steps advance only in order, from the right events;
  - rewards are paid once;
  - turning the tutorial off ends it with no rewards;
  - migration from v11 marks it done;
  - a fresh save starts at step 0;
  - dummy hits give no XP or tags.
- e2e `e2e/onboarding.spec.ts`:
  - a new game shows the intro, and Esc skips it;
  - step 1 completes after walking;
  - hitting the dummy completes step 2;
  - a continued save from v11 shows no intro and no quest card;
  - Replay intro from the journal works.
- Existing e2e specs that start a new game must skip the intro through a test hook or Esc, so they keep passing.

## Out of scope

- Voice-over.
- New music.
- A tutorial for fishing, mining or smithing (the goal line already points at them).
- Localised art.
