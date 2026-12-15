# Ranks C-S and class paths - design

## Tower fixes

- The HUD shows `F<n>` in a tower run (it showed the gate depth `B2/5`). Pure helper
  `floorLabel(floor, tower)` in `core/tower.ts`. The clock line in the tower names the
  depth the floor looks like (`towerDepth`), so floors above 5 no longer read past the list.
- Tower vault minimum rarity follows the tower floor (`towerVaultMinimum`): none below
  floor 5, Uncommon from 5, Rare from 10, Epic from 25. Gate vaults keep their rule.
- Bag filter: All / Weapon / Armor / Tool / Accessories (helm and charm). Pure list
  `BAG_FILTERS` and `filterBag` in `core/items/gear.ts`.

## Rank cap raised to S

- `BALANCE.maxRank = 'S'`. Trials, gate rolls (rank-up gates), save checks, achievements
  and data validation already read the cap, so ranks C-S, their four bosses, their
  achievements and their monsters become reachable.
- Trial levels: E 1, D 10, C 21, B 34, A 50, S 70 (was 1/10/20/30/40/50). Measured in kills
  of the rank's own normal monsters, each step costs about 1.4x or more the step before
  (~440, ~1000, ~1670, ~2390, ~3290). A test keeps that growth.
- Rank colours (`RANK_COLORS` in `core/progression.ts`) colour gate labels in the world and the
  rank badge in Status and on the path panel.

## Class paths (reached at rank C)

When the player is rank C or higher and has no path, a choice panel opens (after any
pending skill pick, never during a boss entrance or death). Three original paths:

| Path | Theme | C (tier 1) | grows at B, A, S |
|---|---|---|---|
| Warden | guard and defence | guard cuts 15% more, perfect parry heals 5% max HP, +2 HP per VIT | 20/25/30%, 7/9/12%, +3/+4/+5 |
| Hunter | ranged and mobility | bow and dagger attack +15%, roll cooldown x0.85, auto-aim and bow range x1.25 | 20/25/30%, x0.8/0.75/0.7, x1.35/1.45/1.6 |
| Arcanist | skills | skill cooldowns x0.85, skill damage +15%, elemental skills +10% more | x0.82/0.79/0.75, 20/25/30%, 15/20/25% |

- **Recommendation** from behaviour: Warden scores guard, endurance, sword, axe and hammer
  tags; Hunter scores bow, dagger, evasion, stealth and precision; Arcanist scores total skill
  uses. The top score is marked "Recommended"; any path can be picked.
- **Saved** as `player.calling` ('warden' | 'hunter' | 'arcanist'). SAVE_VERSION 9; the v8
  migration leaves it unset, so older rank C+ saves get the panel on load. A path below rank C is
  rejected by the save check.
- **Changing path** is allowed but costs 5,000 Essence, outside gates only, from a
  `[Change path]` button in Status. Decision: a large cost keeps the choice meaningful
  without trapping a player who picked wrong.
- **Visual:** a soft ring of the path's colour under the hero; a path icon (shield, bow,
  star) and name in Status.
- **Achievements:** Bulwark (Warden), Far Sight (Hunter), Spellwright (Arcanist): reach B rank
  on that path.
- **Pad:** the panel is built from clickable cards, so `PanelFocus` moves between them
  and A confirms; skill keys 1-3 pick too.
- **Coexistence:** relics, descent paths (haven/storm/wager) and tower modifiers stack with
  path bonuses; nothing replaces another. Pure rules live in `core/classes.ts`.
