# Shades in the overworld

Date: 21 Dec 2026. Follow-up to `2026-12-15-companions-design.md`. Built on `claude/ascent-polish`.

## Why

A bound shade is the player's most personal reward, yet it vanishes the moment the player steps out of a gate. Walking the fields with a shade at your side, and watching it pick off a wolf before you reach it, makes the roster part of the whole game instead of a gate-only buff.

## Rules

- The active shades (System > Shades, Set active) follow the player in both overworld regions (the home region and the Ashen Highlands), exactly as in gates: the same follow spot beside and behind the player, the same leash, guard radius (110 px around the player), attack interval, perk, damage and kill XP (a quarter of the kill's XP goes to the shade that lands it).
- Field monsters never target shades and shades take no damage, as in gates.
- **Towns are calm.** Within 6 tiles of a town centre the shades only follow and idle; they never pick a target. That covers the player standing in town and a monster that has wandered into town. The home town centre is the house (the home spawn); the Highlands town centre is Emberfall, the midpoint between its job board and merchant stall. The rule is a pure function, `inTown(region, tileX, tileY)` in `world/regions.ts`.
- The training dummy is not a monster: shades never hit it.

## Not in the way

Shades have no physics body, so they never block the player, a door, a sign or the road. The nearest-interactable logic (`WorldScene.nearestUse()`) only looks at the player's position, so a shade standing on a sign or gate never steals or hides the E prompt.

## Appearing and vanishing

- **Set active / Rest**: the squad syncs to the active list every frame the scene runs (not while a panel is open), so a shade set active rises beside the player with a purple burst as soon as the panel closes, and a rested one fades.
- **Region travel**: the scene restarts, so the old shades go with it and the new squad raises them beside the player on arrival.
- **Gates and the tower**: the overworld sleeps while the gate runs; the gate has its own squad. Back in the overworld the squad is cleared and the shades rise again beside the player, so none is left standing at the gate mouth.
- **Death**: when the player falls the shades fade at once; after the respawn they rise beside the player at the shrine.

## Code

The squad moves up from `DungeonScene` into `ArenaScene` (`squad`, `raiseSquad()`, `updateAllies()`), with one new hook, `calm(x, y)`, that the overworld answers with `inTown` and gates answer with "never". `ShadeSquad` gains `clear()` for death and returning from a gate. No shade code is copied.

## Motion

With reduce motion on (Settings, or the system setting), shades leave no trail of after-images and do not bob; they still lunge a short way when they strike, as the attack tell.

## Tests

- Unit: `inTown` for both regions (house and Emberfall inside, the fields and a gate outside, the edge at 6 tiles).
- E2E: set a shade active, walk the overworld and see it follow; place a field monster beside the player outside town and see the shade hit it; in town a monster beside the player is left alone.
