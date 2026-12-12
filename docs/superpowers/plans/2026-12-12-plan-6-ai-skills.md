# Plan 6: AI skill names and weapon skills — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Skills earned with a weapon feel like that weapon (12 signature moves, 2 per weapon kind, with weapon affinity), and every newly gained skill can be named by Claude from a counts-only play summary, in the player's language.

**Architecture:**
- Rules stay in `src/core`: six weapon tags (`sword`, `dagger`, `axe`, `spear`, `hammer`, `bow`) grow from a new `WeaponHit` event; the generator picks a signature action for the tag. A `tally` of play counts (kills, parries, rolls, fish, ore, crafts, hits per weapon) is kept in the save for the AI summary. `nameSkill(skillId, naming)` validates and renames.
- Skill identity becomes the recipe (`skillName(action, element, modifier)`) for generated skills, so an AI name never breaks empowering or level-up offers.
- Cast maths stays pure in `src/game/skillCast.ts` (shapes, affinity +30%, impact feel, blink point, projectile look). `ArenaScene` turns plans into effects.
- All `window.claude` access stays in `src/platform/claude.ts` (`connectAi()` adds the `sample` capability). `src/game/aiSkills.ts` builds the summary and prompt, validates the reply and queues one request at a time with an 8 s limit; it is tested with fakes.

**Tech stack:** TypeScript, Phaser 3.90, Vitest, Playwright (Edge). Design: `docs/superpowers/specs/2026-12-12-gear-weapons-login-ai-design.md`, section 4, widened by the user's request of 12 Dec 2026 (one tag per weapon, two signature moves each, weapon affinity, quality pass, weapon-led prompt, weapon icons in the skill list).

## Decisions

