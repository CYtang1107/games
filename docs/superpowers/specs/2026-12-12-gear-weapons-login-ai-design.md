# Gear screen, weapon types, login and AI skills: design

Approved 12 Dec 2026. Built in three plans, in this order:

- **Plan 4:** Gear screen with item pictures, and six weapon types with tap and hold attacks.
- **Plan 5:** Title screen with Claude sign-in, and cloud save.
- **Plan 6:** AI-written skills, and new weapon-based skill types.

## 1. Gear screen (Plan 4)

The System panel gets two tabs, `[Status]` and `<Gear>`. Status keeps today's stats, masteries, sound and skills. Gear follows the approved mock-up (`game-gear-mockup.png`).

**Left side**
- A large preview of the character (×4), holding the equipped weapon.
- Three slots under it: Weapon, Armor and Tool. Each has a border in the item's rarity colour. Clicking a filled slot takes the item off.
- A line underneath: `ATK n  DEF n  HP n`.

**Right side**
- **Bag:** 8×2 grid of gear icons with rarity borders, and pages if there are more than 16.
  - Desktop: hover shows a tooltip; a click equips.
  - Touch: the first tap shows the tooltip, the second equips.
- **Tooltip:**
  - the name in its rarity colour;
  - `<Rarity> <type>  ATK +n` or `DEF +n`;
  - each affix with its tier and effect;
  - `(equipped: <name> +n)` to compare with what you're wearing.
- **Materials:** icons with counts. Arrows are listed here too.
- **Tomes:** icons with tier numerals. Clicking one shows its tooltip.
- A line at the bottom: `Essence n   Pity n/40`.

**Rarity colours:** common grey `#b8c0c8`, uncommon green `#5ad26a`, rare blue `#5aa0ff`, epic purple `#b070ff`, legendary gold `#ffc840`.

**Item pictures**
- From the Kenney Tiny Dungeon sheet: swords 104/107, dagger 103, axe 119, spear 131, hammer 117.
- Copper versions use a copper tint.
- Drawn as new 16×16 pixel art in the same style: bow, arrow, armor, pickaxe, fishing rod, the four ores, the six fish, and tomes (a book coloured by affix).
- The anvil's Craft tab shows each recipe's picture.

**Refusal fix:** "Not enough copper" shows the material's name ("Copper Ore") in every language, not its code.

## 2. Weapon types (Plan 4)

Six weapon types, each made in copper and iron at the anvil:

| Weapon | Copper / iron ATK | Recipe (copper / iron) |
|---|---|---|
| Sword | 8 / 14 | copper 5 / iron 5 + copper 2 (as now) |
| Dagger | 6 / 11 | copper 3 / iron 3 + copper 1 |
| Axe | 10 / 17 | copper 6 / iron 6 + copper 2 |
| Spear | 9 / 15 | copper 6 / iron 6 + copper 2 |
| Hammer | 12 / 20 | copper 8 / iron 8 + copper 2 |
| Bow | 7 / 12 | copper 4 / iron 4 + copper 2 |

Iron versions need Smithing 5, and copper versions Smithing 1.

**Arrows**
- A new material, `arrow`. One copper makes 20 arrows at the anvil (Smithing 1).
- Every bow shot uses one arrow.
- With no arrows, the bow does not fire and the player sees "No arrows: make some at the anvil."
- The HUD shows the arrow count while a bow is equipped.

**Controls**
- **Tap** (Space, J, left click or the ATK pad) attacks at once. Melee weapons strike on the press.
- **Hold** the same input for 250 ms or more: a charge bar fills under the character, who moves at half speed. Letting go uses the hold attack.
- The **bow** fires on release: a short press is a quick shot, a longer press a charged shot.
- Your shield block (Q or right mouse) works the same with every weapon.

**Attacks** (distances in pixels; a tile is 16 px)

