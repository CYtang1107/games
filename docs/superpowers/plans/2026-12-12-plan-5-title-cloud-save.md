# Plan 5: Title screen and cloud save — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A title screen (the "login page") that greets a signed-in Claude user by name and keeps their progress in their private Claude storage, so it follows them across devices. Anyone else plays exactly as today, with browser saves.

**Architecture:**
- The cloud is only a mirror of the existing browser save. The game keeps reading and writing the `SaveStore` (localStorage) as now.
- A small sync layer uploads a bundle of the save keys after writes, and on start compares the cloud bundle with the browser's to decide which to use.
- All of it sits behind an interface (`CloudDoc`), so the logic is unit-tested with fakes. The only code that touches `window.claude` is `src/platform/claude.ts`.

**Tech stack:** TypeScript, Phaser 3.90, Vitest, Playwright (Edge). The design is in `docs/superpowers/specs/2026-12-12-gear-weapons-login-ai-design.md`, section 3. This plan refines it as described in the notes below.

---

## How the page reaches Claude (read first)

The game is published as a claude.ai artifact.
- The host gives the page `window.claude` with one method, `use(name)`.
- `await window.claude.use('user')` and `await window.claude.use('db')` resolve a namespace, or **null** when unavailable: not on claude.ai, signed out, or not granted. A `null` can take 60+ s to arrive.
- `window.claude` may not exist at all (local dev, e2e, any other host).
- Never assign to these namespaces; just call them.

What we use (the artifact will declare `capabilities: { user: { scopes: ['profile'] }, db: {} }`; I do that, not you):

```ts
const user = await claude.use('user');        // or null
const me = await user.me();                   // never rejects: { id: string|null, name: string ('' if unknown), ... }
const db = await claude.use('db');            // or null
const ref = db.doc(`data/users/${me.id}/save`);  // 4 segments = a document; private to this player
const snap = await ref.get();                 // { exists: boolean, data(): object|undefined, metadata: { fromCache } }
await ref.set(body);                          // full replace; body a plain JSON object ≤ 256 KiB
```

**Errors** reject with `{ code, message }`:
- `invalid_argument`: no write permission (for example a view-only visitor) or a bad body. Stop trying for this visit.
- `unavailable`: retry once later.
- `resource_exhausted` or `quota_exceeded`: stop for this visit.
- `revoked`, `not_granted`, `capability_disabled`: stop for this visit.

**Other rules**
- One write at a time to the document, and only when the content changed.
- `snap.metadata.fromCache === true` is not proof of what is stored. Wait for a `get()` result with `fromCache: false`. If only cached data arrives within the time limit, treat the cloud as unknown and don't overwrite it.

## Ground rules

- Work in `game/`. Commands: `npm test`, `npx tsc --noEmit`, `npm run e2e`.
  - **Never** run `npx playwright install`.
- Keep each file's line endings (CRLF or LF). `game/README.md` is cp1252, so add ASCII only. There is no `@types/node`, so tests import no `node:*`.
- Don't commit `.claude/`, `.impeccable/` or `game-gear-mockup.png`. Don't touch the Flask app.
- End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Every new user-visible string needs en, zh and ja (the coverage tests enforce this).
- Text style follows `BootScene` and `UIScene`: `px()`, `measureString()`, `textRes()`. The canvas is 480×270, pixel art.
- Keep the dev hook `globalThis.ascentGame` working.

---

### Task 1: The cloud bundle and the sync decision (pure)

**Files:**
- Create: `src/platform/cloudBundle.ts`
- Test: `tests/platform/cloudBundle.test.ts`

The bundle is what goes to the cloud. It is built from and written back to the `SaveStore`:

```ts
export interface CloudBundle {
  v: 1;
  save: string;             // the latest save text (exportSave of the state), as stored in the save slot SAVE_KEYS.latest points at
  dayClock: string | null;  // store value of DAY_CLOCK_KEY
  gateRun: string | null;   // store value of GATE_RUN_KEY
  savedAt: number;          // ms since epoch, when this bundle was made
  summary: { level: number; rank: string; day: number };
}
```

Functions (pure, unit-tested):

