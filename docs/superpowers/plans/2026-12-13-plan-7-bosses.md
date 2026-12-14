# Plan 7: boss fights

Design: `docs/superpowers/specs/2026-12-12-bosses-design.md` (approved 12 Dec 2026).
Branch `claude/ascent-fixes`. All paths below are under `game/`. One commit per task; each task
starts with a failing vitest test where the rule is pure.

## How the code works today

- Every gate has five floors (`FLOOR_COUNT`). `ActiveGate.floor` is `undefined` on B1, and
  `DungeonScene` treats that as floor 1.
- Every boss on every floor is the gate rank's boss def (`slime_king` for E, `stone_warden` for D),
  renamed to `BOSS_NAMES[floor-1]` and drawn with `warden<floor>`. So a rank-gate boss (B1) is
  always shown as the Jade Guardian with the floor-1 pattern.
- `pattern(floor, ...)` in `src/game/patterns.ts` gives the warning zones; `specialAttack` in
  `DungeonScene` runs them, and phase two starts at 50% HP.
- `GameCore.onKill` sets `bossKilled`, grants the floor soul and rolls a boss gear drop and tome.
- Gear slots are `weapon`, `armor` and `tool`.

## Decisions

- **Rank-gate boss = the B1 boss.** On B1 the boss keeps its own def, name and look, and uses its
  own pattern. B2 to B5 keep the depth bosses (Frost Queen to Ancient Golden Dragon) as they are.
  The B1 soul (Jade Aegis) is still granted on the B1 kill, so souls stay as they are.
- **Boss ids** for the record, first kills and trophies: the monster id on B1 (`slime_king`,
  `stone_warden`, ...), and `jade_guardian`, `frost_queen`, `infernal_blacksmith`,
  `shadow_reaper`, `golden_dragon` for the depth bosses (B1 is never a depth boss any more, but
  `jade_guardian` stays in the table so the soul and set names line up).
- **New rank bosses** (C, B, A and S had none). Each also gets one normal monster, so a gate of that
  rank can be built. `BALANCE.maxRank` stays `D`, so they are reached in play only once the cap is
  raised; the dev hook and tests build such gates directly.
  - C `lantern_wraith` Lantern Wraith: a sweeping beam (three spokes that turn each volley).
  - B `bell_colossus` Bell Colossus: expanding rings (alternating bands around itself).
  - A `hive_sovereign` Hive Sovereign: summoned adds (marked spots hatch hive drones).
  - S `eclipse_monarch` Eclipse Monarch: a cross and an X of beams on the player.
- **Slime King** phase two: three Slimelings with 20% of the king's max HP each. The arena opens
  only when the king and every slimeling are dead.
- **Stone Warden**: falling rocks on even volleys, a charge line on odd volleys (it ends at the far
  end of the line).
- **Trial boss** (B1 of a trial gate): +25% HP, and in phase two each volley is followed by one
  extra volley.
- **Finish**: the killing blow on a boss runs scene time at 30% for 400 ms real time, with a gold
  burst; `bossDie` already plays.
- **Dragon phase three** at 25% HP: 3 waves of 1.3 s in the air (untargetable), fire everywhere in
  the arena except 2 or 3 safe circles that move each wave, then 2 s stunned on the ground. Repeats.
- **Loot**: first kill of a boss id gives the boss gear drop at least Rare and 1 trophy; a repeat kill
  gives a trophy with a 35% roll on the core rng (no Luck). Souls are unchanged.
- **Slots**: the design asks for weapon, helm, chest and charm "using existing slots", but only
  weapon, armor and tool exist. Two slots are added, `helm` and `charm`, used only by set pieces.
  Chest = armor. The save migration adds them as empty.
- **Sets**: one per boss id (11). The bases and recipes are generated from a small table and
  appended after the existing ones, so shop and recipe indices do not move. Random drops, the shop
  and the Lucky Draw never give set pieces. A piece costs 3 trophies plus tier ingredients.
  2 pieces: +10% damage to bosses. 4 pieces: a themed bonus.
- **Anvil**: set recipes move to their own "Boss sets" tab, which lists only sets of bosses the
  player has met (record or trophy), so the craft list keeps its size.
- **Record**: `bossRecord: Record<bossId, { kills, bestMs }>`. The fight time starts at the first
  damage to the boss and is sent with the boss's Kill event.
