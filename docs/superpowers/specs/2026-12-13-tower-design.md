# Ascension Tower (endgame) - design

An endless climb entered from a tower door in town. It reuses the gate machinery:
the tower is a gate with `tower: true`, `activeGate.floor` is the tower floor, and
DungeonScene builds each floor from the gate seed (`dungeonFor`).

- **Floors.** Each floor is one generated dungeon at the player's rank. Non-boss floors
  are cleared by killing every monster. Every 5th floor is a boss floor: the depth bosses
  rotate (5 = B1 rank boss, 10 = B2 warden, ... 25 = dragon, 30 = B1 again).
- **Scaling.** Monster HP x(1 + 0.15 (f-1)), damage x(1 + 0.08 (f-1)).
- **Clearing** a floor opens a violet portal up, unlocks the vault chest and adds
  Essence (20 + 6 f) to the run's pool. Vault luck already grows with the floor.
- **Banking rule.** Loot and Essence are held by the run. There is no way out at the
  entrance; after each boss floor a gold portal leaves and banks everything. Dying ends
  the run and loses everything since entry (the usual gate rule). Push your luck.
- **Modifiers** (pure, `src/core/tower.ts`): from floor 2 one, from floor 10 two, rolled
  from the floor seed. Swift (monsters +35% speed), Haste (skill cooldowns -40%),
  Brittle (dealt and taken x1.4), Fog (darker), Leech (all heal 15% of damage dealt),
  Elite (monster HP x1.6, damage x1.2), Drought (no healing between floors or at springs).
  Shown in the System log on arrival and in a HUD line.
- **Record.** `towerBest` (highest floor reached), save v8 migration, shown in the
  Status > Bosses list. Achievements: Tower 10, 25, 50.
- **Not in scope:** weekly seeded climb and leaderboard.