- **`bundleFromStore(store, now)`** returns `CloudBundle | null`.
  - It returns null when there is no save.
  - It reads the latest slot the same way `loadSave` picks it: `SAVE_KEYS.latest`, then a, then b.
  - The summary comes from `JSON.parse(save)`, guarded. If parsing fails, the summary is `{ level: 0, rank: '?', day: 0 }`.
- **`writeBundleToStore(store, b)`** puts `b.save` through `writeSave`-compatible keys, so `loadSave` reads it next.
  - Simplest: `store.setItem(SAVE_KEYS.a, b.save); store.setItem(SAVE_KEYS.latest, SAVE_KEYS.a)`.
  - It also sets `DAY_CLOCK_KEY` and `GATE_RUN_KEY` when they aren't null.
  - Check `src/core/save.ts` and `src/game/session.ts` for the exact key constants and import them; never retype the strings.
- **`hashText(s)`**: FNV-1a 32-bit as 8 hex characters. It records which save was last synced.
- **`isBundle(x)`**: validates the shape of something read from the cloud. Wrong shape means treat it as no cloud save.
- **`decide(local, cloud, lastSyncedHash)`** returns a `Decision`:

```ts
export type Decision =
  | { kind: 'new' }                         // neither exists
  | { kind: 'useLocal'; upload: boolean }   // keep the browser save (upload it if the cloud lacks it or is older)
  | { kind: 'useCloud' }                    // copy the cloud bundle into the browser, then load
  | { kind: 'ask'; local: CloudBundle; cloud: CloudBundle }; // both changed since the last sync: the player picks
```

`decide` works from `lh = hashText(local.save)`, `ch = hashText(cloud.save)` and `last` (the stored hash):

| Local | Cloud | Hashes | Decision |
|---|---|---|---|
| none | none | — | `new` |
| exists | none | — | `useLocal`, upload true |
| none | exists | — | `useCloud` |
| exists | exists | `lh === ch` | `useLocal`, upload false |
| exists | exists | `ch === last`, `lh !== last` (only local changed) | `useLocal`, upload true |
| exists | exists | `lh === last`, `ch !== last` (only cloud changed) | `useCloud` |
| exists | exists | anything else (both changed, or no `last`) | `ask` |

- [ ] **Step 1:** Write tests for every row above, plus `bundleFromStore` and `writeBundleToStore` round-trip through `memoryStore()` and `loadSave`. Also test `isBundle` rejecting junk. Run them; they must fail.
- [ ] **Step 2:** Implement, run them and commit: "feat(platform): cloud save bundle and sync decision".

### Task 2: The Claude bridge and the cloud saver

**Files:**
- Create: `src/platform/claude.ts`
- Create: `src/platform/cloudSave.ts`
- Test: `tests/platform/cloudSave.test.ts`

**`claude.ts`** (the only file that touches `window.claude`):

```ts
export interface CloudDoc {
  /** Resolves the stored body, null when there is none; rejects { code } on failure or 'stale' when only cache answered. */
  read(): Promise<unknown | null>;
  write(body: object): Promise<void>;
}
export interface Account { name: string; doc: CloudDoc }

/** The signed-in player and their private save document, or null (offline, signed out, not allowed). Never rejects. */
export async function connectAccount(timeoutMs = 10_000): Promise<Account | null>;
```

**`connectAccount`**
- Wait up to 2 s for `window.claude?.use` to appear (poll every 100 ms).
- Then race `Promise.all([use('user'), use('db')])` against `timeoutMs`.
- If either namespace is null, or `(await user.me()).id` is null, it returns null.
- `read()` calls `doc.get()`:
  - `!snap.exists && snap.metadata.fromCache` rejects `{ code: 'stale' }`;
  - `!snap.exists` resolves null;
  - otherwise it resolves `snap.data()`.
- `write` calls `doc.set(body)`.
- Wrap every call in try/catch so `connectAccount` itself never rejects.

**`cloudSave.ts`** holds `class CloudSaver`:

