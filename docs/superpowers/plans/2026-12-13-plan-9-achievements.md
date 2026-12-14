# Plan 9: Achievements

Spec: `docs/superpowers/specs/2026-12-13-achievements-design.md`. TDD, one commit per task.
Run `npm test` and `npx tsc --noEmit` from `game/` after each task.

1. **Core rules and save.** Test first (`tests/core/achievements.test.ts`): list shape
   (unique ids, three languages, icons), each state check on a crafted state,
   `unlockAchievements` records times once, migration 6 -> 7 adds `achievements: {}`,
   validation drops bad entries. Then `src/core/achievements.ts`, `SAVE_VERSION` 7,
   migration, validation, `newGameState` field.
2. **GameCore hook.** Tests in the same file: facts from events and commands
   (hitless boss kill, SoulCast, legendary draw, claimed job, solved rune lock),
   `takeAchievements()` drains once, a loaded save unlocks quietly and reports the
   count. Then GameCore facts, `SoulCast` event, `Kill.hitless`, Session queue,
   ArenaScene sends `hitless` and `SoulCast`.
3. **Toast.** `src/scenes/achievementToast.ts`: queue, slide in top right, chime
   (`sfx('achievement')`), hidden under the map and death screen.
4. **Achievements tab.** Sixth System tab with count, grid, details and pad focus.
5. **Retroactive line.** Session shows "N achievements recognised" once after load.
6. **Secret ones and polish.** Secret checks, README section, e2e
   `e2e/achievements.spec.ts` (dev hook triggers an unlock; the toast shows; the tab
   lists it), screenshots in en, zh and ja.
