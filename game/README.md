# Ascent — game

A single-player 2D action RPG where skills grow from how you play.
Design: `../docs/superpowers/specs/2026-12-11-skill-leveling-rpg-design.md`.

## Status

Plan 1 (rules core), Plan 2 (the playable game: home region, gates, skills, tomes, save data), Plan 3 (sound), Plan 4 (Gear tab and weapon types), Plan 5 (title screen and cloud save) and Plan 6 (weapon skills and AI skill names) are done.

## Commands (run in this folder)

- `npm ci` — install dev tools exactly as locked (tested with Node 25.7)
- `npm run dev` — play in the browser at the address Vite prints (usually http://localhost:5173)
- `npm run build` — type-check and build a static copy into `dist/`
- `npm run preview` — serve the built copy
- `npm test` — run all tests
- `npm run test:watch` — re-run tests on save
- `npm run e2e` — play the game in Edge (Playwright). In a browser test, wait with `settle`, `tap` and `click` from `e2e/start.ts`, not `page.waitForTimeout`: they count the game's own time and frames, so a busy machine does not break them. Setting `E2E_FRAME_MS=150` (with `--timeout=180000`) draws a frame only every 150 ms, which brings out timing mistakes on purpose.
- `npm run typecheck` — TypeScript check

## How to play

- Move: WASD or arrow keys. Attack: Space or J. Dodge roll: Shift or K. Interact: E (hold E to mine).
- Skills: keys 1�4 (or click / tap the boxes at the bottom). Choose which skill sits on which key in the System panel.
- System panel: Tab or I. Close panels: Esc. Save data (copy, download, load) is in the System panel.
- On a touch screen: stick bottom left; ATK, ROLL, E and SYS buttons on the right; tap a hotkey box to cast.
- Fish at the river, mine in the cave to the north-east, fight in the forest, smith and work tomes at the anvil in the house.
- Gates (purple portals) open each in-game day (20 minutes of play). Inside: beat the boss and step into its light to clear the gate, or take the blue portal home with your loot. Falling in a gate loses that gate's loot.
- **Rifts.** From level 3 (after the first quests) a rift opens in every region each in-game day, marked on the map. Break its seal with **E** and beat three waves; the last is led by an elite. Closing it gives Essence (6 at home, 12 in the Highlands, 20 on the coast), a tome, and mythril ore in the Highlands (1) and on the coast (2). Falling, walking far off or entering a gate seals it again and the waves start over.
- Reaching a rank's level opens a trial gate (gold); clearing it ranks you up. Ranks run E, D (level 10), C (21), B (34), A (50) and S (70); each step takes clearly more play than the last. Gate labels wear their rank's colour.
- The game saves every minute, when you enter or leave a gate, and when the page is hidden or closed.

## Title screen and cloud save

- The game opens on a title screen: Continue (with the hero's level, rank and day), New game (asks first when a hero exists) and Language. Arrow keys and Enter, or click / tap.
- On claude.ai the title checks for a signed-in Claude account. When there is one it says "Signed in as <name>" and keeps the progress in that player's own private storage (`data/users/<id>/save`), so it follows them to other devices. Nobody else can read it. The name is only shown, never stored.
- The browser save stays the working copy; the cloud is a mirror of it, written at most every 30 s and when the page is hidden. Failed cloud writes leave the browser save in place and say so.
- On start, the newer save is picked by itself when only one side changed since the last sync. When both changed, the title shows the two saves (level, rank, day, when saved) and the player picks one; the other is replaced.
- If the cloud can't be read at start, the browser save is played and nothing is uploaded until a later read succeeds.
- Anywhere else (local dev, other hosts, signed out) the title says "Playing offline" and saves stay in the browser, exactly as before. "Play offline" appears after 3 s if the account check is slow.
- `src/platform/claude.ts` is the only file that touches `window.claude`; `cloudBundle.ts` (what is uploaded and which save wins) and `cloudSave.ts` (the throttled uploader) are unit-tested with fakes, and `e2e/cloud.spec.ts` fakes the host in the browser.

## Graphics and map

- **Art.** Tiles and characters come from Kenney's [Tiny Town](https://kenney.nl/assets/tiny-town) and [Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon) packs (CC0; the licence is in `public/art/KENNEY-LICENSE.txt`). Thanks, Kenney!
- **Drawn in code.** Water, the bridge, house floors and ore veins.
- **How tiles are chosen.** `src/world/tileArt.ts` picks each tile's picture from its kind, its neighbours and its position, so the same map always looks the same.
- **Light.** Gates are dark: you, torches and portals give light. At home the day turns to night during the last part of each 20-minute day.
- **Map.** A minimap sits at the top right. **M** (or a tap on the minimap) opens the full map with a legend. Inside a gate, rooms appear on the map once you step into them, and the explored rooms are saved with the gate run.
- **Controls list.** A list of the keys sits under the minimap. **H** hides or shows it (remembered in this browser). It is not shown on touch screens, which have labelled buttons.
- **Clock.** The in-game time sits under the minimap (each 20-minute day runs 06:00 to 06:00; blue at night). It stands still inside gates.
- **Languages.** English, Simplified Chinese and Japanese. The game starts in your browser's language; switch with the Language button in the System panel (Tab). Menus, messages and names are translated (`src/i18n/names.ts` turns the data's English names into the player's language on the screen; saves keep the English ones). A skill Claude or the player named keeps that name.
- **Sound and music.** Retro chiptune made in code (no audio files): day, night, gate and boss themes, plus an Ashen Highlands theme, a tower theme for the Ascension Tower and the Weekly Climb (boss floors keep the boss theme) and a calm title theme, all cross-fading, and a sound for every action. Music and Effects volume are in the System panel; N mutes. Sound starts after your first click or key press.
- **Zoom.** The world is drawn at 1.5� by default. The mouse wheel or **+** / **-** switches between 1�, 1.5� and 2�; the HUD and panels never zoom. The choice is kept in this browser.
- **Dying and shrines.** At 0 HP the screen fades and **YOU DIED** names what beat you. Pick an attuned shrine to wake beside it with full HP and 2 seconds of safety. Press **E** at a waystone to attune to it: the home region has Home (attuned from the start), Riverside and Cave Mouth, and future towns and villages add their own. Dying costs nothing extra; falling in a gate still loses that gate's loot.
- **Reduced motion.** With *reduce motion* switched on in the system settings, the screen does not shake and hits do not pause the game.

## Mouse and shield

- **Left-click** attacks the way you face (Space and J still work).
- **Hold right-click** (or **Q**, or the GRD touch pad) to raise a shield: you move slowly and cannot attack, roll or cast.
- A blocked hit does a quarter of its damage. Raise the shield just before a hit lands (within 0.2 s) to **parry**: no damage, and the monster reels for a second.
- Blocking builds the **Guard** behaviour (1 per block, 3 per parry), which can unlock Stone Auras and Quick Strikes.

## Weapons and gear

- **Six weapon types**, each made in copper, iron (Smithing 5) and mythril (Smithing 12) at the anvil. Mythril weapons and armor are only made there, never dropped or sold, and sit just under the tier III boss sets. The types: sword, dagger, axe, spear, hammer and bow. Bare hands punch.
- **Tap** attack (Space, J, left click or ATK) to strike at once. **Hold** it for a quarter second or more: a charge bar fills under you and you move at half speed; let go for the weapon's hold attack. Guarding, rolling or opening a panel cancels a charge.
  - Sword: slash; hold for a **dash slash** that cuts through everything on the way and cannot be hit.
  - Dagger: quick **double stab** with extra crit; hold to **throw 3 knives** in a fan.
  - Axe: wide **cleave**; hold for a **tornado spin** that hits all around while held. Spin for 3 s and you get dizzy for half a second.
  - Spear: long **thrust**; hold for a **long thrust** with more reach and knockback.
  - Hammer: heavy **smash**; hold for a **jump and ground slam** that grows with the charge, stuns and cracks the ground.
  - Bow: fires on release. A short press is a **quick shot**, a long one a **charged shot** that flies further, hits harder and at full charge goes through 3 enemies. Shots aim at the nearest enemy ahead (a marker shows it while you draw).
- **Arrows.** Every shot uses one arrow. 1 copper makes 20 arrows at the anvil. The arrow count shows beside the hotkeys while a bow is equipped.
- Crit, Frostbite, Tempest and Vampiric work with every weapon, and attack speed shortens every cooldown. Effects take the weapon's rarity colour; legendary weapons add gold motes. The equipped weapon is drawn in your hand.
- **Gear tab.** The System panel (Tab) has two tabs, Status and Gear. Gear shows your character with three equipment slots (click a slot to take the item off), your stats, the bag (click an item to equip it; hover for a tooltip that compares it with what you wear), your materials with names and counts, your tomes, and Essence and pity. On a touch screen the first tap shows the tooltip and a second tap acts.
- **Luck (LUK).** A fifth stat, bought with stat points in the Status tab. Each point adds 0.5% crit, counts as 3 item Luck for drops, crafting, mining, fishing, chests and the Lucky Draw, and adds 0.05% Legendary chance (up to +3%). The altar shows your own rarity chances. Saves from older versions start with LUK 0.
- The anvil's Craft tab shows each recipe's picture and the materials it needs (have/need).

## Weapon skills and AI skill names

- **Weapon tags.** Every weapon attack that hits grows the tag of that weapon kind (sword, dagger, axe, spear, hammer, bow). At 100, 300 and 700 points the System grants or strengthens a skill built from that weapon's two **signature moves**:
  - Sword: **Dash Strike** (dash through enemies), **Blade Storm** (a ring of 8 slashes).
  - Dagger: **Shadow Step** (blink behind the nearest enemy, then a sure critical stab), **Fan of Knives** (12 knives in a circle).
  - Axe: **Whirlwind** (2 s spin that pulls enemies in), **Cleaver Throw** (an axe that flies out and back, hitting both ways).
  - Spear: **Lance** (a long piercing line), **Impale** (pins the first enemy and stuns it for 1.5 s).
  - Hammer: **Quake** (ground ring that stuns), **Meteor Leap** (jump about 3 tiles ahead and slam on landing).
  - Bow: **Volley** (5 arrows in a fan at the nearest enemy), **Rain of Arrows** (arrows fall for 1.5 s on the target). Skills need no arrows.
- **Affinity.** Cast with its own weapon kind equipped, a signature move does 30% more damage, and its hotkey slot shows a small gold dot. With another weapon it works at normal power and its projectiles become magic bolts.
- Elements show in every move: Frost slows (icy tint), Stone pushes harder, Tide sends out a wave, Shadow hits unaware enemies harder. Bigger hits stop and shake the screen more. Each move has its own sound.
- **AI names (claude.ai only).** When the page can ask Claude, a newly gained skill is sent to Claude with a short play summary (counts only: kills, parries, rolls, fish, ore, crafts, hits per weapon, top tags, level and rank, and the skill's action, element and modifier; never anything personal). Claude answers with a name, a description and why it was earned, in the game's language. The skill works at once under its built-in name and is renamed when the reply arrives ("The System names your skill: ..."). A bad reply, a failure, more than 8 s or the **AI skill names** toggle off in the System panel keeps the built-in name. Each reply uses some of the player's own Claude usage.
- The System panel's skill list shows each signature skill's weapon icon; hover or tap a skill to see what it does (and why it was earned, for an AI-named skill).
- Code: `src/game/skillCast.ts` (cast plans, pure), `src/scenes/weaponSkills.ts` (the moves on screen), `src/game/aiSkills.ts` (summary, prompt, checks, the namer), `src/platform/claude.ts` (`connectAi`, the only code that touches `window.claude`), `GameCore.nameSkill`.

## Bosses

- **Rank-gate bosses.** B1 of every gate is the gate's own rank boss, with its own name, look and attack pattern; B2 to B5 keep the depth bosses. The entrance banner shows the boss and its rank.
  - Slime King (E): jump slams on you; at half HP it splits off 3 slimelings (20% of its HP each) that must also die.
  - Stone Warden (D): falling rocks, then a charge along a line.
  - Lantern Wraith (C), Bell Colossus (B), Hive Sovereign (A) and Eclipse Monarch (S): sweeping beams, alternating rings, eggs that hatch drones, and a cross and X of beams. The rank cap is S, so all four are met in C to S gates.
  - A trial boss has 25% more HP and follows each phase-two attack with one more.
- **The finish.** The killing blow slows the game to 30% for 0.4 s with a gold burst.
- **Ancient Golden Dragon (B5).** At 25% HP it takes off: fire covers the arena except 2 or 3 safe circles that move each wave. Then it lands stunned for 2 s. This repeats until it dies.
- **Trophies.** The first kill of each boss gives gear of at least Rare and its trophy; repeat kills give a trophy 35% of the time (Luck does not change this). Depth bosses still give their souls.
- **Boss sets.** At the anvil's Boss sets tab, 3 trophies plus tier materials craft each of 4 pieces: weapon, helm, chest and charm (helm and charm are their own slots). 2 pieces: +10% damage to bosses; 4 pieces: the set's own bonus. A piece's tooltip shows its set and how many pieces you wear.
- **Boss record.** Status tab > [Bosses]: kills and fastest time per boss (timed from the first hit).
- Code: `src/game/bossPatterns.ts` (patterns, trial rules, dragon sky), `src/core/bosses.ts` (ids, loot, record), `src/data/bossSets.ts` (trophies, sets, bonuses). Saves are version 6.

## Controller and settings

- **Game pad** (Xbox or PlayStation layout, "standard" mapping; PlayStation buttons sit in the same places: Cross = A, Circle = B, Square = X, Triangle = Y, L1/L2 = LB/LT, R1/R2 = RB/RT). Phaser's gamepad plugin reads the first connected pad.
  - Left stick (any angle) or d-pad: move. A (hold): attack and the weapon hold attacks. B: roll. LB or LT (hold): guard. X (hold): interact.
  - Skill slots 1-4: Y, RB, RT, R3 (click the right stick). L3 (click the left stick): soul skill. Every slot is one press away, with no modifier to hold.
  - Right stick: aim. The hero faces where it points, and the bow shoots straight that way instead of auto-aiming.
  - Start: System panel (LB and RB change tabs, there and at the anvil). Back / Select: map.
  - Taking a hit and heavy blows vibrate the pad (Settings: Shake, vibration). Unplugging it pauses the game. A button still held when a panel closes does nothing until it is pressed again.
  - In panels (System tabs, Gear, Merchant, Quest board, Lucky Draw, anvil, choice cards, Settings) the d-pad or stick moves a gold focus between the buttons, A presses the focused one, B goes back. On the death screen up/down pick a shrine and A wakes there. On the title the d-pad moves the selection and A chooses. Fishing: A casts and reels, B leaves.
  - Prompts, the hotbar and the keys help (under the minimap) show pad buttons after the pad was used, and keyboard keys again after a key or mouse press. A System line, and a line on the title, say when a controller is detected.
- **Settings** (title menu, or [ Settings ] on the System panel's Status tab): fullscreen (also F11 or Alt+Enter), music and effects volume, sound on/off (N still mutes), screen shake, reduced motion (starts from the system setting), language, and Change keys.
- **Change keys**: every action (move, attack, guard, roll, interact, skills 1-4, soul skill, System, map) has a main and a second key. Choose a slot and press a key; Esc cancels, Backspace clears a second key. A key another action already uses is refused (the line says which action has it); Esc, Enter, Backspace, Delete, F11, N, H and +/- are kept for menus and hotkeys. Reset to defaults restores the table. The mouse buttons stay as they are; pad buttons are not rebindable.
- All of this is kept in the browser (`ascent.keys`, `ascent.display`, with `ascent.audio` and `ascent.lang`), never in the save, and changes nothing in play. A stored fullscreen choice is applied on the first click or key press (browsers need one).
- Code: `src/game/padMap.ts` (pad buttons, stick dead zone, menu repeat), `src/game/bindings.ts` (bindings and their checks), `src/game/focusNav.ts` (which button the focus moves to), `src/game/prefs.ts` (display choices); `src/scenes/SettingsScene.ts`, `src/scenes/panelFocus.ts`, `src/scenes/pad.ts`. `e2e/settings.spec.ts` rebinds a key, toggles fullscreen and drives a fake pad.

## Achievements

- 62 achievements cover the first-steps quests, combat, every boss and the depths, the Weekly Climb, rank ups, class paths, shades, the Ashen Highlands, the Sunken Coast, the Hunter's Codex, skills, gear, crafting, fishing, mining, the Lucky Draw, the quest board, rune locks and slider puzzles, Luck, one mastery per weapon kind, the First Gate, and five secret ones. Every rank up to S and every rank boss has one.
- An unlock slides a small "Achievement unlocked" toast in at the top right, under the minimap and clear of the boss HP bar, with a chime. Toasts queue one at a time and wait while a panel, the map, the death screen or a boss entrance is up.
- System panel > Achievements: unlocked and total counts, a grid of every achievement (locked ones greyed, secret ones "???" until earned), and the name, description and unlock date of the one under the pointer or the pad focus.
- The rules live in `src/core/achievements.ts` and read the counters the save already keeps (play counts, boss record, rank, skills, gear). Moments the state cannot prove later (a boss beaten without a hit, a soul cast, a Legendary from the draw, a claimed quest, a solved puzzle) are noticed by GameCore as they happen.
- Unlocks are kept in the save (version 7, `achievements`: id to unlock time) and sync to the cloud with it. An older save unlocks what it already proves quietly on load and shows one line, "N achievements recognised".

## Hunter's Codex

- System panel > Codex: what you have found, in six sections: Monsters (killed once; the card shows the kill count), Bosses (from the boss record), Shades (ever bound), Sets (any piece ever owned), Regions (visited) and Shrines (attuned). A found entry shows its icon, name and a short lore line; one not found yet is a dark silhouette and "???".
- Section headers and cards work with the mouse, the keys and a pad (the panel focus). The header line shows found/total, a bar with the milestone marks, and the next reward.
- Every 25% of all entries pays Essence once: 300, 600, 1000 and 1500, with a System log line. 100% unlocks Archivist.
- The rules live in `src/core/codex.ts`. Saved as `codex` (save v14: kills per monster, shades bound, sets owned, milestones paid); an older save is back-filled from its shades and gear, and unknown ids are dropped on load.
- Monster and achievement names show in Chinese and Japanese too (`mon.*` and `ach.*` keys in the i18n tables); ids and English text are unchanged.
## Ascension Tower

The gold door beside the house opens an endless climb. Each floor is a generated dungeon at your rank; monster HP and damage grow with the floor (core/tower.ts).
- Floors without a boss clear when the last monster falls; every 5th floor is a boss floor and the depth bosses rotate (F5 rank boss, F10 B2 warden ... F25 dragon, F30 again).
- A cleared floor unlocks the vault chest, adds Essence to the run and opens the violet portal up.
- Banking rule: there is no way out at the entrance. After each boss floor a gold portal leaves and banks the run's loot and Essence. Falling loses everything since entry.
- From floor 2 each floor rolls one modifier, from floor 10 two: Swift, Haste, Brittle, Fog, Leech, Elite, Drought. They show in the System log and on the HUD line.
- The best floor is saved as towerBest (save v8) and shown in Status > Bosses. Achievements for floors 10, 25 and 50.
- The top bar shows the tower floor (F12). The vault's lowest rarity rises with the floor: Uncommon from F5, Rare from F10, Epic from F25.

## Weekly Climb

The tower door asks which climb: Endless (above) or the Weekly Climb, the same tower for every player that week (core/weekly.ts).
- The week is the ISO week in UTC (2026-W52) and resets on Monday 00:00 UTC; the card shows "Week 52 - resets in 3d 4h". The week id hashes to the gate seed, so each floor's layout and modifiers are the same for everyone. Monster and loot rolls still use the game's own luck.
- The run ends when you fall or leave. The score is the highest floor cleared; ties go to the faster run (play time, pauses do not count). Unlimited tries: only the week's best counts.
- Essence as in Endless, plus milestones: clearing floor 10, 20 and 30 pays 200, 400 and 800 Essence once a week, straight to your Essence (a fall does not lose it). Achievement: Weekly Climber (floor 10).
- The best is saved as weekly { week, best, bestMs, paid } (save v13); a new week clears it on the next run.
- Weekly board (from the door, and after every Weekly Climb): this week's top 10 and your own line, read once from the artifact's db (src/platform/leaderboard.ts, one document per player at climb/<userId>). A new week best is posted on the way home, only when it beats the stored one. Signed out or offline it shows your local best and "Sign in to post your climb."
- Settings > Show my name on boards: on posts the first word of your profile name (12 characters at most); off posts "Climber" and four letters from a hash of your id.

## Class paths

Reaching rank C opens a choice of three paths (core/classes.ts). The one that fits how you have played is marked Recommended; any can be taken. Bonuses grow at ranks B, A and S.
- Warden (guard and defence): guarding cuts more damage, a perfect parry heals, more HP per VIT.
- Hunter (ranged and mobility): bow and dagger hit harder, shorter roll cooldown, longer auto-aim and bow range.
- Arcanist (skills): skill cooldowns -15% and more, skill damage up, elemental skills a little more.
- The path is saved as player.calling (save v9). Status shows its icon and name; the hero wears a ring of its colour.
- The first choice is free and must be made. Changing later costs 5000 Essence, outside gates, from [Change path] in Status: a real cost, so the choice matters, but a wrong pick is not a trap.
- Paths stack with relics, descent paths and tower modifiers. One achievement per path: reach B rank on it.
- Pad: the stick or d-pad moves between the cards and A picks; keys 1-3 pick too.

## Elites and shades

Half the gate and tower floors hide one elite among the normal monsters; the tower Elite modifier makes it certain and adds a second (core/companions.ts). Bosses and boss adds are never elites.
- An elite is 1.35x the size with a gold glow and an "Elite" label: x3 HP, x1.5 damage, x3 XP, double the gear drop chance.
- Its body stays 5 seconds as a dark silhouette: "Bind [E]" (the interact key, or X on a pad). One roll per elite with the game Rng: 55% + 1% per PER above 5 + half the Luck crit bonus, at most 90%. Success raises it as a shade ("Shade bound: Grey Wolf"); failure crumbles it ("The shade slipped away"). With 12 shades the prompt reads "Roster full".
- Active shades (1 slot at ranks E-C, 2 at B and A, 3 at S) rise beside the player on every gate and tower floor, follow within 40 px, and go for monsters within 110 px of the player. Monsters ignore them and they take no damage. Damage per hit = monster damage x (0.5 + 0.07 x level).
- In the overworld (both regions) active shades follow the player and fight field monsters by the same rules, but within 6 tiles of the house or Emberfall they only follow and idle. They fade when the player falls and rise again after a respawn or a gate. With reduce motion on they leave no trail.
- Each kind has an attack interval and a perk: Slime slows, Grey Wolf and Cave Bat are quick, Tusk Boar knocks back, Stone Imp hits 50% harder, Ember Crab burns, Hive Drone heals the player 1% max HP a hit, Void Acolyte pierces a short line.
- A shade earns a quarter of the XP of each kill it lands; level n needs 60 x n^2 XP, up to level 10.
- System > Shades lists the roster as cards (picture, level, XP bar, perk) with Set active / Rest and Release (asks first). Mouse, keys and pad all work.
- Saved as companions and activeShades (save v10). Achievements: Arise (first shade), Legion (8 shades), Kinship (a shade at level 10).

## The Ashen Highlands

A second overworld region east of home (world/ashMap.ts, world/regions.ts), the same 48x32 size and legend.
- A sandy road on the home map leads to a gap in the east trees. Below rank C a faint barrier blocks it and the log reads "The road east is sealed. Reach rank C." At rank C the screen fades and the player arrives at the Highlands' west gap; the same gap leads back to the home road.
- The Highlands: a basalt ridge with an ore pocket, a lava river (the water kind, solid, no fishing) with two bridges, a caldera, Cave Bats (C) and Ember Crabs (B) in the field, and three gate spawns. Shared tile art with an ash palette, a molten wash on the lava and falling ash.
- Emberfall: a smithy with an anvil, a quest board and a merchant. Same panels, offers and jobs as home; the merchant sells 10% cheaper (rounded down, never free).
- Shrines: Emberfall, Basalt Ridge and Caldera. Dying in the Highlands offers the attuned ones there, and the Home shrine as the way back.
- Daily gates roll per region. Highland gates open from rank C, are rank C up to the player's rank, and are never trials. Home gates are unchanged.
- The HUD and the M map name the region; from rank C until the first visit the journal goal is "Take the road east to the Ashen Highlands".
- Saved as world.region and world.visited (save v11; older saves start at home). Achievements: Wayfarer (reach the Highlands), Emberbound (attune all three Highland shrines).

## The Sunken Coast

A third overworld region past the Highlands (world/coastMap.ts, world/regions.ts), the same 48x32 size and legend.
- The Highlands' east edge has a new gap (rows 16-18). Below rank A a barrier blocks it and the log reads "The road to the coast is sealed. Reach rank A." At rank A the player walks on to the coast's west gap, and the same gap leads back to the Highlands. Home and the Highlands keep their other roads; every signpost names where its road goes.
- The coast: open sea along the north and east with tide pools on the beach (the water kind, tinted teal by a light wash with foam glints), a wrecked ship on the reef (a rock hull reached by a plank pier), a lighthouse on the headland, Hive Drones (A) and Void Acolytes (S) in the field, and three gate spawns.
- Look and sound: a blue-grey colour grade and haze, low banks of sea mist and wind-blown spray (off with reduced motion, the haze stays), and its own original track, coast (music.ts): slow, minor, no drums.
- Saltmere: a fishing village with a smithy and anvil, a quest board and a merchant, the same panels and prices as home. Shades stay calm there as in any town.
- Fishing works in the sea and pools, with +20 fishing Luck on the coast, so rarer fish bite more often. The catch list itself is the same.
- Shrines: Saltmere, Wreck Reef and Lighthouse. Dying on the coast offers the attuned ones there, and the Home shrine as the way back.
- Coast gates open from rank A, are rank A up to the player's rank, and are never trials.
- From rank A until the first visit (after the Highlands) the journal goal is "Take the road to the Sunken Coast", and its arrow follows the road that leads there.
- Save v15 (the migration only bumps the version). Codex: the region and its three shrines. Achievements: Tidewalker (reach the coast), Lighthouse Keeper (attune all three coast shrines).

## The First Gate

The final boss and the ending. A ring of old stone stands in the north field at home from day one.

- **Three marks** open it: rank S, the Eclipse Monarch beaten, all five guardian souls. Interact with the ring to read what is missing (`src/core/finale.ts`, `src/scenes/sealedGate.ts`).
- **The First Climber** fights in three phases: charges and a crescent; the guardians' own moves; then the open Gate, whose waves of dark spare only the lit circles and leave the Climber stunned (`src/game/finalePatterns.ts`, `src/scenes/FinaleScene.ts`). Falling sends you home with nothing lost.
- **Two endings.** Take the watch or break the Gate (`src/scenes/EndingScene.ts`). The win is saved before the pictures play. Come back for the other one.
- **Rewards.** First win: 500 Essence, 5 mythril, a tier III tome and the Climber's Oath, a Legendary charm found nowhere else. A rematch pays 60 Essence and 1 mythril, once a game day.
- The boss is not in `MONSTERS` or `BOSS_IDS`, and the fight is not an `activeGate`. `e2e/finale.spec.ts` plays it through.

## Story intro and first steps

A new game opens on a short story intro and a chain of first-steps quests (scenes/IntroScene.ts, core/tutorial.ts).
- The intro is four panels painted with Phaser graphics: a crack of light over a night valley, small gates along the hills, a lantern-lit house, and a blue System frame ("[SYSTEM] Climber found. The Ascent begins."). A panel moves on after about 4 s or on any key, click, tap or pad button; Esc or Start skips to the world. It plays once per new game, never for a loaded save, and Replay intro in the pause journal plays it again. Reduced motion swaps the fades for cuts.
- A "[QUEST]" card stands where the goal line is while a step is active: walk 6 tiles, hit the training dummy 3 times, roll, guard the dummy's swing, parry it, use the Lucky Draw, equip your weapon, defeat a monster, enter a gate. Prompts name the keys as bound now, or pad buttons after the pad was used. Each step pays a little Essence (10 to 30) with a System log line and a chime; the last one unlocks First Light.
- The training dummy stands east of the house. It flashes, wobbles and shows damage numbers, never dies, and gives no XP, drops, tags or play counts. During the guard and parry steps it winds up for 0.8 s (red) and swings every 3 s at a player within 3 tiles; the swing deals no damage.
- Settings > Tutorial off ends the chain at once with no rewards; only a new game turns it back on (the Status tab says so).
- Saved as tutorial ({ step, done }) and world.introSeen (save v12). Older saves count as done and seen, so existing players see neither.

## How it fits together

- `src/data/` — tables: affixes, gear, recipes, fish, ores, monsters, tag rules, skill parts,
  unique skills, and `balance.ts` for most tunable numbers. Add content here.
- `src/core/GameCore.ts` — the only thing the game layer talks to:
  - `handle(event)` for things that happen in the world (kills, dodges, catches, gates) and
    `advanceDay(spawnPointIds)` return `Notice[]` for the System window
  - commands for UI actions (`craft`, `applyTome`, `combineTomes`, `salvageTome`, `buyTome`,
    `equip`, `unequip`, `spendArrow`, `setHotkey`, `allocateStat`, `dungeonFor`) return a `Result`: on failure
    `{ ok: false, reason }`, on success `{ ok: true, value, notices }`
  - read helpers: `state` (read-only view), `snapshot()` (deep copy for saving), `derivedStats()`,
    `luck(activity)`, `legendaryBonus()`, `drawOdds()`, `gearBonuses()`, `equippedWeaponKind()`
- `src/game/weapons.ts` - weapon attack rules (tap and hold specs, hit shapes, charge, auto-aim), pure and tested;
  `src/scenes/weaponAttacks.ts` runs them in the play scene.
- `src/core/save.ts`:
  - `writeSave(localStorage, core.snapshot())` alternates two slots; `loadSave(localStorage)` returns
    `{ state, notices }`. If `state` is null and there are notices (damaged saves, or a save from a
    newer game version), show the warning and let the player choose; do not call `writeSave` first.
  - `exportSave(state)` gives a JSON string; `importSave(text)` returns a `Result` and rejects files that
    are not valid saves.

Note: if a command that removes gear is ever added, it must unequip that gear first. Loading a save
repairs dangling equipped ids, but the rules should never create them.
