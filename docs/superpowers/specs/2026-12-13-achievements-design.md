# Achievements design (2026-12-13)

Ascent should feel like a finished Steam release. Achievements give every system a
goal the player can see, and a small reward moment (a toast and a chime) when it lands.

## Rules live in core

`src/core/achievements.ts` holds the list and the checks. It has no Phaser import.

- `ACHIEVEMENTS: AchievementDef[]`. Each entry: `id`, `name` (English, like other
  names), `desc` in en/zh/ja, `icon` (a key of `ICON_ART`, drawn as `icon_<key>`),
  `hidden` (secret until unlocked), `group` (for ordering), and a `check`.
- A check is either a **state check** `(s: GameState) => boolean` or a **fact**:
  a one-off moment GameCore notices while handling an event or command that the
  state cannot prove later (a hitless boss kill, a legendary from the draw).
- State checks read the counters that already exist: `tally` (kills, parries, fish,
  ore, crafts), `bossRecord`, `player.rank`, `player.stats.luk`, `skills`,
  `inventory.gear`, `equipped`, `behaviour.thresholdsHit`, `loot.essence`,
  `world.activeGate.floor`. No new counters are added.
- Rank and rank-boss entries are made for every rank up to `BALANCE.maxRank`,
  so raising the cap adds the C to S entries with no other change.

`unlockAchievements(state, facts, now)` records every newly true entry in
`state.achievements[id] = <unlock time, epoch ms>` and returns the new ids.

## GameCore hook

GameCore keeps a `facts` set (not saved) and a queue of new unlocks.

- `handle()` adds facts from the event (hitless or low-HP or bare-handed boss kill,
  soul cast, long wait for a bite) and then evaluates.
- `pray()` (legendary from the draw), `claimJob()` (quest board), `turnRune()`
  (rune lock or slider solved) add their facts and evaluate.
- `takeAchievements()` evaluates once more (for commands such as equip that change
  state without an event) and returns the queued ids. Session calls it every
  frame batch (about 4 times a second) and queues them for the UI.

One new event: `{ type: 'SoulCast' }`, sent by ArenaScene when a soul is cast.
`Kill` gains an optional `hitless` flag: ArenaScene sets it for a boss when the
player took no damage since the first blow on that boss.

## Save

`SAVE_VERSION` 6 -> 7. Migration 6 adds `achievements: {}`. Validation rejects a
non-object or a non-positive or non-finite time; unknown ids are kept and ignored
(an id may be retired). The save syncs to the cloud with everything else.

## Retroactive unlocks

When GameCore is built from a loaded save it evaluates state checks at once.
Anything already proven unlocks quietly (no toasts) and GameCore remembers the
count. Session shows one line: "N achievements recognised" (en/zh/ja).

## Toast

A 150 x 28 panel (the view is 480 x 270) slides in from the top right: the icon in a gold frame, the
name, and "Achievement unlocked". A soft two-note chime plays (synth, like the
other sounds). Toasts queue and show one at a time for about 3.2 s. The panel sits
at y 74, under the minimap and clear of the boss HP bar (top centre). It is
hidden, and the queue waits, while any panel (the map and death screen included) or a
boss entrance is up, so it never covers a panel's controls.

## System tab "Achievements"

A sixth System tab. The header shows "Unlocked 12 / 36". A grid of 36 x 36 icon
cells: unlocked ones in full colour with a gold frame, locked ones greyed, hidden
locked ones show the unknown icon and "???". Hovering or pad focus shows the name,
description and unlock date below the grid. Cells are registered with the panel
focus kit, so the d-pad moves and A shows the details, like other tabs.

## The list (36)

| id | name | how |
| --- | --- | --- |
| first_blood | First Blood | defeat a monster |
| centurion | Centurion | defeat 100 monsters |
| steel_answer | Steel Answer | perfect parry |
| untouchable | Untouchable | defeat a boss without taking damage |
| boss_slime_king | Crownbreaker | defeat the Slime King |
| boss_stone_warden | Warden's Fall | defeat the Stone Warden |
| boss_frost_queen | Winter's End | defeat the Frost Queen (B2) |
| boss_infernal_blacksmith | Quenched | defeat the Infernal Blacksmith (B3) |
| boss_shadow_reaper | Dawn Breaks | defeat the Shadow Reaper (B4) |
| boss_golden_dragon | Dragonfall | slay the Ancient Golden Dragon (B5) |
| depths_b5 | Bottom of the Gate | reach B5 |
| rank_D | D-Rank Hunter | rise from E to D (C to S added with the cap) |
| first_skill | Awakened | gain a first skill |
| signature | Signature Move | learn a weapon signature skill |
| fusion | Fusion | fuse a skill |
| soul_cast | Soul Resonance | cast a boss soul |
| legendary | Legend in Hand | own a Legendary item |
| full_set | Full Regalia | wear all four pieces of one boss set |
| first_craft | Apprentice Smith | craft an item |
| first_fish | Hooked | catch a fish |
| first_ore | Strike the Vein | mine ore |
| draw_legendary | Fortune's Favourite | a Legendary from the Lucky Draw |
| quest | Odd Jobs | claim a quest board reward |
| runes | Runebreaker | open a rune lock |
| slider | Tile by Tile | solve a slider puzzle |
| lucky_star | Lucky Star | 10 points in Luck |
| mastery_<kind> x6 | Sword/Dagger/Axe/Spear/Hammer/Bow Master | third mastery threshold with that weapon |
| close_shave (secret) | Close Shave | defeat a boss at low HP |
| bare_knuckles (secret) | Bare Knuckles | defeat a boss with no weapon |
| hoarder (secret) | Dragon's Hoard | hold 10,000 Essence |
| patient_angler (secret) | Still Waters | wait 45 s for a bite, and land it |

## Not in scope

Steamworks itself (the list is shaped so ids map one to one later), per-achievement
progress bars, and global unlock percentages.
