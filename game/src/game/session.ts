import type { ActionEvent } from '../core/events';
import { GameCore } from '../core/GameCore';
import type { Notice, Result } from '../core/notices';
import type { Skill } from '../core/types';
import type { QuestSignal } from '../core/tutorial';
import { loadSave, writeSave, type SaveStore } from '../core/save';
import { t } from '../i18n';
import { Cooldowns } from './skillCast';
import { AUTOSAVE_MS, DAY_MS } from './tuning';

/** Where the day clock is kept between visits (outside the save, which is rules state only). */
export const DAY_CLOCK_KEY = 'ascent.dayClock';
/** Where the progress inside the current gate is kept (monsters killed, ore mined, HP). */
export const GATE_RUN_KEY = 'ascent.gateRun';

/** What has happened inside one gate so far, so a reload does not reset the dungeon. */
export interface GateRun {
  sealed?: boolean;
  floor?: number;
  gateId: string;
  /** Spawn ids of monsters already killed. */
  killed: string[];
  /** "x,y" of ore already mined. */
  mined: string[];
  hp: number | null;
  /** Ids of rooms the player has entered (the map's fog of war). */
  visited: number[];
}

export type BootResult =
  | { kind: 'ready'; session: Session }
  | { kind: 'choice'; notices: Notice[] };

/**
 * The game layer's single link to GameCore. It keeps game time (unpaused ms),
 * times kills, autosaves, and queues notices for the UI.
 */
export class Session {
  /** Called with each newly gained generated skill (so it can be named), whichever session is running. */
  static onSkillGained: ((skill: Skill) => void) | null = null;
  private elapsed = 0;
  private lastKillAt: number | null = null;
  private sinceSave = 0;
  private queue: Notice[] = [];
  private dayElapsed = 0;
  private spawnIds: string[] = [];
  private trialPending = false;
  private curRun: GateRun | null = null;
  /** Achievement ids unlocked and not yet shown. */
  private unlocks: string[] = [];
  private sinceUnlockCheck = 0;
  /** Skill cooldowns, kept here so they carry between the home region and gates. */
  readonly cooldowns = new Cooldowns();

  constructor(readonly core: GameCore, private readonly store: SaveStore, notices: Notice[] = []) {
    this.queue.push(...notices);
    // A save from before achievements: what it already proves unlocked quietly, so one line instead of a burst of toasts.
    const n = core.recognised;
    if (n > 0) this.note(n === 1 ? t('note.achievementRecognised') : t('note.achievementsRecognised', { n }));
  }

  /**
   * Load the save. Returns 'choice' when saves exist but none could be loaded:
   * the player must choose before anything is written.
   */
  static boot(store: SaveStore, seed: number): BootResult {
    const { state, notices } = loadSave(store);
    if (state) return { kind: 'ready', session: new Session(new GameCore(state), store, notices) };
    if (notices.length > 0) return { kind: 'choice', notices };
    return { kind: 'ready', session: Session.fresh(store, seed) };
  }

  /** Start a new game and save it at once. */
  static fresh(store: SaveStore, seed: number): Session {
    const s = new Session(GameCore.newGame(seed), store);
    s.endGateRun();
    try{store.setItem(DAY_CLOCK_KEY,'0');}catch{ /* save reports storage errors */ }
    s.save();
    return s;
  }

  /** Game time in ms since this session started (frames only, so pauses don't count). */
  get time(): number {
    return this.elapsed;
  }

  send(e: ActionEvent): Notice[] {
    const notices = this.core.handle(e);
    this.watch(notices);
    this.queue.push(...notices);
    return notices;
  }

  kill(monsterId: string, firstStrike: boolean, lowHp: boolean, fightMs?: number, hitless?: boolean,
    extra: { elite?: boolean; shadeId?: string } = {}): Notice[] {
    const since = this.lastKillAt === null ? Number.POSITIVE_INFINITY : this.elapsed - this.lastKillAt;
    this.lastKillAt = this.elapsed;
    return this.send({
      type: 'Kill', monsterId, firstStrike, lowHp, sinceLastKillMs: since,
      ...(fightMs === undefined ? {} : { fightMs }), ...(hitless === undefined ? {} : { hitless }),
      ...(extra.elite ? { elite: true } : {}), ...(extra.shadeId ? { shadeId: extra.shadeId } : {}),
    });
  }

  /** Queue a command's notices, or its refusal reason as a warning. Returns the result unchanged. */
  run<T>(r: Result<T>): Result<T> {
    if (r.ok) {
      this.queue.push(...r.notices);
      this.watch(r.notices);
    }
    else this.queue.push({ type: 'warning', message: r.reason });
    return r;
  }

  /** Tell the first-steps quests what the player did (walked, rolled, hit or guarded the dummy). */
  quest(sig: QuestSignal): Notice[] {
    const notices = this.core.quest(sig);
    this.queue.push(...notices);
    return notices;
  }

  note(message: string): void {
    this.queue.push({ type: 'warning', message });
  }

