import type { ActionEvent } from '../core/events';
import { GameCore } from '../core/GameCore';
import type { Notice, Result } from '../core/notices';
import { loadSave, writeSave, type SaveStore } from '../core/save';
import { AUTOSAVE_MS, DAY_MS } from './tuning';

/** Where the day clock is kept between visits (outside the save, which is rules state only). */
export const DAY_CLOCK_KEY = 'ascent.dayClock';

export type BootResult =
  | { kind: 'ready'; session: Session }
  | { kind: 'choice'; notices: Notice[] };

/**
 * The game layer's single link to GameCore. It keeps game time (unpaused ms),
 * times kills, autosaves, and queues notices for the UI.
 */
export class Session {
  private elapsed = 0;
  private lastKillAt: number | null = null;
  private sinceSave = 0;
  private queue: Notice[] = [];
  private dayElapsed = 0;
  private spawnIds: string[] = [];
  private trialPending = false;

  constructor(readonly core: GameCore, private readonly store: SaveStore, notices: Notice[] = []) {
    this.queue.push(...notices);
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

  kill(monsterId: string, firstStrike: boolean, lowHp: boolean): Notice[] {
    const since = this.lastKillAt === null ? Number.POSITIVE_INFINITY : this.elapsed - this.lastKillAt;
    this.lastKillAt = this.elapsed;
    return this.send({ type: 'Kill', monsterId, firstStrike, lowHp, sinceLastKillMs: since });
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

  note(message: string): void {
    this.queue.push({ type: 'warning', message });
  }

  /** Call once per frame with the frame time. */
  update(dtMs: number): void {
    if (!(dtMs > 0)) return;
    this.elapsed += dtMs;
    this.sinceSave += dtMs;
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
    if (w.day === 1 && !w.activeGate && w.gates.length === 0) this.newDay();
  }

  /** End the day: GameCore replaces the ordinary gates (and opens a trial gate when one is due). */
  newDay(): void {
    this.dayElapsed = 0;
    this.trialPending = false;
    this.queue.push(...this.core.advanceDay(this.spawnIds));
    this.save();
  }

  private watch(notices: Notice[]): void {
    if (notices.some((n) => n.type === 'trialAvailable')) this.trialPending = true;
  }

  save(): boolean {
    this.sinceSave = 0;
    try {
      writeSave(this.store, this.core.snapshot());
      this.store.setItem(DAY_CLOCK_KEY, String(Math.round(this.dayElapsed)));
      return true;
    } catch {
      this.note('Could not save the game. Storage may be full.');
      return false;
    }
  }

  drain(): Notice[] {
    const out = this.queue;
    this.queue = [];
    return out;
  }
}
