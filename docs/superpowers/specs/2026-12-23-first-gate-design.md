# The First Gate: a final boss and an ending

## Why
The intro says "Ten winters ago, the first Gate opened above the valley", and nothing ever comes back to it. Rank S has no goal but the endless tower. This adds the end of the story: a sealed Gate the player sees from the first day, a final fight, a choice, and an ending. The game goes on afterwards.

## Story
The first hunter to enter the first Gate never came back. For ten winters they have held it shut from the inside. They made the System to look for someone strong enough to relieve them. The player is that someone. The boss is **The First Climber** (use they/them).

## The sealed Gate (home region)
- A broken stone ring stands on open grass near tile (26, 4) of the home map, from the first day. Its label shows only within 3 tiles, like the tower's.
- Three marks on the ring light up as conditions are met:
  1. Rank S.
  2. The Eclipse Monarch beaten (`bossRecord.eclipse_monarch`).
  3. All five guardian souls (`souls` holds 1 to 5).
- With marks missing, E gives one line naming what is missing. With all three, E enters.
- After the first win the ring glows gold, and E starts a rematch.
- It is on the map (its own marker and legend line). The rift, the respawning monsters and the dummy keep clear of it.
- The objective line points to it when it is open and not yet beaten (from another region: go home).

## Rules (pure, `src/core/finale.ts`)
- `finaleMarks(state)` returns the three booleans; `finaleOpen(state)` is all three.
- Save: optional field `finale?: { wins: number; bestMs: number | null; endings: ('watch' | 'break')[]; paidDay?: number }`. Optional like `rift`, so no save version bump; validated on load.
- `GameCore.winFinale(ms, ending)`: refused when not open or inside a gate.
  - First win: 500 Essence, 5 mythril, one tier III tome, and the **Climber's Oath**, a Legendary charm (new gear base, tier 3; never sold, dropped, drawn or crafted).
  - Later wins: 60 Essence and 1 mythril, once a game day.
- No loot is at risk. Falling sends the player home with nothing lost ("The Gate lets you go").
- The fight is not an `activeGate`. Reloading during it puts the player back in the home region.

## The fight (`src/scenes/FinaleScene.ts`, extends ArenaScene)
One hand-made arena, about 22 x 16 tiles: dark stone, a tall Gate at the north wall, ten banked lanterns (one per winter). Active shades come along. The boss bar and entrance work like other bosses.
- HP 60,000, damage 140, just above the Golden Dragon's 133 in a rank S gate. (HP was 9,000 at first; a rank S hunter with fused gear and skills took it down in under half a minute. Set so the fight lasts about 2 to 4 minutes.) It uses the same rule as every boss: a warning freezes its targets, so stepping out always works. A perfect parry of the melee swing staggers.
- **Phase 1 (100-60%), the Climber:** fights like a player. A charge through the player that chains into a second one, then a crescent of circles in front.
- **Phase 2 (60-25%), the Guardians' echoes:** borrows a guardian's move each volley, in turn: Slime King's jump, Bell Colossus's rings, Lantern Wraith's spokes, the dragon's fan. A faint image of that guardian shows while the warning runs.
- **Phase 3 (25-0%), the open Gate:** the Gate opens. Every third volley is a wave of dark over the arena with 2-3 safe circles (`safeSpots`), followed by a 1.6 s opening when the boss is stunned. Between waves, the phase 1 moves run faster.
- One short line of dialogue at the start of each phase, as a note, never blocking.
- At zero HP the Climber kneels instead of bursting. Three short lines, then the choice.
- Patterns are pure functions in `src/game/finalePatterns.ts`. Zone drawing shared with `DungeonScene` moves to one helper instead of a copy.

## The choice and the ending (`src/scenes/EndingScene.ts`)
- **Take the watch:** you hold the Gate, and the System answers to you.
- **Break the Gate:** it shatters. The lesser Gates will fade, one dawn at a time, and there is still work until then.
- Each has three painted panels in the intro's style (Phaser graphics, no image files), then a card: level, days, monsters defeated, perfect parries, items forged, fight time. Then "Thank you for playing", then home.
- Any key, click, tap or pad button moves on; Esc or Start skips to the card. Reduced motion is respected. The win is saved before the panels play, so closing the game never loses it.

## Achievements (62 in total)
- **Ten Winters:** finish the story (state test: `finale.wins >= 1`).
- **Both Roads:** see both endings (state test), hidden.

## Text
English, Chinese and Japanese for everything, through the i18n tables. Names stay English in data and saves, and are translated when drawn (`nameText`). Prompts use `{key}`.

## Not in this change
New Game+, voice, new music tracks (use the existing boss and tower tracks), Codex entries.

## Tests
- Unit: marks, opening, refusal, first and later rewards, once a day, save validation (good, absent, malformed), each pattern (targets, safe circles inside the arena), achievements, i18n coverage.
- Browser: the ring shows the missing marks; it opens with a prepared save; falling loses nothing; winning leads through the choice and the ending to home with the reward; a reload keeps the win.
