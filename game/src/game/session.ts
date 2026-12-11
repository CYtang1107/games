import type { ActionEvent } from '../core/events';
import { GameCore } from '../core/GameCore';
import type { Notice, Result } from '../core/notices';
import { loadSave, writeSave, type SaveStore } from '../core/save';
import { AUTOSAVE_MS } from './tuning';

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
    if (r.ok) this.queue.push(...r.notices);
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
    if (this.sinceSave >= AUTOSAVE_MS) this.save();
  }

  save(): boolean {
    this.sinceSave = 0;
    try {
      writeSave(this.store, this.core.snapshot());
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
