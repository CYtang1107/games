# Whalefall | Chapter Zero production plan

**Goal** Give players a three to five minute story they can retell in one sentence. A mechanical whale sings a path through the ice to reach her calf. Target Puzzle & Strategy.

**Status** December prototype. Studio credits and model evidence pending. The registration and application status must be confirmed by the entrant. No final submission has been made here.

## What exists before January

- Git history begins with the shadow study at 8262eba and the three constellation crossings at 15a23aa. The current December build adds a separate Echo Duet experiment. The meshes are original Three.js geometry. Codex assisted with code, art, writing and tests.
- Preserve these as disclosed starting materials. The jam version should have a new standalone level. Only label work as new when its actual dates support that claim. Maintain an accurate record of human contributions, AI tools, third-party code and model provenance.
- Keep Echo Duet available for playtests. Include it in the competition story only if first-time players understand the call interaction and the chapter stays concise.

## Shared work queue

| ID | Owner | Work | Acceptance |
| --- | --- | --- | --- |
| W01 | Codex | Echo Duet prototype | Done. Three rounds, hints, undo, replay, sound and keyboard controls. |
| W02 | Claude | Independent first-play review | Ready. Deliver REVIEW.md with observed issues and reproducible steps. Read CLAUDE.md first. |
| W03 | Codex | Resolve highest impact review findings | Pending W02. Add regression tests for the two most consequential issues. |
| W04 | Entrant | Obtain Studio assets and evidence | Pending credits. Export the mother and calf as textured GLBs, save model links, original prompts and screenshots. |
| W05 | Codex | Prepare local model import and validate orientation | After W04. Bundle for offline play, normalize scale, preserve fin and tail silhouette. Compare load time and frame pacing with the procedural version. |
| W06 | Claude | Design the new crossing | After W02. Propose three two-shadow poses and an alternate accessibility cue in CROSSING.md. Include initial angles, player actions and ambiguity risks. |
| W07 | Codex | Implement the January standalone level | After W05 and W06. Derive targets from real mesh projections, verify the overlap and reward the player with a visible opening in the ice. |
| W08 | Both | Playtest and tune | Claude reviews, Codex fixes. Run the test matrix below. Record real player feedback separately from automation. |
| W09 | Codex and entrant | Package and submit | Codex prepares the build and media. Entrant confirms rights, posts development evidence, registers and submits via Tripo, then completes assigned peer reviews. |

## Proposed January schedule in Singapore time

**January 1–7** Build the new crossing. In the first ten seconds show the calf behind an ice arch. A single drag moves the mother’s shadow. The player places it to cover the first break in the arch, then locks it and turns the calf. Where the silhouettes meet, the ice lights up. Make the overlap legible without sound or color.

**January 8–14** Give each whale a musical phrase. Make the final route play those phrases together. Keep the reunion visible long enough to understand who answered. Provide a replay button. If the models are delayed, keep testing with procedural geometry and keep the Tripo requirement open.

**January 15–21** Observe five new players without coaching. Record time to first useful input, first success, completion time, hints, stuck points, and what they think happened. Ask what they would want to see next. Aim for four out of five to finish unaided and a median of three to five minutes. These are internal targets, not results.

**January 22–28** Freeze mechanics. Capture actual gameplay under 100 MB and create a separate 30–90 second future chapter trailer. Clearly label concept footage. Prepare a cover, short pitch, controls, target audience, dated public development links, Studio evidence and credits. Test the ZIP after extraction without network access.

**January 29–31** Target upload on January 29. Verify the uploaded game and media in the event portal before January 31 at 23:59 UTC+8. Check the current rules and assigned review obligations on the official pages.

## Verification

Run npm ci, npm test and npm run check from game/jam-lab. Use Edge with WebGL 2. Check mouse, keyboard, touch, muted sound, reduced motion, portrait, landscape, resize mid-puzzle and replay. Inspect screenshots in dist. Record any skipped checks. Verify that the application ZIP is kept separate from the final entry.

## Collaboration protocol

Use the dedicated Whalefall clone on jam/whalefall. Open the game/jam-lab folder in both tools. Check branch and local changes before editing. The initial Claude review owns only REVIEW.md. Use separate commits for changes from each assistant. Never stage unrelated edits or send credentials. Each handoff should list changed files, verification results, known issues and next owner.

[Official portal](https://studio.tripo3d.ai/event/gamejam-2027) · [Organizer rules](https://itch.io/jam/tripo-game-jam-chapter-zero)
