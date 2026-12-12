import type { SaveStore } from '../core/save';
import { errorCode, type CloudDoc } from './claude';
import { bundleFromStore, hashText } from './cloudBundle';

/** Store key: the hash of the save last known to be in the cloud. */
export const CLOUD_SYNCED_KEY = 'ascent.cloud.synced';

/** The host keeps bodies up to 256 KiB; leave some room. */
const MAX_BODY = 250_000;
const RETRY_MS = 5000;
/** Codes that are worth one more try; any other code turns the saver off for this visit. */
const RETRYABLE = new Set(['unavailable']);

export interface CloudSaverOptions {
  throttleMs?: number;
  now?: () => number;
  onFail?: (code: string) => void;
  /** Start without uploading (the cloud's content is unknown) until resume(). */
  paused?: boolean;
  /** Hash of the save the cloud is known to hold already, so an unchanged save is not sent again. */
  syncedHash?: string | null;
}

/** Mirrors the browser save to the player's cloud document: throttled, one write at a time, only on change. */
export class CloudSaver {
  private dirty = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retried = false;
  private inFlight: Promise<void> | null = null;
  private lastHash: string | null = null;
  private paused: boolean;
  private tooLargeSaid = false;
  /** True once a write failed in a way that will not get better during this visit. */
  failed = false;
  private readonly throttleMs: number;
  private readonly now: () => number;
  private readonly onFail: (code: string) => void;

  constructor(private readonly doc: CloudDoc, private readonly store: SaveStore, opts: CloudSaverOptions = {}) {
    this.throttleMs = opts.throttleMs ?? 30_000;
    this.now = opts.now ?? (() => Date.now());
    this.onFail = opts.onFail ?? (() => {});
    this.paused = opts.paused ?? false;
    this.lastHash = opts.syncedHash ?? null;
  }

  /** Uploads are allowed from now on (the cloud is known). */
  resume(): void {
    this.paused = false;
  }

  /** Call after any save write: schedules an upload at most every throttleMs. */
  markDirty(): void {
    if (this.failed) return;
    this.dirty = true;
    this.retried = false;
    if (this.paused || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.upload();
    }, this.throttleMs);
  }

  /** Upload now if dirty (page hidden or closing). Waits for a write in flight, then writes after it. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.upload();
  }

  private async upload(): Promise<void> {
    while (this.inFlight) await this.inFlight;
    if (this.failed || this.paused || !this.dirty) return;
    this.dirty = false;
    const bundle = bundleFromStore(this.store, this.now());
    if (!bundle) return;
    const hash = hashText(bundle.save);
    if (hash === this.lastHash) return;
    if (JSON.stringify(bundle).length > MAX_BODY) {
      if (!this.tooLargeSaid) {
        this.tooLargeSaid = true;
        this.onFail('too_large');
      }
      return;
    }
    this.inFlight = this.doc.write(bundle).then(
      () => {
        this.lastHash = hash;
        try {
          this.store.setItem(CLOUD_SYNCED_KEY, hash);
        } catch {
          // A full browser store only costs a choice panel next time.
        }
      },
      (e: unknown) => this.failure(errorCode(e)),
    );
    try {
      await this.inFlight;
    } finally {
      this.inFlight = null;
    }
  }

  private failure(code: string): void {
    if (RETRYABLE.has(code)) {
      if (this.retried) return; // give up until the next markDirty
      this.retried = true;
      this.dirty = true;
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.upload();
      }, RETRY_MS);
      return;
    }
    this.failed = true;
    this.dirty = false;
    this.onFail(code);
  }
}

let active: CloudSaver | null = null;

/** The saver for this visit, or null when playing offline. */
export function activeSaver(): CloudSaver | null {
  return active;
}

export function setActiveSaver(s: CloudSaver | null): void {
  active = s;
}

/** For the System panel: is the cloud copy being kept? */
export function cloudOn(): boolean {
  return active !== null && !active.failed;
}