- Tags are the plain weapon kinds (no clash with the existing nine tags). One `WeaponHit { weapon }` per weapon attack that hit something (each `strike()` call that hit), worth 1 point. Thresholds stay 100 / 300 / 700.
- Save version 3 → 4: migration adds the six tags at 0 to `tags` and `thresholdsHit` (same pattern as `MIGRATIONS[2]`). `tally?`, `Skill.description?`, `Skill.why?` are optional.
- Level-up offers (`skillOffers`) keep their five classic actions; signature moves come from weapon tags.
- Unique skills keep their hand-written names: only `source: 'generated'` skills are sent for naming.
- Naming checks (core and game layer share `namingProblem`): trimmed, 1–24 code points for the name, 1–90 for description and why, no control/format characters, no `< > { } [ ] \` and backslash, name unique among owned skills (case-insensitive). A skill is named at most once.
- AI setting `ascent.ai` in localStorage (`'off'` turns it off; default on). The toggle shows in the System panel only when the page can ask Claude. `not_granted` turns AI off for the visit; `rate_limited` skips the skill and pauses requests for 60 s; any other failure or more than 8 s keeps the built-in name silently.
- Weapon affinity: a signature skill cast with its weapon kind equipped does +30% damage. With another weapon it works at normal power; projectiles follow the held weapon (arrows only with a bow, knives only with a dagger, a thrown axe only with an axe, else magic bolts). The hotkey slot shows a small gold dot on a match.
- Elements: Frost slows (existing) with an icy tint; Stone adds knockback (+8 px, on top of the existing damage bonus); Tide pushes (existing knockback) and draws a wave ring; Shadow keeps its unaware bonus. Hit-stop and shake scale with damage (`impactFeel`).

## File map

| File | Change |
|---|---|
| `src/core/types.ts` | weapon tags in `TAGS`; 12 actions in `SkillAction`; `Skill.description?/why?`; `GameState.tally?` |
| `src/core/events.ts` | `WeaponHit` |
| `src/core/tally.ts` (new) | `tallyKey(event)` |
| `src/core/skills/naming.ts` (new) | `Naming`, `namingProblem`, limits |
| `src/core/skills/generator.ts` | recipe identity for generated skills |
| `src/core/GameCore.ts` | tally, `nameSkill`, recipe identity in `skillOffers` |
| `src/core/notices.ts` | `skillNamed` notice |
| `src/core/save.ts`, `state.ts` | v4 + migration; validate new fields |
| `src/data/skillParts.ts` | parts for six tags, `ACTION_STATS`, `SKILL_WEAPON` |
| `src/data/tagRules.ts` | `WeaponHit` → its weapon tag |
| `src/game/skillCast.ts` | 12 shapes, affinity, `impactFeel`, `behindPoint`, `shotLook`, `pullStep` |
| `src/audio/sounds.ts` | 12 skill sounds |
| `src/platform/claude.ts` | `connectAi()` |
| `src/game/aiSkills.ts` (new) | summary, prompt, `parseNaming`, `SkillNamer`, AI setting |
| `src/game/session.ts` | `Session.onSkillGained` hook |
| `src/scenes/startGame.ts` | wire the namer |
| `src/scenes/weaponAttacks.ts` | send `WeaponHit` |
| `src/scenes/ArenaScene.ts` | cast the 12 moves; affinity flag on hotkeys |
| `src/scenes/UIScene.ts` | AI toggle, weapon icon + hover/tap description in skills list, affinity dot, choice-card icons |
| `src/game/noticeText.ts`, `src/i18n/*`, `src/i18n/refusals.ts` | new text (en / zh / ja) |
| `e2e/ai.spec.ts` (new) | rename with a fake host; slow / rejecting fake keeps the name; a weapon skill casts |
| `README.md` | AI skills section (ASCII) |

## Tasks

### Task 1: Weapon tags, signature actions, tally, save v4

- [ ] Tests first (`tests/data/tagRules.test.ts`, `tests/core/weaponSkills.test.ts`, `tests/core/save.test.ts`):
  - `tagGains({ type: 'WeaponHit', weapon: 'hammer' })` → `{ hammer: 1 }`.
  - 100 sword hits through `GameCore.handle` unlock one skill whose action is `Dash Strike` or `Blade Storm`; `tally['hits.sword']` is 100.
  - A renamed generated skill is still empowered (not duplicated) when its recipe comes up again; `skillOffers` still treats it as owned.
  - A version 3 save loads with the six tags at 0; a `tally` with a negative count is rejected.
- [ ] Implement:

```ts
// types.ts
export const TAGS = ['stealth', 'aggression', 'evasion', 'precision', 'endurance', 'patience', 'water', 'earth', 'guard',
  'sword', 'dagger', 'axe', 'spear', 'hammer', 'bow'] as const;
export type SkillAction = 'Strike' | 'Dash' | 'Burst' | 'Aura' | 'Trap'
  | 'Dash Strike' | 'Blade Storm' | 'Shadow Step' | 'Fan of Knives' | 'Whirlwind' | 'Cleaver Throw'
  | 'Lance' | 'Impale' | 'Quake' | 'Meteor Leap' | 'Volley' | 'Rain of Arrows';
// tally.ts
export function tallyKey(e: TrackedEvent): string | null // 'kills' | 'parries' | 'blocks' | 'rolls' | 'fish' | 'ore' | 'crafts' | `hits.${kind}`
// save.ts
3: (s) => withTags(s, ['sword', 'dagger', 'axe', 'spear', 'hammer', 'bow'])
```

- [ ] `npm test`, `npx tsc --noEmit`; commit `feat(core): weapon tags, signature skill actions and play tally`.

### Task 2: `nameSkill`

- [ ] Tests (`tests/core/naming.test.ts`): accepts a good naming and returns a `skillNamed` notice; trims nothing silently (untrimmed is refused); refuses too long, control characters, `<b>`, a duplicate name, a unique skill, an unknown id and a second naming.
- [ ] Implement `namingProblem(n, skills, skillId): string | null` and `GameCore.nameSkill(skillId, n): Result`. Refusals: `Unknown skill.` (exists), `That skill name is not allowed.`, `That skill keeps its name.` with REFUSALS patterns and en / zh / ja keys. Notice text `n.skillNamed`: "The System names your skill: {name}."
- [ ] Commit `feat(core): name a skill`.

### Task 3: Cast plans for the 12 moves, affinity, impact, sounds

- [ ] Tests (`tests/game/skillCast.test.ts`): each new action maps to its own shape; affinity raises damage by 30%; level raises power; Lingering doubles field duration and raises stun; Stone adds knockback; `impactFeel` grows with damage and is capped; `behindPoint` lands on the far side of the target; `shotLook('Volley', 'bow')` is an arrow and `shotLook('Volley', 'sword')` a bolt; `pullStep` moves toward the centre without overshooting. Sounds test: 12 new ids render short and audible.
- [ ] Commit `feat(game): cast plans and sounds for weapon skills`.

### Task 4: AI bridge and namer

- [ ] Tests (`tests/game/aiSkills.test.ts`) with fakes: summary holds counts only and the top weapon by share of hits; the prompt names the language, the weapon style, action and element and the JSON format; `parseNaming` trims and rejects bad shapes; `SkillNamer` applies a good reply, ignores a slow (> 8 s, fake timers) or rejecting reply, turns off after `not_granted`, pauses after `rate_limited`, skips when the setting is off or there is no AI; AI setting read/write.
- [ ] `connectAi(timeoutMs)` in `claude.ts`: waits up to 2 s for the host, `use('sample')` raced with a time limit; returns `{ json(input, signal) }` calling `sample.json(input, { signal, modelTier: 'quick' })`, or null.
- [ ] Commit `feat(game): ask Claude to name new skills`.

### Task 5: Wiring and UI

- [ ] `weaponAttacks.strike()` sends `WeaponHit` once per call that hit. `Session.onSkillGained` static hook called from `watch()` for generated `skillUnlocked` notices. `startGame` creates one `SkillNamer`.
- [ ] UIScene: AI toggle (when available); skill rows show the weapon icon of signature skills, and hover or tap shows description and why (or the built-in move text); hotkey slots show a gold dot on weapon match; choice-card icons for the new actions.
- [ ] Commit `feat(ui): AI toggle, weapon icons and skill details`.

### Task 6: The 12 moves in ArenaScene

- [ ] Dash Strike, Blade Storm, Shadow Step, Fan of Knives, Whirlwind, Cleaver Throw, Lance, Impale, Quake, Meteor Leap, Volley, Rain of Arrows: each with telegraph/impact tinted by element, its sound, hit-stop/shake from `impactFeel`, and skill projectiles that do not count as weapon hits.
- [ ] Commit `feat(game): cast the weapon skills`.

### Task 7: e2e and README

- [ ] `e2e/ai.spec.ts`: fake `window.claude` (`user`/`db` null; `sample` with `.json`). 100 sword hits → the new skill is renamed to the fake reply; a rejecting fake and a never-resolving fake keep the built-in name (checked after 9 s); pressing 1 casts the weapon skill (cooldown starts).
- [ ] README AI skills section. `npm test`, `npx tsc --noEmit`, `npm run e2e` three times. Commit `test(game): AI names and weapon skill in the browser` and `docs(game): AI skills`.
