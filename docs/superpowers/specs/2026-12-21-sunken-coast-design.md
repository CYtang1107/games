# A third region: the Sunken Coast and the village of Saltmere

Date: 21 Dec 2026. Follows the Ashen Highlands (`2026-12-15-ashen-highlands-design.md`) and reuses the same region code. Built on `claude/ascent-coast`, made from main.

## Why

The Highlands gave a goal from rank C to B. After that there is nothing new to walk to. A third region:

- unlocks at **rank A**, so A and S players get somewhere to go;
- is where the A and S monsters and gates belong;
- gives a cool, blue scene that contrasts with the home greens and the Highland ash.

## The road to the coast

- The Highlands map gets a new opening in its north or east edge, with a road leading to it. The home and Highlands maps keep all their current exits.
- Walking into the opening below rank A stops the player. The System log reads: "The road to the coast is sealed. Reach rank A." A faint barrier glows there, like the road east.
- At rank A or above, the opening takes the player to the coast, with the same short fade, arriving at the coast's entrance.
- The coast has a matching exit that leads back to the Highlands, arriving beside the new opening.

## The coast map

- A new map file `game/src/world/coastMap.ts`, same character legend as `homeMap.ts` and `ashMap.ts`, 48×32. It contains:
  - a beach and tide pools, using the water tile kind, tinted teal, still solid;
  - a wrecked-ship reef made of rock;
  - the fishing village of **Saltmere**, with houses, a merchant, a job board and an anvil;
  - 4–5 field monster spawns;
  - 3 gate spawns;
  - the exit back to the Highlands.
- The map loads through `parseMap` and passes the same reachability check: every spawn, shrine, NPC and exit can be reached from the entrance.

## Look and sound

- A blue-grey colour grade over the existing tile art; no new art files.
- Sea spray or mist particles, reusing the ash particle code. With reduce motion on, they are not shown (or shown still), as the ash is.
- A new original music track `coast`, written in the same procedural style as the existing tracks in `audio/music.ts`, chosen by `audio/choose.ts` when the player is on the coast.
- Saltmere counts as a town for the calm shades (`inTown`), like Emberfall.

## Saltmere

- The merchant, job board and smith panels reuse the home town's panels with the same items, offers and jobs.
- One NPC line on arrival, for example "Saltmere keeps the old light. The tide brings worse than fish."

## Shrines

- Three shrines: `coast:saltmere`, `coast:reef` and `coast:lighthouse`. Attuning works the same as at home and in the Highlands.
- The death screen offers attuned shrines in the region where the player died; home is always the fallback.

## Monsters and gates

- Field monsters on the coast are Hive Drone (A) and Void Acolyte (S).
- Coast gates are always at least rank A and roll up to the player's rank.
- Daily gates spawn per region at the coast's own G spawns.

## Fishing

- If the fishing code picks its catch from a table that can be chosen per region without reshaping it, the coast gets a better catch table (rarer fish more likely).
- If it does not, coast fishing is left out of this change and the report says so.

## Save

- SAVE_VERSION goes up by one. The migration changes nothing except the version number.
- `world.region` accepts `'coast'`; validation accepts `coast:` shrine ids and checks coast gate spawns against the coast map.
- Cloud save and export/import carry the region as they do now.

## Map, journal and HUD

- The M map shows the coast when the player is there.
- The HUD's area label reads "Sunken Coast".
- After reaching rank A, the journal goal becomes "Take the road to the Sunken Coast" until the player has visited it.

## Achievements

- **Tidewalker:** reach the Sunken Coast.
- **Lighthouse Keeper:** attune all three coast shrines.

## Codex

- The regions section lists the Sunken Coast; the shrines section lists its three shrines.

## Text

All new text in en, zh and ja.

## Tests

- Unit tests:
  - the coast map parses and everything on it is reachable;
  - the rank A lock on the road;
  - coast gates are rank A or above;
  - save validation accepts the coast region and its shrines, and the migration only bumps the version;
  - the two achievements.
- e2e `e2e/coast.spec.ts`:
  1. Below rank A, the road to the coast is sealed.
  2. With a test hook that sets rank A, the road loads the coast and the HUD label shows it.
  3. Attune a coast shrine.
  4. Walk back to the Highlands.

## Out of scope

- New monster art.
- Coast-only gear.
- Boats, swimming or tides that move.
- Fast travel between shrines.
