# Ascent — game

A single-player 2D action RPG where skills grow from how you play.
Design: `../docs/superpowers/specs/2026-12-11-skill-leveling-rpg-design.md`.

## Status

Plan 1 (rules core) is done: all game rules live in `src/core` and `src/data`, with tests.
The playable world (Phaser) comes in Plan 2.

## Commands (run in this folder)

- `npm install` — install dev tools
- `npm test` — run all tests
- `npm run test:watch` — re-run tests on save
- `npm run typecheck` — TypeScript check

## How it fits together

- `src/data/` — tables: affixes, gear, recipes, fish, ores, monsters, tag rules, skill parts,
  unique skills, and `balance.ts` for every tunable number. Add content here.
- `src/core/GameCore.ts` — the only thing the game layer talks to:
  - `handle(event)` for things that happen in the world (kills, dodges, catches, gates)
  - commands for UI actions (`craft`, `applyTome`, `combineTomes`, `salvageTome`, `buyTome`,
    `equip`, `setHotkey`, `allocateStat`, `advanceDay`, `dungeonFor`)
  - every call returns `Notice`s for the System window
- `src/core/save.ts` — `writeSave(localStorage, core.snapshot())` and `loadSave(localStorage)`.
