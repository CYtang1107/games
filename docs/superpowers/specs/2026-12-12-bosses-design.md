# Ascent: boss fights (design)

Approved by the user on 12 Dec 2026. This design builds on the depth bosses from PR #3. Each of the five depth floors has a boss: Jade Guardian, Frost Queen, Infernal Blacksmith, Shadow Reaper and Ancient Golden Dragon. These bosses already have warning-zone patterns (`src/game/patterns.ts`) and a phase two at 50% HP (`DungeonScene.specialAttack`).

## 1. Every rank-gate boss gets its own fight

Today every rank-gate boss uses the floor-1 pattern of the Jade Guardian, and is renamed to it. Rank gates have `floor` undefined, so the scene treats them as floor 1.

- **The boss keeps its own name.** A rank-gate boss keeps its monster name, such as Slime King or Stone Warden, and gets its own pattern.
  - **Slime King (E):** jump-slam zones on the player. In phase two it splits into 3 small slimes, with 20% of its HP each, that must also die.
  - **Stone Warden (D):** falling-rock zones, plus a telegraphed charge across the room in a line zone.
  - **Higher ranks:** each rank in `RANKS` with no boss in `src/data/monsters.ts` gets one, with an original name and its own pattern. Give them distinct shapes such as a sweeping beam, expanding rings, or summoned adds.
- **The trial boss is stronger.** The rank-up trial boss has +25% HP and one extra attack in phase two.
- **Patterns follow the existing rules.** They go through `pattern()` or a parallel function keyed by boss id, so every pattern can be unit tested. Targets are frozen when the warning starts, so stepping out always works.

## 2. The entrance and the finish

The user's PR #6 added `BossEntrance` (`src/scenes/bossEntrance.ts`): a name banner, a sealed arena and a camera move. Reuse it for rank-gate bosses as well, with the boss's own name and rank on the banner. Only the finish is new: the killing blow gives a short slow motion (about 0.4 s at 30% speed), a gold burst and the `bossDie` sound.

Depth bosses also give a castable soul on their first kill (PR #6, `awakening.ts`). Trophies and boss sets (section 4) come on top of that and don't replace souls.

## 3. A third phase for the final boss

The Ancient Golden Dragon, the B5 floor boss, gains a third phase at 25% HP. It takes off: it becomes untargetable for about 4 s while fire rains across the room. The fire covers the whole room except 2 or 3 marked safe spots, which move each wave. The dragon then lands and stays stunned for 2 s, which is the damage window. The phase repeats until it dies.

## 4. Boss loot

- **First kill:** the first kill of each boss is tracked per boss id in the save. It always gives gear of at least Rare rarity plus 1 boss trophy material, such as `trophy_slime_king`. The trophy has a distinct icon, its name next to the icon, and a tooltip, matching the material-icon rules.
- **Repeat kills:** they give a trophy with a 35% chance. Luck has no effect on this chance, so grinding always pays off.
- **Boss sets:** at the anvil, trophies craft into boss set gear. Each boss has a set of 4 pieces: weapon, helm, chest and charm, using existing slots. A piece costs 3 trophies plus ingredients for the right tier.
  - Wearing 2 pieces gives a set bonus, for example +10% damage against bosses.
  - Wearing 4 pieces gives a themed bonus, for example Slime: 8% lifesteal; Stone: damage reduction while guarding.
  - Set pieces show their set name and how many pieces are worn in their tooltip on the Gear tab.

## 5. Boss record

The Status tab gets a "Bosses" list. It shows each boss defeated, the number of kills and the fastest kill time. The fight time starts at the first damage dealt to the boss.

## Save

- `SAVE_VERSION` goes up, with a migration that adds `bossRecord: {}`.
- Trophies are ordinary materials.
- Set membership is data on the gear base. It is not stored per item, so older gear is unaffected.

## Text and testing

- **Text:** all new text needs English, Chinese and Japanese versions. Boss and item names stay in English, as existing names do.
- **Unit tests:**
  - patterns and the safe spots;
  - first-kill and trophy rules;
  - set bonus counting;
  - the migration;
  - the boss record.
- **Browser test:** enter a rank-gate boss room, check the banner and the boss bar, kill the boss with the dev hook, and check the trophy and the record.
