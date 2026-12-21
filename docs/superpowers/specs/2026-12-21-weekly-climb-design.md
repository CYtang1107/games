# Weekly Climb: a seeded tower run with a leaderboard

Date: 21 Dec 2026. The last roadmap item ("weekly seeded climb with a leaderboard through the artifact db"). Built on main (9894c93).

## Why

The Ascension Tower is endless, but each run is random, so there is nothing to compare with anyone. A weekly climb gives a reason to come back every week:

- everyone gets the same floors and modifiers;
- there is one best score per person;
- a board shows who climbed highest.

This is the loop that keeps roguelite players returning.

## The run

- The tower door now offers two choices: **Endless** (today's tower, unchanged) and **Weekly Climb**.
  - Weekly Climb shows the week label and the time left: "Week 52 · resets in 3d 4h".
  - Pick with mouse, keys or gamepad through the existing panel focus code.
- **Week id:** ISO week in UTC, e.g. `2026-W52`, from a pure function `weekId(nowMs)`.
- **Seed:** `weekSeed(weekId)` is a stable string hash to a 31-bit int. Each floor's dungeon seed and modifiers come from that seed and the floor number, so every player sees the same layouts and modifiers that week. Monster and loot rolls during play may still use the game's own Rng.
- The player climbs with their own character, as in the Endless tower. Floors, scaling, modifiers and boss floors follow `core/tower.ts`.
- **The run ends** when the player dies or leaves. The score is the highest floor cleared. Ties are broken by the total time of the run (game time, not paused time).
- **Unlimited tries.** Only the week's best counts: a higher floor, or the same floor faster.
- **Loot:** a Weekly Climb pays tower Essence like Endless.
- **Milestones:** reaching floor 10, 20 and 30 the first time in a week pays bonus Essence of 200, 400 and 800, once per week.

## Local record

- Save `weekly?: { week: string; best: number; bestMs: number; paid: number[] }`.
- When the week id changes, the record resets on the next run.
- SAVE_VERSION 13. Migration: nothing to add (the field is optional).
- Validation:
  - `week` matches `^\d{4}-W\d{2}$`;
  - `best` is 0–999;
  - `bestMs` is 0 or more;
  - `paid` is a subset of [10, 20, 30].

## Leaderboard

- **Storage:** the artifact's `db`, through the same platform layer as cloud save (`game/src/platform/claude.ts`). A new module `game/src/platform/leaderboard.ts` takes the db and user namespaces as parameters, so tests can pass fakes.
- **One document per person:** `climb/<userId>` = `{ week, floor, ms, name, at }`. Writing a new week's score overwrites the old week's entry.
- **Rules** (declared on the artifact before the build goes live):
  - `{ path: "climb", read: "view", write: "owner" }`
  - `{ path: "climb/{self}", read: "view", write: "interact" }`
- **Submit:** after a run ends with a new personal best for the current week, when signed in. Only when it is better than what is stored, so there are no writes on worse runs.
- **Read:** query `climb` where `week == current`, ordered by floor (descending) then ms (ascending), limit 10, plus the player's own document for their rank line. Read once when the board opens; no live subscription. If the db cannot order on two fields, order by floor and sort ties in code.
- **Name shown:**
  - the first word of the profile name, cut to 12 characters;
  - Settings gets **Show my name on boards: on/off**, default on;
  - off, the entry is saved as "Climber" plus the last 4 characters of a hash of the user id.
  - Names and numbers from the db are untrusted: show them only through Phaser text (never HTML), clamp floor to 0–999, and drop malformed rows.
- **Offline or signed out:** the board panel shows the player's local best and a line "Sign in to post your climb." Nothing breaks.
- **Board panel:**
  - opens from the tower door ("Weekly board") and after a Weekly Climb ends;
  - shows the top 10 (rank, name, floor, time as m:ss) and the player's own line highlighted;
  - shows "Loading…" with a 10 s timeout that falls back to the offline text.

## Achievement

- **Weekly Climber:** reach floor 10 in a Weekly Climb.

## Text

All new text in en, zh and ja.

## Tests

- Unit tests:
  - `weekId` across year boundaries (2026-12-31 → `2026-W53`, 2027-01-04 → `2027-W01`) and `weekSeed` stability;
  - the same week gives the same floor seeds and modifiers;
  - the best-score rule and tie-break;
  - milestone pay once per week;
  - the reset on a new week;
  - save validation;
  - `leaderboard.ts` with a fake db: submit only on improvement, the query shape, malformed rows dropped, the anonymous name, the offline path.
- e2e `e2e/weekly.spec.ts`:
  - the tower door shows both choices;
  - starting a Weekly Climb shows the week label;
  - a test hook ends the run at floor 3;
  - the board opens and shows the local best offline (no db in the test page);
  - starting again in the same week shows the same floor-1 modifiers.

## Out of scope

- Normalised loadouts (everyone uses their own character).
- Anti-cheat beyond the clamps.
- Friends-only boards.
- Rewards for rank.
- Past weeks' boards.