- **Save**: `SAVE_VERSION` 5 to 6; migration adds `bossRecord: {}` and `equipped.helm/charm: null`.

## File map

| File | Change |
| --- | --- |
| `src/data/monsters.ts` | C to S bosses and normals |
| `src/entities/Monster.ts` | looks for the new monsters, Slimeling, Hive Drone |
| `src/game/bossPatterns.ts` (new) | rank-boss patterns, charge line, add spots, trial rules, dragon safe spots and sky timeline |
| `src/core/bosses.ts` (new) | boss ids, first-kill and trophy rules, the record |
| `src/data/bossSets.ts` (new) | trophies, set table, generated bases and recipes, set bonus counting |
| `src/data/index.ts`, `src/core/validate.ts` | trophies are materials |
| `src/core/types.ts`, `state.ts`, `save.ts` | `helm`/`charm` slots, `bossRecord`, version 6 |
| `src/core/GameCore.ts` | boss loot, record, set bonuses in `derivedStats`, set pieces out of drops |
| `src/core/items/gear.ts` | set pieces out of random drops |
| `src/data/affixes.ts` | helm and charm in the affix slot lists |
| `src/scenes/iconArt.ts` | trophy, helm and charm icons, set piece icons |
| `src/scenes/gearTab.ts` | helm and charm slots, set lines in the tooltip |
| `src/entities/Player.ts`, `gearTab.ts` | set chests use the tier's armor art |
| `src/scenes/market.ts` | shop stock without set pieces |
| `src/scenes/UIScene.ts` | Boss sets anvil tab, Bosses list in Status |
| `src/scenes/DungeonScene.ts` | rank bosses, adds, trial, finish, fight timer, dragon phase three |
| `src/scenes/bossEntrance.ts` | rank on the banner |
| `src/scenes/ArenaScene.ts` | boss damage and guard set bonuses |
| `src/i18n/{en,zh,ja}.ts` | new text |
| `e2e/bosses.spec.ts` (new) | rank-gate fight, banner, kill, trophy, record |
| `README.md` | Bosses section (ASCII) |

## Tasks

1. **Rank bosses data.** Test: every rank has a boss and a normal monster, and `generateDungeon`
   builds a gate for every rank. Add the monsters and their looks.
2. **Rank-boss patterns.** Test (`tests/game/bossPatterns.test.ts`): each boss gives zones; targets are
   frozen (zones depend only on the spots passed in); the charge line runs from the boss through the
   target; phase two adds zones; ring bands alternate; add spots; `trialHp` and `extraVolleys`.
3. **Boss ids, first kill, trophies and record.** Test (`tests/core/bosses.test.ts`): `bossIdFor`;
   first kill gives Rare+ and a trophy; repeat kill trophy at 35% with a seeded rng and the same
   result whatever the Luck; `recordKill` counts kills and keeps the fastest time.
4. **Save version 6.** Test: migration from 5 adds `bossRecord: {}` and the two empty slots; invalid
   records are rejected.
5. **Core loot.** Test (GameCore): the B1 kill records the fight, gives a trophy and Rare+ gear; a
   depth boss gives its own trophy and keeps the soul.
6. **Trophies and sets data.** Test: 11 trophies with icons and names; 44 set bases with icons;
   recipes cost 3 trophies; set pieces never drop, never sell, never come from the Lucky Draw;
   `setCounts` and `setBonuses` for 0, 2 and 4 pieces.
7. **Set bonuses in play.** Test: `derivedStats` with 2 and 4 pieces (boss damage, lifesteal, guard).
   Scene: boss damage and guard reduction.
8. **Gear tab and anvil UI.** Helm and charm slots, set lines in the tooltip, Boss sets tab, shop
   filter, armor art. i18n coverage test.
9. **Rank-boss fights in the scene.** Own name and look on B1, banner with rank, patterns, Slime split,
   Stone charge, hive adds, trial HP and extra volley, finish slow motion and gold burst, fight timer.
10. **Bosses list** in the Status tab.
11. **Dragon phase three.** Test: safe spots are 2 or 3, inside the arena, apart, and move each wave;
   the sky timeline. Scene: flight, fire, landing and stun.
12. **Browser test and README.** `e2e/bosses.spec.ts`; screenshots; README Bosses section; full runs.
