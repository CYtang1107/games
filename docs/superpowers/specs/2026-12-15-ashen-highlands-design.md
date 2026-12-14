# A second region: the Ashen Highlands and the town of Emberfall

Date: 15 Dec 2026. Roadmap item 7, a new region with a second town. Built on `claude/ascent-companions`.

## Why

The whole overworld is one 48×32 map, so after a few hours nothing is new to look at. A second region gives a goal to work toward: it unlocks at rank C, the same rank as the class paths. It also gives:

- a change of scenery, which is good for screenshots and a store page;
- a place where the C–S gates and monsters belong.

## The road east

- The home map gets an opening in its east tree border, about rows 14–16, with a road leading to it.
- Walking into the opening below rank C stops the player. The System log reads: "The road east is sealed. Reach rank C." A faint barrier glows there.
- At rank C or above, the opening takes the player to the Highlands, with a short fade, arriving at the Highlands' west entrance.
- The Highlands has a matching west opening that leads back home, arriving at the home map's east road.

## The Highlands map

- A new map file `game/src/world/ashMap.ts` uses the same character legend as `homeMap.ts`. It is 48×32 and contains:
  - a basalt ridge (rock), with a cave pocket that has ore nodes;
  - a lava river crossed by two bridges, using the water tile kind, tinted orange, still solid;
  - the town of **Emberfall**, with houses, an anvil, a merchant and a job board;
  - 4–5 field monster spawns;
  - 3 gate spawns;
  - the west exit.
- Look: the existing tile art with an ash palette (greyer grass, darker trees, orange-tinted river) and slow falling ash particles. Reuse the existing weather or particle code; no new art files.
- The map must load through `parseMap` and pass the same reachability check the home map uses. Every spawn, shrine, NPC and exit must be reachable from the entrance.

## Emberfall

- The merchant, job board and smith upgrade panels reuse the home town's panels (`scenes/town.ts`) and the same items, offers and jobs.
- Emberfall's merchant sells at 10% less.
- One NPC line on arrival, for example "Emberfall keeps the road. Few hunters climb this far."

## Shrines

- Three shrines: `ash:emberfall`, `ash:ridge` and `ash:caldera`. Attuning works the same as at home.
- The death screen offers attuned shrines in the region where the player died, as it does now. Home is always available as a fallback.

## Monsters and gates

- Field monsters in the Highlands are Cave Bat (C) and Ember Crab (B).
- Highland gates are always at least rank C, and roll up to the player's rank. Home gates behave as they do now.
- Daily gates spawn per region, at each region's own G spawns.

## Save

- SAVE_VERSION 11. The migration sets `world.region = 'home'`.
- `world.region: 'home' | 'ash'` records where the player is standing.
- `world.visited: string[]` lists regions entered at least once.
- Validation:
  - the region must be known;
  - shrine ids must belong to a known region;
  - each gate's spawn point must exist on its region's map.
- Cloud save and export/import carry the new fields.

## Map, journal and HUD

- The M map shows the current region.
- The HUD's area label reads "Ashen Highlands" in the Highlands.
- The journal goal after reaching rank C becomes "Take the road east to the Ashen Highlands" until the player has visited.

## Achievements

- **Wayfarer:** reach the Ashen Highlands.
- **Emberbound:** attune all three Highland shrines.

## Text

All new text in en, zh and ja.

## Tests

- Unit tests:
  - the map parses and everything on it is reachable;
  - the rank gate on the road;
  - the save migration from v10, and validation;
  - region-aware gate spawning: Highland gates are rank C or above;
  - the shrine choices;
  - the two achievements;
  - the Emberfall price.
- e2e `e2e/highlands.spec.ts`:
  1. Below rank C, walking east is refused.
  2. With a test hook that sets rank C, walking east loads the Highlands, and the HUD label shows it.
  3. Attune a Highland shrine.
  4. Return west to home.
  5. Reload the page, and the player is still in the region they saved in.

## Out of scope

- New music.
- New monster art.
- Highland-only gear.
- A third region.
- Fast travel between shrines.
