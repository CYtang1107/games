import { BITE_MAX_MS, BITE_MIN_MS, BITE_WINDOW_MS } from './tuning';

export type FishingPhase = 'idle' | 'waiting' | 'bite';
export type FishingOutcome =
  | { kind: 'none' }
  | { kind: 'bite' }
  | { kind: 'caught'; waitMs: number }
  | { kind: 'missed' };

/**
 * Cast, wait for a bite, reel inside the bite window.
 * The bite delay is presentation timing, so it may use Math.random; tests pass a fixed roll.
 */
export class Fishing {
  phase: FishingPhase = 'idle';
  private castAt = 0;
  private biteAt = 0;

  constructor(private readonly roll: () => number = Math.random, private readonly windowMs=BITE_WINDOW_MS) {}

  cast(now: number): void {
    this.phase = 'waiting';
    this.castAt = now;
    this.biteAt = now + BITE_MIN_MS + Math.floor(this.roll() * (BITE_MAX_MS - BITE_MIN_MS));
  }

  /** Call every frame while fishing. */
  update(now: number): FishingOutcome {
    if (this.phase === 'waiting' && now >= this.biteAt) {
      this.phase = 'bite';
      return { kind: 'bite' };
    }
    if (this.phase === 'bite' && now > this.biteAt + this.windowMs) {
      this.phase = 'idle';
      return { kind: 'missed' };
    }
    return { kind: 'none' };
  }

  /** The player pressed reel. */
  reel(now: number): FishingOutcome {
    if (this.phase === 'bite') {
      this.phase = 'idle';
      return { kind: 'caught', waitMs: this.biteAt - this.castAt };
    }
    if (this.phase === 'waiting') {
      this.phase = 'idle';
      return { kind: 'missed' };
    }
    void now;
    return { kind: 'none' };
  }

  /** Walked away: no catch, no miss. */
  cancel(): void {
    this.phase = 'idle';
  }
}
