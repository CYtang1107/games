import { rankTags } from '../core/skills/generator';
import { namingProblem, NAME_MAX, TEXT_MAX, type Naming } from '../core/skills/naming';
import type { GameState, Skill } from '../core/types';
import { WEAPON_KINDS, type WeaponKind } from '../data/gear';
import { SKILL_WEAPON } from '../data/skillParts';
import { t, type Lang, type MsgKey } from '../i18n';
import { errorCode, type Sampler } from '../platform/claude';

/** The AI names setting, kept in the browser like sound and language. Anything but 'off' means on. */
export const AI_KEY = 'ascent.ai';
type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export function readAiOn(store: Pick<Store, 'getItem'>): boolean {
  try {
    return store.getItem(AI_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function writeAiOn(store: Pick<Store, 'setItem'>, on: boolean): void {
  try {
    store.setItem(AI_KEY, on ? 'on' : 'off');
  } catch {
    // Storage full or blocked: the setting lasts until the page closes.
  }
}

/** What Claude is told about the player: counts and game terms only, nothing personal. */
export interface PlaySummary {
  level: number;
  rank: string;
  kills: number;
  parries: number;
  blocks: number;
  rolls: number;
  fish: number;
  ore: number;
  crafts: number;
  weaponHits: Partial<Record<WeaponKind, number>>;
  /** The weapon kind with the most hits and its share of all weapon hits in percent. */
  mainWeapon: { kind: WeaponKind; share: number } | null;
  /** The owned signature move used most. */
  signatureMove: { action: string; uses: number } | null;
  topTags: string[];
}

export function playSummary(state: Readonly<GameState>): PlaySummary {
  const tally = state.tally ?? {};
  const n = (k: string) => tally[k] ?? 0;
  const weaponHits: Partial<Record<WeaponKind, number>> = {};
  let total = 0;
  let main: WeaponKind | null = null;
  for (const kind of WEAPON_KINDS) {
    const h = n(`hits.${kind}`);
    if (h <= 0) continue;
    weaponHits[kind] = h;
    total += h;
    if (!main || h > weaponHits[main]!) main = kind;
  }
  let signatureMove: PlaySummary['signatureMove'] = null;
  for (const s of state.skills) {
    if (SKILL_WEAPON[s.action] && s.uses > 0 && (!signatureMove || s.uses > signatureMove.uses)) {
      signatureMove = { action: s.action, uses: s.uses };
    }
  }
  const tags = state.behaviour.tags;
  return {
    level: state.player.level,
    rank: state.player.rank,
    kills: n('kills'), parries: n('parries'), blocks: n('blocks'), rolls: n('rolls'),
    fish: n('fish'), ore: n('ore'), crafts: n('crafts'),
    weaponHits,
    mainWeapon: main ? { kind: main, share: Math.round((100 * weaponHits[main]!) / total) } : null,
    signatureMove,
    topTags: rankTags(tags).filter((tag) => tags[tag] > 0).slice(0, 3),
  };
}

const LANGUAGE: Record<Lang, string> = { en: 'English', zh: 'Simplified Chinese', ja: 'Japanese' };

const STYLE: Record<WeaponKind, string> = {
  sword: 'clean, bold and disciplined',
  dagger: 'quick, sly and shadowy',
  axe: 'fierce, wild and savage',
  spear: 'long, keen and piercing',
  hammer: 'heavy, earthy and thunderous',
  bow: 'far-reaching, sharp-eyed and swift',
};

/** One self-contained request: Claude remembers nothing between calls. */
export function namingPrompt(sum: PlaySummary, skill: Skill, lang: Lang, ownedNames: readonly string[]): string {
  const language = LANGUAGE[lang];
  const style = sum.mainWeapon
    ? `Weapon style: the player fights mostly with the ${sum.mainWeapon.kind} (${sum.mainWeapon.share}% of weapon hits)`
      + (sum.signatureMove ? `; their most used signature move is ${sum.signatureMove.action} (${sum.signatureMove.uses} uses)` : '')
      + `. Make the name and flavour fit that weapon style: ${STYLE[sum.mainWeapon.kind]}.`
    : 'Weapon style: the player has hardly used a weapon yet; draw on the rest of the summary.';
  const what = t(`move.${skill.action}` as MsgKey, {}, 'en');
  return [
    'You name skills for Ascent, a pixel-art action RPG in which every skill is earned by how the player plays.',
    `The player has just earned a new skill. Write everything in ${language}.`,
    style,
    `The skill: action "${skill.action}" (${what}), element "${skill.element}", modifier "${skill.modifier ?? 'none'}". The name must match what it does.`,
    `Play summary (counts only): ${JSON.stringify(sum)}`,
    `Skill names the player already has (do not reuse any): ${JSON.stringify(ownedNames)}`,
    `Reply with only a JSON object: {"name": "...", "description": "...", "why": "..."}. name: at most ${NAME_MAX} characters.`
      + ` description: at most ${TEXT_MAX} characters, what the skill does. why: at most ${TEXT_MAX} characters, why the player earned it, from the summary.`
      + ` Plain text in ${language} only: no markup, brackets, emoji or line breaks.`,
  ].join('\n');
}

/** The three fields of a reply, trimmed, or null when the shape is wrong. The rules are checked by namingProblem. */
export function parseNaming(v: unknown): Naming | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.name !== 'string' || typeof r.description !== 'string' || typeof r.why !== 'string') return null;
  return { name: r.name.trim(), description: r.description.trim(), why: r.why.trim() };
}

export interface NamerDeps {
  connect: () => Promise<Sampler | null>;
  /** The player's AI setting. */
  enabled: () => boolean;
  lang: () => Lang;
  state: () => Readonly<GameState>;
  /** Rename through the core; true when it was accepted. */
  apply: (skillId: string, naming: Naming) => boolean;
  now?: () => number;
  timeoutMs?: number;
}

export const AI_TIMEOUT_MS = 8000;
const RATE_PAUSE_MS = 60_000;

const unchanged = (now: Skill | undefined, was: Skill): now is Skill => !!now && now.name === was.name
  && now.action === was.action && now.element === was.element && now.modifier === was.modifier && now.why === undefined;

/**
 * Asks Claude to name each newly gained generated skill, one request at a time. Any failure,
 * a reply after 8 s, the setting off, or no AI keeps the built-in name, silently.
 */
export class SkillNamer {
  private queue: Promise<unknown> = Promise.resolve();
  private refused = false;
  private pauseUntil = 0;

  constructor(private readonly d: NamerDeps) {}

  /** True when the page can ask Claude this visit. */
  async available(): Promise<boolean> {
    return !this.refused && (await this.d.connect()) !== null;
  }

  /** Resolves true when the skill was renamed. */
  gained(skill: Skill): Promise<boolean> {
    const run = this.queue.then(() => this.ask({ ...skill }));
    this.queue = run.catch(() => false);
    return run.catch(() => false);
  }

  private async ask(skill: Skill): Promise<boolean> {
    const now = this.d.now ?? Date.now;
    if (skill.source !== 'generated' || this.refused || !this.d.enabled() || now() < this.pauseUntil) return false;
    const ai = await this.d.connect();
    if (!ai) return false;
    const state = this.d.state();
    const current = state.skills.find((s) => s.id === skill.id);
    if (!unchanged(current, skill)) return false;
    const prompt = namingPrompt(playSummary(state), current, this.d.lang(), state.skills.map((s) => s.name));
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctrl.abort();
        reject({ code: 'timeout' });
      }, this.d.timeoutMs ?? AI_TIMEOUT_MS);
    });
    let reply: unknown;
    try {
      reply = await Promise.race([ai.json(prompt, ctrl.signal), late]);
    } catch (e) {
      const code = errorCode(e);
      if (code === 'not_granted') this.refused = true;
      if (code === 'rate_limited') this.pauseUntil = now() + RATE_PAUSE_MS;
      return false;
    } finally {
      clearTimeout(timer);
    }
    if (!this.d.enabled()) return false;
    const naming = parseNaming(reply);
    if (!naming) return false;
    const latest = this.d.state();
    if (!unchanged(latest.skills.find((s) => s.id === skill.id), skill)) return false;
    if (namingProblem(naming, latest.skills, skill.id)) return false;
    return this.d.apply(skill.id, naming);
  }
}
