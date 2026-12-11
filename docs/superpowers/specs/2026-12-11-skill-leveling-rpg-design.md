# Skill-Levelling Open-World RPG — Design

Date: 2026-12-11
Status: approved in brainstorming, awaiting spec review
Working title: *Ascent* (placeholder, can change)

## 1. Summary

A single-player 2D top-down action RPG that runs in the browser. A "System" levels the
player up from combat, mining, fishing and smithing, and unlocks new skills based on
*how* the player plays. Gear drops and is crafted with random rarity and affixes, and
enchantment tomes found while mining, fishing and clearing gates add affixes to gear.
The world is one hand-made home region where ranked gates open into generated
dungeons.

The game takes inspiration from the "System / hunter rank" genre and from sandbox games
with random enchantments, but uses its own names, characters and art. It does not
recreate any existing game.

### Decisions made

| Topic | Decision |
|---|---|
| Form | 2D top-down open world |
| Players | Single-player first; the rules layer is kept separate so online play can be added later |
| Skills | Hybrid: skills generated from behaviour tags, plus hand-made unique skills with hidden triggers |
| Levelling | A mastery level per activity, plus an overall level, stat points and an E–S rank |
| Equipment | Random rarity and affixes, on drops and on crafted gear |
| Enchanting | Random enchantment tomes from mining, fishing and gate bosses; applied at an anvil |
| Fairness | "Luck and skill make you faster, never the only way": every random reward has a guaranteed path that hard work completes |
| World | Hand-made home region plus ranked gates leading to generated dungeons |
| Combat | Real-time action: move, attack, dodge-roll, 4 skill hotkeys |
| Tech | Phaser 3 + TypeScript + Vite, in a new `game/` folder; the existing Flask app is not touched |

### Out of scope for the first version

Farming (crop growth needs timers and a day cycle; planned for round 2), living gear
(gear levelling, awakened traits, sockets, sets), online play, gates above rank D,
AI-written skill names, regions beyond the home region.

## 2. Core loop and fairness rule

**Activities:** Combat, Mining, Fishing, Smithing. Each gives overall XP and its own
mastery XP.

**Enchantment tomes.** Mining, fishing and gate bosses can drop a tome. A tome holds one
affix at a tier (I–III in the first version), for example *Frostbite II*. At the anvil the
player can:

- **Apply** a tome to gear, adding its affix if the gear has a free affix slot.
- **Combine** two identical tomes into the next tier (I + I → II, II + II → III).
- **Salvage** a tome into Essence.

**Fairness rule.** Luck and skill speed things up; hard work always gets there.

| Random reward | Where luck or skill helps | Guaranteed path |
|---|---|---|
| Rare-or-better tome | Lucky rolls | Pity counter: guaranteed within 40 tome rolls |
| A specific tome | Lucky drop | Essence shop: buy a chosen tier-I tome for a fixed cost |
| Rare fish or ore | Lucky catch | Each mastery level adds Luck for that activity |
| Behaviour skills | Skilled actions earn more tag points | Ordinary actions still earn tag points |
| Unique skills | Finding the trigger | Hints at 50% and 80% progress |

## 3. Architecture

All code lives in `game/`, built with Vite. There are two layers.

### Rules layer — `game/src/core/` (no Phaser imports)

| Module | Responsibility |
|---|---|
| `events` | Typed action events from the game, e.g. `Kill{firstStrike}`, `Dodge{perfect}`, `FishCaught`, `OreMined`, `Crafted`, `GateCleared`, `DamageTaken` |
| `behaviour` | Turns events into tag points using a rules table |
| `skills` | Skill generator (action × element × modifier) and unique skills with trigger progress and hints |
| `progression` | XP curves, overall level, stat points, mastery levels, rank and the trial-gate requirement |
| `loot` | Rarity rolls, affix rolls, tome drops, pity counters, Essence shop |
| `items` | Gear model, affix slots, anvil operations (apply, combine, salvage), smithing recipes |
| `gates` | Gate spawning and seeded dungeon layout generation |
| `rng` | Seeded random number generator; every random call goes through it |
| `save` | Versioned save format, migrations, local-storage persistence, export and import |

