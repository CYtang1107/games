# Whalefall collaboration

Open this folder, game/jam-lab, in the dedicated Whalefall clone. Read PLAN.md and README.md. Confirm git branch --show-current reports jam/whalefall. The parent game is Ascent, a separate project.

## Start with W02

Review the current playable prototype as a first-time player. Own only REVIEW.md. Leave game source, package files and other work unchanged. No external uploads, credit spending or account changes.

1. Inspect git status and the latest commit. Use npm ci if dependencies are missing, then npm test and npm run check. The browser test uses local Edge and writes generated captures under dist.
2. Before reading solution sequences, try the main story and Echo Duet if interactive play is available. Check that the whale and calf are distinguishable, call directions are readable and undo recovers from an overshoot. Check muted sound, keyboard play, landscape phones and the last puzzle.
3. Separate findings from actual play, automated results and code inspection. Do not invent observations. If browser access is unavailable, say what remains untested.
4. In REVIEW.md record the reviewed commit, environment, up to five prioritized issues, reproduction steps, expected outcome and a proposed test for each. End with the two changes most worth making before model integration. If there are no issues, record remaining uncertainties.
5. Hand REVIEW.md back to Codex for W03. Keep W06 in CROSSING.md for a later task.

## Code map

- sky.js owns scene flow, input, shadow alignment, tracing and transitions.
- whale.js renders the current procedural meshes. ocean.js paints the background.
- music.js provides synthesized audio. paths.js solves the constellation routes.
- duet.mjs contains pure clock mechanics. echo.js renders the three duet rounds.
- shell.html, build.cjs and check.cjs supply interface, offline bundling and browser checks.
- No Tripo assets have been integrated. Record genuine Studio links and dated evidence when available.