| Weapon | Tap | Hold |
|---|---|---|
| None (bare hands) | punch: 90° arc, reach 18, ×1.0 | — |
| Sword | slash: 110° arc, reach 26, 450 ms, ×1.0 | charge 600 ms → **dash slash**: dash 48 px forward, hitting all within 14 px of the path, ×1.6, safe from hits while dashing |
| Dagger | **double stab**: two stabs 120 ms apart, line reach 18, width 10, 300 ms, ×0.6 each, +10% crit | charge 500 ms → **throw 3 knives** in a ±15° fan, range 90, ×0.8 each |
| Axe | **cleave**: 150° arc, reach 26, 650 ms, ×1.4 | charge 500 ms → **tornado spin** while held: hits all within 26 px every 250 ms for ×0.6, at half speed. After 3 s you are dizzy for 500 ms and can't act |
| Spear | **thrust**: line reach 36, width 10, 550 ms, ×1.1, hits everything in the line | charge 700 ms → **long thrust**: reach 56, width 12, ×1.8, extra knockback |
| Hammer | **smash**: 16 px circle 16 px ahead, 800 ms, ×1.8, knockback | hold 400–1200 ms → **jump and ground slam** at your feet: radius 20→40 and ×1.5→×2.5 with charge, big knockback, stuns 600 ms, screen shake, cracks on the ground for 1.5 s |
| Bow | **quick shot**: an arrow that auto-aims at the nearest enemy within 140 px in a 70° cone ahead (otherwise the nearest within 140 px, otherwise straight ahead); 500 ms, ×0.9 | charge up to 1000 ms → **charged shot**: range 140→170, ×0.9→×2.2; a full charge goes through up to 3 enemies. A target marker shows the aimed enemy while you hold |

All damage multipliers apply to the player's ATK. Attack speed still shortens cooldowns, and crit, Frostbite slow, Tempest chain and Vampiric heal still apply to every hit.

**Look and sound**
- Each attack has its own effect:
  - sword: white crescent;
  - dagger: thin cyan streaks;
  - axe: orange chips and a whirl ring while spinning;
  - spear: a long thrust line and dust;
  - hammer: a shockwave ring and ground cracks;
  - bow: an arrow sprite and a small hit spark.
- Effects are tinted by the weapon's rarity colour, and legendary weapons add gold motes.
- The equipped weapon is drawn in the character's hand and swings with the attack.
- New sounds: stab, cleave, whirl, thrust, smash, slam, bow draw, arrow shot, arrow hit, charge ready.

## 3. Login and cloud save (Plan 5)

The game runs as a Claude artifact. The page can learn who is viewing it (the `user` capability) and keep private data per person (the `db` capability). Both are absent outside claude.ai or for viewers who aren't signed in.

**Title screen** (new scene before the world)
- "Ascent", with Continue, New game and Language.
- When signed in: "Signed in as <name>, progress saved to your Claude account".
- Otherwise: "Playing offline: progress saved in this browser".

**Cloud save**
- Saved under `data/users/<id>/saves/main`, which only that player can read.
- Written at most every 30 s, and when the page is hidden.
- The browser save stays as a backup.
- On start, if the cloud and browser saves differ, both are shown (level, rank and when saved) and the player picks one.
- A failed cloud write keeps the browser save and shows "Cloud save failed, saved in this browser".

The name is shown only to that player and is never stored. Nothing else about the player is stored.

## 4. AI skills and new skill types (Plan 6)

**AI names**
- Skills still unlock by today's behaviour rules, so mechanics and balance stay rule-bound.
- When a new skill is unlocked and the page can ask Claude (the `sample` capability), the game sends a summary of play: counts of kills, parries, rolls, fish, ore and weapon use, the top behaviour tags, and the skill's action, element and modifier. Nothing personal is sent.
- Claude returns JSON: a name (≤ 24 characters), a description (≤ 90) and a line on why it was earned (≤ 90).
- The game checks the reply (lengths, printable text, name not already owned) and sends a `NameSkill` action to the core.
- The skill is usable at once under its built-in name and is renamed when the reply arrives.
- If the call fails, takes over 8 s or AI is switched off in the System panel, the built-in name stays.
- Each reply uses some of the player's own Claude usage.

**New skill types:** four new behaviour tags grow from weapon use:
- `blade` (sword, dagger);
- `pierce` (spear);
- `heavy` (axe, hammer);
- `ranged` (bow).

They add four new skill actions, each with its own cast shape and effect:
- **Dash strike** (blade);
- **Lance** (pierce);
- **Quake** (heavy);
- **Volley** (ranged).

Adding the tags bumps the save version, and the migration adds the new tags at 0.

## Testing

- Pure rules (weapon shapes, auto-aim, charge, recipes, arrows, save checks) are tested with Vitest.
- The browser smoke test opens the Gear tab and equips an item.
- Every new piece of text gets English, Simplified Chinese and Japanese translations; the coverage test enforces this.