The rules layer exposes one entry point: `GameCore`. It holds `GameState`, accepts
action events, and returns **notices** (level up, new skill, drop, hint, rank up, errors)
for the UI. It never reads input or draws anything.

### Phaser layer — `game/src/scenes/`, `game/src/entities/`

| Part | Responsibility |
|---|---|
| `WorldScene` | Home region loaded from a Tiled map: house with anvil, river, mine cave, forest; places gates |
| `DungeonScene` | Builds rooms from a gate's generated layout; spawns monsters and the boss |
| `UIScene` | HUD (HP, XP, hotkeys), System window (stats, skills, masteries, rank), inventory, anvil, Essence shop, notices |
| `Player` | Movement, attack, dodge-roll with invulnerability frames, skill hotkeys 1–4; reports actions as events |
| `Monster` | State machine: idle → chase → telegraph → attack → recover |
| Fishing / mining | Short timing mini-games on river spots and ore nodes; results go to the rules layer as events |

### Data — `game/src/data/`

Affixes, tomes, monsters, bosses, ores, fish, recipes, skill parts, tag rules and
unique-skill rules are data files. Adding content means adding rows.

### Example flow

The player kills a slime before it notices them → `Player` emits `Kill{firstStrike:true}` →
`progression` adds Combat XP and mastery XP → `behaviour` adds stealth +3 → stealth
crosses 100 → `skills` generates a skill → `loot` rolls the drop and updates the pity
counter → `GameCore` returns notices → `UIScene` shows "[SYSTEM] New skill: …".

## 4. Mechanics (starting values, all tunable in data)

### Behaviour tags and generated skills

- 8 tags: stealth, aggression, evasion, precision, endurance, patience, water, earth.
- Example tag rules: first-strike kill → stealth +3; perfect dodge → evasion +3; normal
  dodge → evasion +1; fish caught after a long wait → patience +2; ore mined → earth +1;
  fishing → water +1; kill while below 30% HP → endurance +3; critical hit → precision +2;
  kill within 2 s of the previous kill → aggression +2.
- Each tag creates a skill when it reaches **100**, **300** and **700** points (3 skills per
  tag at most in the first version).
