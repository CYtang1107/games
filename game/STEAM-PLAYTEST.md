# Ascent | Windows playtest

## Store copy for review

**Short description**

Fight through five dungeon floors, learn skills from how you play and decide when to take your loot home. Dodge a guardian’s last attack, bet your healing on a legendary vault, or spend a quiet morning fishing in first person.

**About this game**

The guardian falls. Two portals light up. Gold takes your gear safely home. Purple opens the next floor, where a single defeat could cost you every item you just found.

- **Build your fighting style.** Choose one of three skills as you level. Chain quick strikes into finishers, time a dodge or hold an attack to use your weapon’s special move.
- **Choose your next floor.** Sanctuary restores up to 60% of maximum health and adds four defense. Stormcall restores up to 35% and adds a chain target. High stakes gives up the recovery for an epic or better vault reward. On the fifth floor that vault guarantees legendary gear. You still have to beat its guardian and open the chest.
- **Bring something back.** Hunt five guardian relics, solve sliding tiles and rune locks, then return to the forge to enchant and upgrade your finds.
- **Slow down by the river.** Cast in first person, watch the float and manage line tension to land a catch.

## 简体中文商店简介

击败守护者后，你会带着战利品回家，还是放弃回血，赌下一层的宝库？在五层地牢中闪避、连击、解谜，升级时三选一搭配技能。回到小镇锻造装备，或在河畔以第一人称抛竿，享受片刻宁静。

## Capture and trailer plan

Run `npm ci` with Node 24 LTS, then `npm run dev -- --host 127.0.0.1 --port 5217 --strictPort`. With Microsoft Edge installed, run `node desktop/capture.cjs` from game in another terminal. See `output/playwright/store` for full-size PNGs. The capture script positions a test character, grants gear, changes HP and advances progression in a temporary browser profile. It uses the game renderer. Review captures before submission. Treat the title screen as reference only.

Suggested first five screenshots in order are battle, descent, river, dungeon and village. Keep skill and guardian as alternatives. Check all eight for text and framing on a small display.

## Reproduce the media kit

Use Node 24 LTS, Edge, FFmpeg and FFprobe. Run these commands from the game folder after `npm ci`.

1. Run `npm run art:steam` to produce the four store capsules, library artwork, transparent logo and icons in `output/playwright/steam-art`. The generator draws original pixel art at each aspect ratio.
2. With the development server running on port 5217 as above, run `node desktop/capture.cjs` for screenshots. Use the seven gameplay images in `output/playwright/store`. The title screen is reference material.
3. Run `npm run trailer`. It starts a separate local Vite server and uses a disposable Edge profile. The script steps the game at 60 Hz, captures every second frame at native resolution and assembles `output/playwright/Ascent-Gameplay.mp4` at 1920×1080 and 30 fps. FFmpeg scales the pixels by 4 without smoothing. To remix existing takes, run `node desktop/mix.mjs`.
4. Run `npm run check:media` to verify dimensions, alpha, video format and audio timing. Review the result in a player before submitting.

The 29-second cut uses the actual renderer, game controls, menus, sound effects and synthesized music. It is a montage. The capture script seeds random rolls, equips test gear, positions the hero, starts the Jade Guardian near its last phase and skips to the fifth floor for the final shot. It leaves out one consecutive skill selection. No recorded save or development hook is shipped with the game.

| Time | Sequence |
| --- | --- |
| 0–7 s | Jade Guardian entrance, dodge, combat and defeat |
| 7–14 s | Skill choice, vault and the decision to risk another floor |
| 14–19 s | Frost Queen and the village |
| 19–23 s | First-person cast and reeling |
| 23–29 s | Ancient Golden Dragon and title |

## Windows build and launch gates

On Windows x64, run `npm run build:windows` from game. Run `node desktop/check.cjs Ascent-win64-XXXXXX` with the printed folder name. Ship the whole folder as one depot with Ascent.exe at the root. Keep bundled notices. Each build uses a fresh directory. The desktop origin is ascent://game and the saves live in the Electron user profile, separate from browser saves. F11 or Alt+Enter toggles fullscreen. Escape pauses during exploration and fighting. Press 1, 2 or 3 to choose a skill card or a path. On the desktop title screen, click a hero slot or press its number before starting. Slot 1 preserves the original local save. Each slot has its own recovery, clock and dungeon state. Language and sound settings are shared.

### Hand off a test build

Run `npm run check:media` after recording the game. From PowerShell inside the game folder, run `.\desktop\package-playtest.ps1 -Build Ascent-win64-XXXXXX` with the actual folder name. Use only a freshly built directory. The script packages the whole folder, includes the English and Chinese quick start, and writes separate player and store ZIPs under `output/playwright/release-XXXXXX`. It compares every archived file with its source using SHA-256. Use the included SHA256SUMS.txt to check transfers. Give testers the Windows ZIP only.

Before public release

- Confirm the product name and artwork rights. Sign the final Windows executable and check the icon at taskbar size. Review the generated store capsule and library artwork against current Steamworks templates.
- Test with first-time players. Observe without coaching. Record time to first equip, first kill, first gate, first extraction and whether players can explain the two portal colors. Ask what made them want to continue or quit.
- Test clean install, update over an older save, offline restart, alt-tab in combat and fishing, low-resolution UI and language coverage. Check each language before claiming support. The desktop game uses local saves. Do not list Steam Cloud, Steam achievements, full controller support or Deck verification without separate integration and testing.
- Upload privately in Steamworks. Test a fresh installation from the Steam library on a second computer. Verify launch, saves, overlay, audio and exit. Complete the content survey accurately, including any applicable generated content disclosures. Confirm actual supported features and minimum hardware before publishing.
- Review Valve's [build review checklist](https://partner.steamgames.com/doc/store/review_process), [trailer recommendations](https://partner.steamgames.com/doc/store/trailer) and [store assets](https://partner.steamgames.com/doc/store/assets/standard).
