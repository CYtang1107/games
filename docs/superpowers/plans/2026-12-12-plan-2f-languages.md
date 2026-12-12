# Plan 2F: language switch (English, 简体中文, 日本語): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every menu and message the player reads can be shown in English, Simplified Chinese or Japanese. The game starts in the browser's language, and a System-panel button switches language at any time.

**Architecture:**
- A small module, `src/i18n/`, holds the language state and `t(key, params)`.
- There is one table per language. `en.ts` defines the keys, and the Chinese and Japanese tables are typed against them, so a missing key is a type error.
- The rules core (`src/core`) is **not** changed. It keeps writing English refusals, and `translateRefusal` maps them to keys through a pattern table.
- Names of monsters, gear, affixes and tomes, fish, ores and skills stay English.
- Spec: `docs/superpowers/specs/2026-12-12-languages-design.md`.

**Tech Stack:** TypeScript, Phaser 3.90, Vitest, Playwright. Playwright uses the installed Edge; never run `npx playwright install`.

**Rules for every task:**
- Work in `game/`.
- Files mix CRLF and LF line endings. Edit them with exact-string replacement that keeps each file's line endings.
- Never commit `.impeccable/` or `.claude/`. Do not push.
- `README.md` is cp1252: add ASCII only.
- New `.ts` files are UTF-8; Chinese and Japanese text goes only in `src/i18n/zh.ts` and `src/i18n/ja.ts`, plus `LANG_NAMES`.
- Commit messages end with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before each commit, run `npm test` and `npx tsc --noEmit`. From Task 2 on, also run `npm run e2e`.
- Tests that change the language must set it back to `'en'` in `afterEach`, because the language is module state.

---

### Task 1: The i18n module

**Files:**
- Create: `src/i18n/en.ts`, `src/i18n/zh.ts`, `src/i18n/ja.ts`, `src/i18n/index.ts`, `src/i18n/refusals.ts`
- Test: `tests/i18n/i18n.test.ts`

- [ ] **Step 1: Write the failing tests** (`tests/i18n/i18n.test.ts`).

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { detectLang, getLang, initLang, LANG_KEY, nextLang, px, setLang, t } from '../../src/i18n';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

afterEach(() => setLang('en', store()));