- A generated skill is built from three tags: the tag that just crossed the threshold,
  then the two strongest *other* tags (ties broken by the tag order above):
  - **Action** from the tag that crossed: Strike, Dash, Burst, Aura, Trap.
  - **Element** from the strongest other tag: Frost, Stone, Tide, Shadow, or none.
  - **Modifier** from the next strongest other tag: Chain, Lingering, Piercing, Quick.
  - If every possible combination is already owned, the matching existing skill is
    empowered (it gains one skill level's worth of uses) instead.
  - The data file maps each tag to the parts it can give; the seeded RNG picks among them.
  - Name = modifier + element + action, e.g. *Lingering Tide Burst*.
- The player has 4 hotkey slots and chooses which skills to put there. A skill levels up
  with use (more damage or shorter cooldown per level).

### Unique skills

5 in the first version, each with a hidden trigger. Progress is tracked silently, and the
System log gives a vague hint at 50% and a clearer hint at 80%. Examples:

- *Patient Angler*: catch 20 fish in a row without missing a bite.
- *Untouched*: clear a gate without taking damage.
- *Deep Vein*: mine 30 ore nodes inside gates.
- *Tempered Hand*: apply 10 tomes and combine 5 tomes at the anvil.
- *Unbroken Chain*: kill 10 monsters in a row, each within 2 s of the previous kill.

### Levelling and rank

- XP for the next level = `floor(50 × level^1.5)`.
- Each level gives 3 stat points for STR (damage), AGI (speed, dodge cooldown), VIT
  (HP) or PER (critical chance and Luck).
- Each activity has a mastery level from 1 to 30. Mastery gives better recipes (Smithing),
  rarer catches and ores (Fishing, Mining), and +Luck for that activity.
- Rank is set by overall level, **E 1, D 10, C 20, B 30, A 40, S 50**, and the player must
  also clear a **trial gate** of their current rank to rank up. The first version reaches
  rank D at most.

### Loot and equipment

- Base rarity odds: Common 60%, Uncommon 25%, Rare 10%, Epic 4%, Legendary 1%.
  Luck shifts weight from Common towards higher rarities.
- Affix slots by rarity: Common 1, Uncommon 2, Rare 2, Epic 3, Legendary 4.
- Drops and crafted gear roll rarity and fill some of their slots with random affixes,
  leaving room for tomes. Higher Smithing mastery improves crafted rarity odds.
- About 12 affixes in the first version (e.g. Swift: attack speed; Frostbite: hits slow;
  Keen: critical chance; Sturdy: defence).
- **Tome rarity:** every affix belongs to one rarity, and a tome's rarity is its affix's
  rarity. A tome drop rolls a rarity (Luck and pity apply), then picks an affix of that
  rarity (falling back to the next lower rarity if none exists).
- **Pity counter:** counts tome rolls since the last Rare-or-better tome; the 40th roll is
  guaranteed Rare-or-better. Each miss before that adds +0.5 percentage points to the
  Rare-or-better chance until the counter resets.
- **Essence:** salvaging gives 1 / 3 / 9 Essence for a tier I / II / III tome. A tier-I tome
  of the player's choice costs 20 Essence.

### Gates

- 1–2 gates appear each in-game day (an in-game day is 20 real minutes) at random spawn
  points in the region. A gate has the player's current rank, with a 25% chance of one
  rank higher (capped at D in the first version).
- A gate is a dungeon of 5–8 rooms generated from a seed, ending in a boss room. Every
  generated layout must connect the entrance to the boss room.
- Dying in a gate loses the loot found in that gate and sends the player home. Equipped
  and stored gear is never lost.
- Trial gates appear when the player reaches the level for the next rank.

### First-version content

One home region (house with anvil, river, mine cave, forest), 4 monster types and 2
bosses in E and D gates, 6 fish, 4 ores, 12 affixes (tomes can carry any of them), 5 unique
skills. Art starts from free CC0 pixel packs (e.g. Kenney) or placeholder shapes.

## 5. Saving and error handling

- **Autosave** to local storage every 60 s, when leaving a gate, and on page close.
- **Versioned saves:** each save has a version; migrations upgrade old saves.
- **Export / Import** buttons download and load the save as a JSON file.
- **Corrupted save:** keep the bad copy, load the previous good save (two save slots are
  rotated), and show a System notice. Never silently start a new game.
- **Data check on load:** broken references in data files (e.g. a tome pointing to an affix
  that doesn't exist) stop loading with a clear message.
- **Refused actions:** the rules layer returns a reason instead of throwing for player
  mistakes (no free slot, not enough Essence, tomes don't match). The UI shows it.

## 6. Testing

- **Unit tests (Vitest)** on the rules layer with fixed seeds: tag thresholds create skills;
  skill names come from the right parts; XP and rank maths, including the trial gate;
  pity guarantees Rare-or-better by roll 40; Essence and anvil operations; every
  generated dungeon reaches its boss room; save migrations load old saves.
- **Simulation test:** 10,000 activity rolls; drop rates match the tables within tolerance,
  and a bad-luck player reaches a Rare-or-better tome no later than roll 40.
- **Browser smoke test (Playwright):** game boots, player moves, a fish is caught, the save
  reloads.
- **Play-testing:** combat feel and balance are judged by playing.

## 7. Later rounds (not in the first version)

1. Farming, with crop growth and an in-game day cycle.
2. Living gear: gear levels with use, awakened traits from behaviour, sockets, sets.
3. More regions, monsters and gates up to rank S.
4. Optional AI-written names and descriptions for generated skills.
5. Online play, moving `GameCore` to a server.