  /** Call once per frame with the frame time. */
  update(dtMs: number): void {
    if (!(dtMs > 0)) return;
    this.elapsed += dtMs;
    this.sinceSave += dtMs;
    this.sinceUnlockCheck += dtMs;
    if (this.sinceUnlockCheck >= 250) {
      this.sinceUnlockCheck = 0;
      // Quest steps read from the state (the draw, the equip, a gate) are noticed here, whichever panel did them.
      this.queue.push(...this.core.quest(null));
      // Codex milestones (a new kill, shade, set piece, region or shrine) pay here and show in the System log.
      this.queue.push(...this.core.takeCodexMilestones());
      this.unlocks.push(...this.core.takeAchievements());
    }
    if (this.spawnIds.length > 0 && !this.core.state.world.activeGate) {
      this.dayElapsed += dtMs;
      if (this.dayElapsed >= DAY_MS || this.trialPending) this.newDay();
    }
    if (this.sinceSave >= AUTOSAVE_MS) this.save();
  }

  get saveStore(): SaveStore {
    return this.store;
  }

  /** Time until the next day starts (time inside gates does not count). */
  get nextDayInMs(): number {
    return Math.max(0, DAY_MS - this.dayElapsed);
  }

  /**
   * The home map's gate spawn ids. Restores the day clock; a brand-new game opens its first gates at once.
   * A loaded game whose gates are used up waits for the next day, so reloading never rerolls gates.
   */
  setGateSpawns(ids: string[]): void {
    this.spawnIds = [...ids];
    const saved = Number(this.store.getItem(DAY_CLOCK_KEY));
    if (Number.isFinite(saved) && saved > 0) this.dayElapsed = Math.min(saved, DAY_MS);
    const w = this.core.state.world;
    if (w.day===1 && !w.started && !w.activeGate && w.gates.length===0){
      this.queue.push(...this.core.firstGates(ids));
      this.save();
    }
  }

  /** End the day: GameCore replaces the ordinary gates (and opens a trial gate when one is due). */
  newDay(): void {
    this.dayElapsed = 0;
    this.trialPending = false;
    this.queue.push(...this.core.advanceDay(this.spawnIds));
    this.save();
  }

  /** Progress inside a gate: the one in memory, else the stored one for this gate, else a fresh one. */
  gateRun(gateId: string): GateRun {
    const floor = this.core.state.world.activeGate?.floor ?? 1;
    if (this.curRun?.gateId === gateId && (this.curRun.floor ?? 1) === floor) return this.curRun;
    const saved = this.loadRun(gateId);
    this.curRun = saved && (saved.floor ?? 1) === floor ? saved : { gateId, killed: [], mined: [], hp: null, visited: [] };
    if (floor > 1) this.curRun.floor = floor;
    return this.curRun;
  }

  /** The gate is over: forget its progress, in memory and in the store. */
  endGateRun(): void {
    this.curRun = null;
    try {
      this.store.setItem(GATE_RUN_KEY, '');
    } catch {
      // The next save reports a full store.
    }
  }

  private loadRun(gateId: string): GateRun | null {
    try {
      const text = this.store.getItem(GATE_RUN_KEY);
      if (!text) return null;
      const r = JSON.parse(text) as Partial<GateRun> | null;
      const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');
      if (!r || r.gateId !== gateId || !strings(r.killed) || !strings(r.mined)) return null;
      const hp = typeof r.hp === 'number' && Number.isFinite(r.hp) ? r.hp : null;
      // Runs saved before rooms were tracked have no list: nothing explored yet.
      const visited = Array.isArray(r.visited) && r.visited.every((v) => Number.isInteger(v)) ? (r.visited as number[]) : [];
      return { gateId, killed: r.killed, mined: r.mined, hp, visited, ...(r.sealed === true ? {sealed:true} : {}), ...(r.floor ? { floor: r.floor } : {}) };
    } catch {
      return null;
    }
  }

  private watch(notices: Notice[]): void {
    if (notices.some((n) => n.type === 'trialAvailable')) this.trialPending = true;
    for (const n of notices) {
      if (n.type === 'skillUnlocked' && n.skill.source === 'generated') Session.onSkillGained?.(n.skill);
    }
  }

  save(): boolean {
    this.sinceSave = 0;
    try {
      writeSave(this.store, this.core.snapshot());
      // Before the home map has set its gate spawns the clock is unknown, so a save must not reset it.
      if (this.spawnIds.length > 0) this.store.setItem(DAY_CLOCK_KEY, String(Math.round(this.dayElapsed)));
      if (this.curRun) this.store.setItem(GATE_RUN_KEY, JSON.stringify(this.curRun));
      return true;
    } catch {
      this.note(t('note.saveFailed'));
      return false;
    }
  }

  /** Achievements unlocked since the last call, for the toast. */
  takeUnlocks(): string[] {
    return this.unlocks.splice(0);
  }

  drain(): Notice[] {
    const out = this.queue;
    this.queue = [];
    return out;
  }
}