describe('detectLang', () => {
  it('takes the first browser language it knows', () => {
    expect(detectLang(['zh-CN', 'en'])).toBe('zh');
    expect(detectLang(['zh-TW'])).toBe('zh');
    expect(detectLang(['ja-JP'])).toBe('ja');
    expect(detectLang(['ms-MY', 'ja', 'en'])).toBe('ja');
    expect(detectLang(['en-GB', 'zh-CN'])).toBe('en');
    expect(detectLang(['fr', 'de'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });
});

describe('language state', () => {
  it('prefers a saved choice over the browser', () => {
    const s = store();
    s.m.set(LANG_KEY, 'ja');
    expect(initLang(s, ['zh-CN'])).toBe('ja');
    expect(getLang()).toBe('ja');
  });
  it('ignores a saved value it does not know', () => {
    const s = store();
    s.m.set(LANG_KEY, 'xx');
    expect(initLang(s, ['zh-CN'])).toBe('zh');
  });
  it('remembers a switch', () => {
    const s = store();
    setLang('zh', s);
    expect(s.m.get(LANG_KEY)).toBe('zh');
    expect(getLang()).toBe('zh');
  });
  it('cycles en, zh, ja', () => {
    expect(nextLang('en')).toBe('zh');
    expect(nextLang('zh')).toBe('ja');
    expect(nextLang('ja')).toBe('en');
  });
  it('makes Chinese and Japanese text one pixel larger', () => {
    expect(px(9)).toBe('9px');
    setLang('ja', store());
    expect(px(9)).toBe('10px');
  });
});

describe('t', () => {
  it('fills in placeholders', () => {
    expect(t('hud.day', { day: 3 })).toBe('Day 3');
    expect(t('hud.day', { day: 3 }, 'zh')).toBe('第3天');
  });
  it('leaves a placeholder with no value as it is', () => {
    expect(t('hud.day')).toBe('Day {day}');
  });
});
```

- [ ] **Step 2: Run the tests and check that they fail.**

Run `npx vitest run tests/i18n`.

- [ ] **Step 3: Implement.**

`src/i18n/en.ts` starts with the keys below. **Task 2 adds the rest.** Keep keys grouped and in this style.

```ts
/** English text, and the list of keys every language must have. {name} marks a value filled in by t(). */
export const en = {
  // HUD
  'hud.status': 'Lv {level}  Rank {rank}  HP {hp}/{maxHp}  {where}{points}',
  'hud.day': 'Day {day}',
  'hud.inGate': 'In a gate',
  'hud.points': '  +{n} points ({key})',
  'hud.clock': 'Day {day} · {time}',
  'log.system': '[SYSTEM] {line}',
} as const;

export type MsgKey = keyof typeof en;
```

`src/i18n/zh.ts`:

```ts
import type { MsgKey } from './en';

/** 简体中文. Names of monsters, gear, tomes, fish, ores and skills stay English. */
export const zh: Record<MsgKey, string> = {
  'hud.status': '等级 {level}  阶级 {rank}  生命 {hp}/{maxHp}  {where}{points}',
  'hud.day': '第{day}天',
  'hud.inGate': '传送门内',
  'hud.points': '  +{n} 属性点 ({key})',
  'hud.clock': '第{day}天 · {time}',
  'log.system': '[系统] {line}',
};
```

`src/i18n/ja.ts`:

```ts
import type { MsgKey } from './en';

/** 日本語. Names of monsters, gear, tomes, fish, ores and skills stay English. */
export const ja: Record<MsgKey, string> = {
  'hud.status': 'Lv {level}  ランク {rank}  HP {hp}/{maxHp}  {where}{points}',
  'hud.day': '{day}日目',
  'hud.inGate': 'ゲート内',
  'hud.points': '  +{n} ポイント ({key})',
  'hud.clock': '{day}日目 · {time}',
  'log.system': '[システム] {line}',
};
```

`src/i18n/index.ts`:

```ts
import { en, type MsgKey } from './en';
import { ja } from './ja';
import { zh } from './zh';

export type { MsgKey } from './en';
export type Lang = 'en' | 'zh' | 'ja';
export const LANGS: readonly Lang[] = ['en', 'zh', 'ja'];
/** Each language's own name, the same whatever language the game is in. */
export const LANG_NAMES: Record<Lang, string> = { en: 'English', zh: '简体中文', ja: '日本語' };
/** Kept in the browser, like zoom, not in the save. */
export const LANG_KEY = 'ascent.lang';
const HTML_LANG: Record<Lang, string> = { en: 'en', zh: 'zh-CN', ja: 'ja' };
const TABLES: Record<Lang, Record<MsgKey, string>> = { en, zh, ja };

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

let current: Lang = 'en';

/** The first browser language the game knows (Traditional Chinese counts as Chinese), else English. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const p = l.toLowerCase();
    if (p.startsWith('zh')) return 'zh';
    if (p.startsWith('ja')) return 'ja';
    if (p.startsWith('en')) return 'en';
  }
  return 'en';
}

/** At start: the player's saved choice, else the browser's language. */
export function initLang(store: Pick<Store, 'getItem'>, languages: readonly string[]): Lang {
  const saved = store.getItem(LANG_KEY);
  apply(LANGS.includes(saved as Lang) ? (saved as Lang) : detectLang(languages));
  return current;
}

export function setLang(lang: Lang, store: Pick<Store, 'setItem'>): void {
  apply(lang);
  try {
    store.setItem(LANG_KEY, lang);
  } catch {
    // Storage is full or blocked: the choice lasts until the page closes.
  }
}

export const getLang = (): Lang => current;
export const nextLang = (l: Lang): Lang => LANGS[(LANGS.indexOf(l) + 1) % LANGS.length]!;

function apply(lang: Lang): void {
  current = lang;
  // Lets the browser pick Japanese or Chinese glyph shapes for the canvas text.
  if (typeof document !== 'undefined') document.documentElement.lang = HTML_LANG[lang];
}

/** The text for `key`, with each {name} replaced from `params`. */
export function t(key: MsgKey, params: Record<string, string | number> = {}, lang: Lang = current): string {
  const s = TABLES[lang][key] ?? en[key];
  return s.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

export const hasKey = (key: string): key is MsgKey => key in en;

/** A font size: Chinese and Japanese one pixel larger, so they stay readable. */
export const px = (base: number): string => `${base + (current === 'en' ? 0 : 1)}px`;
```

`src/i18n/refusals.ts` starts empty here; Task 2 fills it.

```ts
import { en, type MsgKey } from './en';
import { getLang, t, type Lang } from './index';

/**
 * The rules core writes refusals in English. Each pattern turns one back into a key; named groups
 * become the key's {placeholders}. Anchored with ^ and $, so a pattern only matches its own message.
 */
export const REFUSALS: readonly (readonly [RegExp, MsgKey])[] = [];

/** A refusal in the current language, or the message unchanged if it is not a known refusal. */
export function translateRefusal(message: string, lang: Lang = getLang()): string {
  for (const [re, key] of REFUSALS) {
    const m = re.exec(message);
    if (m) return t(key, m.groups ?? {}, lang);
  }
  return message;
}

void en; // en is the source of the keys above
```

(Drop the `void en` line and the `en` import if your linter or tsc does not need them.)

- [ ] **Step 4: Run every check.** Run `npm test` and `npx tsc --noEmit`.

- [ ] **Step 5: Commit.** Message: `feat(game): i18n module with English, Chinese and Japanese tables`.

---

### Task 2: Move every visible English string into `en.ts`

The game must look **exactly** as before in English. Existing tests that check English text must keep passing unchanged.

**Files:**
- Modify: `src/i18n/en.ts`, `src/i18n/zh.ts`, `src/i18n/ja.ts`, `src/i18n/refusals.ts`, `src/i18n/index.ts`, `src/game/noticeText.ts`, `src/game/session.ts`, `src/game/saveDialog.ts`, `src/scenes/UIScene.ts`, `src/scenes/ArenaScene.ts`, `src/scenes/WorldScene.ts`, `src/scenes/DungeonScene.ts`, `src/scenes/BootScene.ts`, `src/scenes/restart.ts`
- Test: `tests/i18n/coverage.test.ts`

To keep tsc green during this task, every key you add to `en.ts` must also be added to `zh.ts` and `ja.ts`. In this task, put the **English text** in both as a placeholder; Task 3 translates them. Copy the English placeholders exactly, so the placeholder test below passes.

- [ ] **Step 1: Write the coverage tests** (`tests/i18n/coverage.test.ts`).

```ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DATA } from '../../src/data';
import { en } from '../../src/i18n/en';
import { hasKey, t } from '../../src/i18n';
import { REFUSALS, translateRefusal } from '../../src/i18n/refusals';

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? tsFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}

/** Every refusal the rules core can write, with each ${...} replaced by a sample value. */
export function coreRefusals(): string[] {
  const src = tsFiles('src/core').map((f) => readFileSync(f, 'utf8')).join('\n');
  const plain = [...src.matchAll(/fail\('((?:[^'\\]|\\.)+)'\)/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
  const templ = [...src.matchAll(/fail\(`([^`]+)`\)/g)].map((m) => m[1]!.replace(/\$\{[^}]+\}/g, 'X7'));
  const gc = readFileSync('src/core/GameCore.ts', 'utf8');
  const refuse = gc.slice(gc.indexOf('refuse('));
  const fromRefuse = [...refuse.matchAll(/return '([^']+\.)';/g)].map((m) => m[1]!);
  return [...new Set([...plain, ...templ, ...fromRefuse])];
}

describe('refusals', () => {
  const all = coreRefusals();
  it('finds the refusals in src/core', () => {
    expect(all.length).toBeGreaterThan(20);
  });
  it.each(all)('%s round-trips in English', (msg) => {
    expect(translateRefusal(msg, 'en')).toBe(msg);
  });
  it.each(all)('%s has a pattern', (msg) => {
    expect(REFUSALS.some(([re]) => re.test(msg))).toBe(true);
  });
});

describe('unique-skill hints', () => {
  it('every hint has a key with the same English text', () => {
    for (const u of DATA.uniqueSkills) {
      u.hints.forEach((h, i) => {
        const key = `hint.${u.id}.${i}`;
        expect(hasKey(key), key).toBe(true);
        if (hasKey(key)) expect(t(key, {}, 'en')).toBe(h);
      });
    }
  });
});

describe('English table', () => {
  it('has no empty text', () => {
    for (const [k, v] of Object.entries(en)) expect(v.length, k).toBeGreaterThan(0);
  });
});
```

The intent: every core refusal is matched by a pattern, and in English the pattern reproduces it exactly. Put `coreRefusals` in its own file, `tests/i18n/coreRefusals.ts`, so Task 3's test can import it too. If `DATA.uniqueSkills` or its `hints` field has another name, use the real names.

- [ ] **Step 2: Run the tests and check that they fail.**

- [ ] **Step 3: Fill `REFUSALS`, and add the `refuse.*` keys.**

`REFUSALS` needs one pattern per core refusal; this is the list today. Use `(?<name>.+?)` for every value, and anchor each pattern with `^` and `$`.

| Pattern (English) | Key |
|---|---|
| `No stat points to spend.` | `refuse.noPoints` |
| `Only two identical tomes (same affix and tier) can be combined.` | `refuse.combineSame` |
| `Pick two different tomes.` | `refuse.pickTwo` |
| `Save file has no version.` | `refuse.saveNoVersion` |
| `Save file is invalid.` | `refuse.saveInvalid` |
| `Save file is invalid: {detail}` | `refuse.saveInvalidDetail` |
| `Save file is missing required fields.` | `refuse.saveMissing` |
| `Save file is not valid JSON.` | `refuse.saveJson` |
| `That gear is not in your inventory.` | `refuse.noGear` |
| `That is not a shrine.` | `refuse.notShrine` |
| `That tome is not in your inventory.` | `refuse.noTome` |
| `Tier III is the highest tier.` | `refuse.maxTier` |
| `Unknown skill.` | `refuse.unknownSkill` |
| `You are already attuned to that shrine.` | `refuse.attuned` |
| `{affix} cannot be applied to {slot} gear.` | `refuse.wrongSlot` |
| `{gear} already has {affix} at tier {tier} or higher.` | `refuse.hasAffix` |
| `{gear} has no free affix slot.` | `refuse.noSlot` |
| `Hotkey slot must be between 0 and {max}.` | `refuse.hotkeySlot` |
| `Need {cost} Essence; you have {have}.` | `refuse.essence` |
| `Not enough {item}: need {need}, have {have}.` | `refuse.materials` |
| `Requires Smithing {level}.` | `refuse.smithing` |
| `Unknown affix {id}.` | `refuse.unknownAffix` |
| `Unknown gate {id}.` | `refuse.unknownGate` |
| `Unknown recipe {id}.` | `refuse.unknownRecipe` |
| `Unknown stat {id}.` | `refuse.unknownStat` |
| `Already inside a gate.` | `refuse.inGate` |
| `The gate boss is still alive.` | `refuse.bossAlive` |
| `Not inside a gate.` | `refuse.notInGate` |

Escape the regex specials (`.`, `(`, `)`, `?`). For example:

```ts
  [/^Need (?<cost>.+?) Essence; you have (?<have>.+?)\.$/, 'refuse.essence'],
  [/^Only two identical tomes \(same affix and tier\) can be combined\.$/, 'refuse.combineSame'],
```

If the coverage test finds a refusal that is not in this table, add a pattern and key for it.

- [ ] **Step 4: Add the helpers to `src/i18n/index.ts`.**

```ts
/** A shrine's name in the current language (shrines are places, so they are translated). */
export function shrineName(id: string, fallback: string): string {
  const key = `shrine.${id}`;
  return hasKey(key) ? t(key) : fallback;
}
```

Add keys `shrine.home:house` ('Home'), `shrine.home:riverside` ('Riverside') and `shrine.home:cave` ('Cave Mouth'). Copy the exact English names from `src/world/shrines.ts`.

- [ ] **Step 5: Replace the English in each file with `t()`.**

`import { t } from '../i18n'` (and `shrineName`, `px`, `translateRefusal` where needed). Each item below names one place:

- **`src/game/noticeText.ts`:**
  - Each `case` uses a key, for example `'n.levelUp': 'Level up! You are level {level}. +{points} stat points.'`, `'n.mastery': '{activity} mastery {level}.'`, `'n.gear'` with `'n.gearPending'`, `'n.gate'` and `'n.trialGate'`, and `'n.lootLost'`.
  - Activity names become `'act.combat'`, `'act.mining'`, `'act.fishing'` and `'act.smithing'`, holding the capitalised English (`'Combat'`…). Replace `cap(n.activity)` with `t(\`act.${n.activity}\` as MsgKey)`.
  - Rarity words become `'rarity.common'` … `'rarity.legendary'`, holding the English words as shown today (lower case).
  - `case 'hint'`: look up the unique skill by `n.uniqueId` and the index of `n.text` in its `hints`. Use `t(\`hint.${id}.${i}\`)` when `hasKey`, else `n.text`. Add all 10 hint keys with the exact English from `src/data/uniqueSkills.ts`.
  - `case 'warning'`: `return translateRefusal(n.message);`. Messages written with `s.note(t(...))` are already translated and pass through unchanged.
- **`src/scenes/UIScene.ts`:**
  - `[SYSTEM] ` becomes `t('log.system', { line })`.
  - The status line uses `t('hud.status', ...)` with `hud.day`, `hud.inGate` and `hud.points`. The clock uses `t('hud.clock', ...)`.
  - The `KEY_LINES` descriptions use keys `keys.move`, `keys.attack`, `keys.guard`, `keys.roll`, `keys.interact`, `keys.skills`, `keys.system`, `keys.map`, `keys.zoom` and `keys.hide`. The key names (WASD, LMB/Space…) stay as they are.
  - The map legend uses `map.you`, `map.gate`, `map.trial`, `map.anvil`, `map.shrine`, `map.shrineOff`, `map.ore`, `map.spent`, `map.portal`, `map.clearPortal` and `map.boss`.
  - `[ Close ]` becomes `ui.close`.
  - The death screen uses `death.title`, `death.by`, `death.fell`, `death.lootLost`, `death.wake`, `death.wakeUp`, `death.nearest`, `death.hintTouch` and `death.hintKeys`. Shrine choices use `shrineName(c.id, c.name)`.
  - In the System panel:
    - the header becomes `sys.header`, with `{level} {rank} {points}`;
    - stat names become `stat.str`, `stat.agi`, `stat.vit` and `stat.per`;
    - the masteries heading becomes `sys.mastery`, and mastery rows use the `act.*` names;
    - the skills area uses `sys.skills`, `sys.noSkills` and `sys.moreSkills`;
    - the gear area uses `sys.gear`, and gear rows show `t('rarity.' + g.rarity)`;
    - the materials line uses `sys.materials` and `sys.none`;
    - the tomes and essence line uses `sys.loot`, with `{tomes} {essence} {pity} {limit}`;
    - the save button becomes `sys.saveData`.
  - In the anvil panel, every tab label, heading, button word (`[Craft]`, `[Salvage +{n}]`, `[Apply]`, `[Combine two {tome}]`, `[Buy]`…), every "none" or "pick a tome" line, and the shop's rarity words.
  - Read the whole anvil code (`drawAnvil`, `drawCraft`, `drawTomes`, `drawShop`) and give every English phrase a key under `anvil.*`. Item, affix and tome names stay as they are.
  - The `importText` refusal `'Leave the gate before loading a save.'` becomes `save.leaveGate`.
- **Prompts:** `src/scenes/WorldScene.ts` and `src/scenes/DungeonScene.ts` use `prompt.bite`, `prompt.waiting`, `prompt.attune` (`{name}` via `shrineName`), `prompt.gate` and `prompt.trialGate` (`{rank}`), `prompt.fish`, `prompt.spent`, `prompt.mine`, `prompt.anvil`, `prompt.clear` and `prompt.home`.
- **Map titles:** `map.titleHome` (`{day}`), `map.titleGate` and `map.titleTrial` (`{rank}`), and `map.titleGateUnknown`.
- **Notes,** meaning every `s.note(...)` and `session().note(...)` in `src/scenes/*.ts`, `src/game/session.ts` and `src/scenes/restart.ts`:
  - each gets a `note.*` key;
  - the touch and keyboard welcome notes in `WorldScene` get separate keys;
  - the gate-entry note in `DungeonScene` gets `note.gateIntro` and `note.trialIntro` (`{rank}`);
  - the wake and attune notes use `shrineName`.
- **`src/scenes/BootScene.ts`:**
  - the `[SYSTEM]` header uses `log.system` or a key of its own;
  - `[ Start a new game ]` becomes `boot.newGame`.
- **`src/game/saveDialog.ts`:** every visible string gets a `save.*` key:
  - the title, labels and button texts;
  - the `aria-label`;
  - each `say(...)` message (`{file}` for the file name);
  - placeholders.

  Build the strings at open time, not at module load. Pass a refusal returned by `importText` through `translateRefusal` before showing it.

Do **not** touch:
- `src/core`;
- monster, gear, affix, material and skill names;
- the touch-pad labels;
- the gate rank letters;
- the damage numbers.

- [ ] **Step 6: Run every check.**

Run `npm test`, `npx tsc --noEmit` and `npm run e2e`. The English game must look the same as before. The existing e2e checks for English text must pass unchanged.

- [ ] **Step 7: Commit.** Message: `refactor(game): all visible text goes through t(); refusal patterns`.

---

### Task 3: The Chinese and Japanese text

**Files:**
- Modify: `src/i18n/zh.ts`, `src/i18n/ja.ts`
- Test: `tests/i18n/tables.test.ts`

- [ ] **Step 1: Write the failing tests** (`tests/i18n/tables.test.ts`).

```ts
import { describe, expect, it } from 'vitest';
import { en, type MsgKey } from '../../src/i18n/en';
import { ja } from '../../src/i18n/ja';
import { zh } from '../../src/i18n/zh';
import { coreRefusals } from './coreRefusals';
import { translateRefusal } from '../../src/i18n/refusals';

const marks = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const keys = Object.keys(en) as MsgKey[];

describe.each([['zh', zh], ['ja', ja]] as const)('%s table', (lang, table) => {
  it('keeps every placeholder', () => {
    for (const k of keys) expect(marks(table[k]), k).toBe(marks(en[k]));
  });
  it('is translated (only names, keys and symbols may stay as in English)', () => {
    const same = keys.filter((k) => table[k] === en[k] && /[a-z]{3}/.test(en[k].replace(/\{\w+\}/g, '')));
    expect(same).toEqual([]);
  });
  it('translates every core refusal', () => {
    for (const msg of coreRefusals()) expect(translateRefusal(msg, lang), msg).not.toBe(msg);
  });
});
```

- [ ] **Step 2: Run the tests and check that they fail** (the tables still hold English).

- [ ] **Step 3: Translate every key.**

Write natural, short game text; the HUD is small. Use the same word for the same thing everywhere:

| English | 简体中文 | 日本語 |
|---|---|---|
| Level / Lv | 等级 | Lv / レベル |
| Rank | 阶级 | ランク |
| HP | 生命 | HP |
| Mastery | 精通 | 熟練度 |
| Combat / Mining / Fishing / Smithing | 战斗 / 采矿 / 钓鱼 / 锻造 | 戦闘 / 採掘 / 釣り / 鍛冶 |
| Strength / Agility / Vitality / Perception | 力量 / 敏捷 / 体力 / 感知 | 筋力 / 敏捷 / 体力 / 感覚 |
| Skill | 技能 | スキル |
| Gear | 装备 | 装備 |
| Materials | 材料 | 素材 |
| Tome | 附魔书 | 魔導書 |
| Essence | 精华 | エッセンス |
| Pity | 保底 | 天井 |
| Gate / Trial gate | 传送门 / 试炼之门 | ゲート / 試練のゲート |
| Shrine | 神龛 | 祠 |
| Anvil | 铁砧 | 金床 |
| Portal | 传送阵 | ポータル |
| Boss | 首领 | ボス |
| Ore / Spent ore | 矿石 / 已采尽 | 鉱石 / 掘り尽くした鉱石 |
| guard / roll / attack | 格挡 / 翻滚 / 攻击 | ガード / 回避 / 攻撃 |
| common / uncommon / rare / epic / legendary | 普通 / 优秀 / 稀有 / 史诗 / 传说 | コモン / アンコモン / レア / エピック / レジェンド |
| YOU DIED | 你死了 | 死亡 |
| [SYSTEM] | [系统] | [システム] |
| Home / Riverside / Cave Mouth (shrines) | 家园 / 河畔 / 洞口 | 我が家 / 川辺 / 洞窟口 |

Keep the bracket style of buttons (`[ 关闭 ]`, `[ 閉じる ]`). Chinese uses full-width punctuation (`，。：！`); Japanese uses `、。：！`. Keep each key's `{placeholders}`. Keys, numbers and names such as `WASD`, `E`, `1-9` and `Tab` stay as written. Example lines:

```ts
// zh
'prompt.attune': 'E：在{name}神龛结缘',
'n.levelUp': '升级！你现在是 {level} 级。+{points} 属性点。',
'refuse.essence': '需要 {cost} 精华，你只有 {have}。',
// ja
'prompt.attune': 'E：{name}の祠と契りを結ぶ',
'n.levelUp': 'レベルアップ！レベル{level}になった。ステータスポイント+{points}。',
'refuse.essence': 'エッセンスが{cost}必要（所持：{have}）。',
```

- [ ] **Step 4: Run every check.** Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 5: Commit.** Message: `feat(game): Chinese and Japanese text`.

---

### Task 4: Choosing the language in play

**Files:**
- Modify: `src/scenes/BootScene.ts`, `src/scenes/UIScene.ts`

- [ ] **Step 1: Start in the right language** (`src/scenes/BootScene.ts`).

In `create()`, right after `const { store, persistent } = safeStore();`, add this, before any notice text is made:

```ts
    initLang(store, navigator.languages?.length ? navigator.languages : [navigator.language]);
```

Use `px(10)` and `px(12)` for the boot text font sizes.

- [ ] **Step 2: Size the text to the language, and rebuild on a switch** (`src/scenes/UIScene.ts`).

- Replace the `FONT` constant's fixed size with a function:

```ts
const FONT = { fontFamily: 'monospace', color: '#e8f5e0', resolution: 2 };
const font = (base = 9) => ({ ...FONT, fontSize: px(base) });
```

  Every `this.add.text(..., FONT)` or `{ ...FONT, ... }` call in UIScene uses `font()` or `{ ...font(10), ... }` instead, keeping each place's current size as `base`; the death title is `font(24)`.
- Move the controls-list building code out of `create()` into `private buildKeysList(): void`. It destroys the old `this.keysText` if there is one and builds a new one. Call it from `create()`.
- Add:

```ts
  /** Switch to the next language and redraw everything that shows text. Public for the e2e test. */
  cycleLang(): void {
    setLang(nextLang(getLang()), session().saveStore);
    for (const txt of [this.status, this.bossText, this.logText, this.clock, ...this.hotkeyText]) txt.setFontSize(px(9));
    this.promptText.setFontSize(px(10));
    this.buildKeysList();
    this.drawPanel();
  }
```

  Check the pad labels' size in `addTouchControls`. They stay English, so keep them at their fixed size.
- In `drawSystem`, add the button. Right-align it so the longer Chinese and Japanese labels fit inside the panel:

```ts
    this.panelLayer.add(this.button(VIEW_W - 28, VIEW_H - 50, t('ui.language', { name: LANG_NAMES[getLang()] }), () => this.cycleLang()).setOrigin(1, 0));
```

  Add the key `'ui.language': '[ Language: {name} ]'`, `'[ 语言：{name} ]'` and `'[ 言語：{name} ]'`.

- [ ] **Step 3: Lay out panel columns by position, not by padding.**

CJK characters are twice as wide, so `padEnd` columns break. In `drawSystem`:
- stats: the name at x 28 and the value as its own text at x 110, with `[+]` staying at x 140;
- masteries: the name at x 28 and the level at x 110.

Do the same in any anvil code that lines up columns with `padEnd` or spaces.

- [ ] **Step 4: Check by eye.**

Run `npm run dev` and open the game. In Chinese and in Japanese, open the System panel, the anvil (all three tabs), the map, the save window and the death screen; fall in a fight to reach it. Fix any text that runs past the panel border: shorten the translation, or move or wrap the text with `setWordWrapWidth`. If you cannot view the page, say so in your report.

- [ ] **Step 5: Run every check.** Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 6: Commit.** Message: `feat(game): language button in the System panel; starts in the browser's language`.

---

### Task 5: Browser test and README

**Files:**
- Modify: `e2e/smoke.spec.ts`, `README.md`

- [ ] **Step 1: Extend the browser test.**

In `e2e/smoke.spec.ts`, near the clock check, add:

```ts
  // Languages: one switch makes the HUD Chinese, two more bring English back.
  const ui = () => page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').status.text as string);
  await page.evaluate(() => (globalThis as any).ascentGame.scene.getScene('ui').cycleLang());
  await expect.poll(ui).toContain('等级');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('zh-CN');
  await page.evaluate(() => { const u = (globalThis as any).ascentGame.scene.getScene('ui'); u.cycleLang(); u.cycleLang(); });
  await expect.poll(ui).toContain('Lv ');
  expect(await page.evaluate(() => localStorage.getItem('ascent.lang'))).toBe('en');
```

If the test browser starts in another language, because the e2e setup does not pin one, set `locale: 'en-US'` in `playwright.config.ts` under `use`.

- [ ] **Step 2: Update the README.**

ASCII only; the file stays cp1252. Add this bullet after the **Clock.** bullet:

```md
- **Languages.** English, Simplified Chinese and Japanese. The game starts in your browser's language; switch with the Language button in the System panel (Tab). Menus and messages are translated; monster, item and skill names stay in English.
```

- [ ] **Step 3: Run every check.** Run `npm test`, `npx tsc --noEmit` and `npm run e2e`.

- [ ] **Step 4: Commit.** Message: `test(game): smoke test switches language; README`.