```ts
constructor(doc: CloudDoc, store: SaveStore, opts?: { throttleMs?: number; now?: () => number; onFail?: (code: string) => void })
markDirty(): void          // called after any save write; schedules an upload at most every throttleMs (default 30_000)
flush(): Promise<void>     // upload now if dirty (pagehide / hidden tab); never two writes at once: if one is in flight, flush after it
```

How uploads work:
- An upload builds `bundleFromStore(store, now())`.
- It skips when the bundle's save hash equals the last uploaded hash (no change), or when `JSON.stringify(bundle).length > 250_000` (call `onFail('too_large')` once).
- On success, it stores `hashText(save)` in store key `ascent.cloud.synced` (export the constant `CLOUD_SYNCED_KEY`).

On failure:
- `unavailable`: retry once after 5 s, then give up until the next `markDirty`.
- `invalid_argument`, `resource_exhausted`, `quota_exceeded`, `revoked`, `not_granted`, `capability_disabled` or an unknown code: disable the saver for this visit and call `onFail(code)` once.

Use injected timers through `setTimeout` so tests can use `vi.useFakeTimers()`.

- [ ] **Step 1: Tests with a fake `CloudDoc`** (records writes, can be told to reject), covering:
  - throttling (two `markDirty` calls 1 s apart produce one write after 30 s);
  - `flush` writing at once;
  - no write when unchanged;
  - no overlapping writes;
  - retry once on `unavailable`;
  - disabling on `invalid_argument` with `onFail` called once;
  - `CLOUD_SYNCED_KEY` updated after success.
- [ ] **Step 2:** Implement, run and commit: "feat(platform): Claude account bridge and throttled cloud saver".

`connectAccount` touches the browser, so it isn't unit-tested. Its e2e test is in Task 5.

### Task 3: Hook the saver into the session's store

**Files:**
- Modify: `src/game/storage.ts` (or a new `src/platform/watchedStore.ts`)
- Modify: `src/scenes/BootScene.ts`

- [ ] **Step 1: The watched store.** `watchStore(store, onWrite)` returns a `SaveStore` whose `setItem` calls through, then calls `onWrite(key)`. It fires only for the save slots, `DAY_CLOCK_KEY` and `GATE_RUN_KEY`, never for settings such as `ascent.lang`, `ascent.audio` or `ascent.zoom`, or for `CLOUD_SYNCED_KEY` itself. Unit-test it.
- [ ] **Step 2: Boot.** BootScene keeps loading art, language and audio. Instead of creating the session and starting the world, it starts the new `'title'` scene and passes `{ store, persistent, seed }`. The session is created in the title scene (Task 4). Move `begin()`'s body (`setSession`, pagehide and visibility handlers, starting world and ui) into a shared helper, e.g. `src/scenes/startGame.ts` `startGame(scene, session, persistent, saver)`.
  - The pagehide and hidden handlers call `session().save()` and then `saver?.flush()`.
  - Register the title scene in `src/main.ts` after `BootScene`.
- [ ] **Step 3:** Commit: "feat(game): saves can be watched; boot goes to a title scene".

### Task 4: The title scene

**Files:**
- Create: `src/scenes/TitleScene.ts`
- Modify: `src/main.ts`, `src/i18n/en.ts`, `zh.ts`, `ja.ts`

Layout on the 480×270 canvas. Make it look like a game title, not a form:

**Background**
- The home village map drawn once behind a dark overlay is ideal; reuse whatever the world scene uses to paint tiles if it is easy (`mapPainter`).
- Otherwise use a dark gradient with stars and the pixel hero (`DUNGEON.player`) at ×4 in the lower middle, with a gentle bob.

**Text and buttons**
- **Title:** "ASCENT" at y about 50, large (px 28), gold `#ffd060` with a dark shadow. Under it, `t('title.tagline')`: "Every skill is earned by how you play."
- **Account line** at y 112, one of:
  - while checking: `t('title.checking')`, "Checking your Claude account...", with animated dots;
  - signed in: `t('title.signedIn', { name })`, "Signed in as {name}", and under it `t('title.cloudOn')`, "Progress saves to your Claude account";
  - signed in with no name: `t('title.signedInNoName')`, "Signed in with Claude";
  - offline: `t('title.offline')`, "Playing offline: progress saves in this browser".

  Set the name only as plain text (no markup); Phaser text is fine.
