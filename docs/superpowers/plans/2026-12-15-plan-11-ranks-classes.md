# Plan 11 - Tower fixes, ranks C-S, class paths

1. Tower fixes (one commit): `floorLabel`, `towerVaultMinimum` in `core/tower.ts`;
   `BAG_FILTERS`/`filterBag` in `core/items/gear.ts`; HUD, clock, vault and bag use them.
   Tests first.
2. Rank cap (one commit): `maxRank` S, new trial levels, `RANK_COLORS`; tests that promote
   through every rank, roll and build a gate at each rank, list C-S achievements and keep the
   trial growth. Gate labels use the rank colour.
3. Class paths (one commit): `core/classes.ts` (bonuses by tier, recommendation, change cost)
   with tests; `player.calling`, SAVE_VERSION 9 + migration + save check; GameCore
   `chooseCalling`/`classBonus`, derived stats; combat hooks (guard, parry heal, roll, aim,
   skill power and cooldown); UI panel, Status icon and change button, hero ring;
   three achievements; en/zh/ja; `e2e/classes.spec.ts`; README section; screenshots.
