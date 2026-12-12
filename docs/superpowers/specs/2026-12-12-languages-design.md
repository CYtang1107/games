# Ascent: language switch (Plan 2F design)

Approved 12 Dec 2026. Builds on Plans 2A–2E (`game/`).

## Languages

- English (`en`), Simplified Chinese (`zh`, 简体中文) and Japanese (`ja`, 日本語).

## Choosing

- **First start.** The game follows the browser: the first entry of `navigator.languages` that starts with `zh` (Traditional too) or `ja` picks that language. An entry starting with `en` picks English. Anything else is skipped; with no match the game is in English.
- **Switching.** A `[ Language: English ]` button in the System panel cycles en → zh → ja.
  - The choice is kept in the browser (`ascent.lang`), like zoom, not in the save.
  - It applies at once: the HUD, the controls list and the open panel redraw in the new language. Log lines already shown stay as they were.
- **Page language.** `<html lang>` follows the choice (`en`, `zh-CN`, `ja`), so the browser draws Japanese text with Japanese glyph shapes.

## What is translated

- **HUD:** the status line, the clock, the controls list (key names such as WASD and Tab stay), and prompts.
- **Panels:**
  - System: stats, masteries, headings, buttons;
  - anvil: tabs, buttons, headings;
  - map: titles, legend;
  - the death screen;
  - the save-data window;
  - the boot screen.
- **Log:**
  - the `[SYSTEM]` tag;
  - every notice line;
  - unique-skill hints;
  - every message the scenes write;
  - every refusal from the rules core. The core keeps writing English; the HUD matches each refusal against a pattern table and translates it.
- **Words:** rarity words, activity names, stat names and shrine names.

## What stays English

- Names of monsters, gear, tomes (affix names), fish, ores and skills.
- Key names (WASD, LMB, Tab…) and touch-pad labels (ATK, ROLL, GRD…).
- Gate rank letters.

## Text size

- Chinese and Japanese text is drawn 1 px larger than English, so it stays readable.
- Panels lay out columns by position, not by padding with spaces, because CJK characters are twice as wide.

## Checks

- **Unit tests:**
  - language detection;
  - `t()` substitution and English fallback;
  - every key in each language has the same `{placeholders}` as English;
  - every refusal written in `src/core` (each `fail(...)` and each refusal in `GameCore.refuse`) is translated in Chinese and Japanese;
  - every unique-skill hint has a key.
- **Type check:** each language table must have exactly the English keys.
- **Browser test:** switch to Chinese, check the HUD, switch back.
- **By hand:** look at each panel in each language for overflow.