- **Buttons**, centred, starting at y 160, 18 px apart. Keyboard: up/down to select, Enter or Space to press; mouse and touch too.
  - `t('title.continue')` "Continue": only when a save exists. It shows a small summary to the right, "Lv {level} · Rank {rank} · Day {day}" (`t('title.summary', …)`).
  - `t('title.newGame')` "New game". When a save exists it asks first, in-scene: `t('title.confirmNew')` "Start a new hero? Your current hero will be replaced." with `t('title.yes')` / `t('title.no')`. When signed in, the new game's first save goes to the cloud too.
  - `t('ui.language', { name })` (existing key): cycles the language and redraws the title.
  - While checking, the buttons show but are greyed out. After 3 s a `t('title.playOffline')` "Play offline" button appears that skips the check. If the account answers later, ignore it for this visit.

**Flow in `create(data)`**
1. Start `connectAccount()` and show the checking line.
2. When it resolves:
   - **Offline (null):**
     - Continue loads as today: `Session.boot(store, seed)`. If `boot.kind === 'choice'`, show today's broken-save message and New game. Move that code from BootScene into a helper both can use.
     - New game is `Session.fresh`.
     - There is no saver.
   - **Signed in:**
     1. Read the cloud: `account.doc.read()`. A rejection or `'stale'` means "cloud unknown": play with the browser save, create the saver anyway (`markDirty` only after the player's own saves) and show `t('note.cloudUnknown')` "Couldn't reach your cloud save; playing the save in this browser." **Never overwrite an unknown cloud with an upload in the first 60 s of play.** Simplest: in this case the saver starts disabled until a later successful `read()`. Retry `read()` once after 30 s; if it then answers, run the decision again, and if it says `ask`, show the choice at the next safe moment, or keep it simple and show `note.cloudLater` "Cloud save found; reload to choose which save to keep." Use the simplest correct option and note what you did.
     2. Validate with `isBundle`; an invalid body counts as none.
     3. `decide(bundleFromStore(store, now), cloudBundle, store.getItem(CLOUD_SYNCED_KEY))`:
        - `new`: buttons as offline, but with a saver.
        - `useLocal`: Continue loads the local save; when `upload` is true, flush once after start.
        - `useCloud`: `writeBundleToStore(store, cloud)`, set `CLOUD_SYNCED_KEY` to the cloud hash, then the Continue summary shows the cloud bundle's summary.
        - `ask`: a choice panel in the scene:
          - `t('title.pickHeader')` "Your cloud save and this browser's save are different. Which one do you want to keep?";
          - two cards side by side: `t('title.pickCloud')` "Cloud save" and `t('title.pickLocal')` "This browser". Each shows "Lv · Rank · Day" and `t('title.savedAgo', { when })`, where `when` is a short relative time such as "5 min ago", "3 h ago" or "2 days ago" (write a pure, tested `relTime(ms)` helper with i18n keys `time.min`, `time.hour`, `time.day`, `time.now`);
          - picking cloud writes it to the store; picking local keeps it and uploads it;
          - the other save is overwritten. Say so on the panel: `t('title.pickWarn')` "The other one will be replaced."
3. Start the game with `startGame(...)` and a `CloudSaver` built with:
   - `doc: account.doc`;
   - `store` (the raw store);
   - `onFail: code => session().note(t(code === 'invalid_argument' ? 'note.cloudNoAccess' : 'note.cloudFailed'))`. The texts:
     - `note.cloudNoAccess`: "Cloud save isn't available for you on this page; saving in this browser."
     - `note.cloudFailed`: "Cloud save failed; your progress is saved in this browser."

   Wire `watchStore(store, () => saver.markDirty())` into the store the Session uses, so every autosave or event save schedules an upload.
4. Signed-in players also get `t('note.cloudOn')` "Cloud save on." once at start.

Other details:
- The System panel's Save data area shows one line: `t('sys.cloudOn')` "Cloud save: on" or `t('sys.cloudOff')` "Cloud save: off (browser only)". Keep the session flag simple, e.g. a `cloud: boolean` on Session or a module-level getter in `cloudSave.ts`.
- Restarting via import (`restart.ts`) and death respawn must keep working, and imports should mark the saver dirty. They write via `writeSave` into the same store, so the watcher handles it; check this.

- [ ] **Step 1:** `relTime` with tests. Commit.
- [ ] **Step 2:** The TitleScene offline path (buttons, confirm, language, broken-save message) and the `startGame` helper. Run e2e and update the specs (Task 5 step 1) so they pass. Commit: "feat(game): title screen with Continue, New game and Language".
- [ ] **Step 3:** The signed-in path: account line, decision, choice panel, saver wiring, notes and System panel line. Commit: "feat(game): sign in with Claude and keep progress in the cloud".

### Task 5: Tests in the browser

**Files:**
- Modify: every spec in `e2e/` (`smoke`, `market`, `depths`, `choice`)
- Create: `e2e/cloud.spec.ts`

- [ ] **Step 1: Update the existing specs.** Every spec now lands on the title first. Add a shared helper `e2e/start.ts` with `startGame(page)`:
  1. Wait for the title scene to be active (`ascentGame.scene.isActive('title')`).
  2. Wait until its buttons are enabled. With no `window.claude` the check ends quickly: `connectAccount` gives up after 2 s of no `window.claude`.
  3. Press Enter, holding the key 120 ms the way the smoke test's `tapKey` does.
  4. Wait for `world` (or `dungeon`) to be active.

  Use it everywhere a spec used to wait for the world after `goto`. Reloads in specs, such as smoke's "reload back into the gate", also land on the title, so call `startGame` again there.
- [ ] **Step 2: `cloud.spec.ts`.** Fake the Claude host with `page.addInitScript`: define `window.claude = { use }`.
  - `use('user')` resolves `{ me: async () => ({ id: 'u_test', name: 'Test Player', ... }) }`.
  - `use('db')` resolves a fake whose `doc(path)` stores bodies in a `window.__cloud` map and records paths. It needs `get` (resolving `{ exists, data: () => body, metadata: { fromCache: false } }`) and `set`.

  Scenarios:
  - **(a) First visit, signed in:** the title shows "Signed in as Test Player". New game, play briefly, then force a save (`session().save()` via the dev hook) and `flush` (call the pagehide handler or expose `saver.flush` on the dev hook). Assert that `window.__cloud['data/users/u_test/save']` exists, `isBundle`-shaped, `summary.level >= 1`.
  - **(b) Cloud only:** clear localStorage, pre-seed `__cloud` with a bundle (make it by exporting a fresh state with level 7; build the state through the dev hook in a first page, or hand-write a minimal valid save from a fixture via `memoryStore` and `Session.fresh` in node is not possible; simplest: run scenario (a), read the bundle, then `localStorage.clear()` and reload). Continue's summary shows the cloud's level, and after Continue the game's level equals it.
  - **(c) Both changed:** seed the cloud and localStorage with different saves and no `ascent.cloud.synced` key. The choice panel appears; pick This browser; the cloud now holds the browser's save.
  - **(d) Offline:** no `window.claude` at all. The title shows "Playing offline" and Continue works.
- [ ] **Step 3:** Run all e2e specs 3 times; all must pass. Commit: "test(game): title screen and cloud save in the browser".

### Task 6: README

- [ ] Add an ASCII section: the title screen, cloud save on claude.ai (private to each player, mirrored to the browser save, the choice when they differ), and offline behaviour. Commit: "docs(game): title screen and cloud save".

### Final checks

`npm test` all pass, `npx tsc --noEmit` clean, `npm run e2e` three times all pass.

---

## Notes and refinements to the design

- **Save path:** the document is `data/users/<id>/save`. The design said `saves/main`, but `data/users/<id>/saves/main` is 5 segments, which is a collection, not a document.
- **Browser save stays:** it remains the working copy. The cloud mirrors it, and only the decision at start copies the cloud into the browser.
- **Choice panel:** shown only when both saves changed since the last sync, not on every difference. Moving between devices normally picks the right one by itself.
- **Name:** shown only to the player, never stored.
