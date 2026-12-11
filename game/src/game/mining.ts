import { MINE_HOLD_MS, ORE_RESPAWN_MS } from './tuning';

/** Hold the mine key on one ore node for MINE_HOLD_MS. */
export class Mining {
  private heldMs = 0;
  private target: string | null = null;

  /** Returns true once, on the frame the ore is mined. */
  hold(nodeId: string, dtMs: number): boolean {
    if (this.target !== nodeId) {
      this.target = nodeId;
      this.heldMs = 0;
    }
    this.heldMs += dtMs;
    if (this.heldMs >= MINE_HOLD_MS) {
      this.release();
      return true;
    }
    return false;
  }

  release(): void {
    this.target = null;
    this.heldMs = 0;
  }

  get progress(): number {
    return this.target ? Math.min(1, this.heldMs / MINE_HOLD_MS) : 0;
  }
}

/** Mined nodes come back after ORE_RESPAWN_MS of game time. */
export class OreField {
  private depletedUntil = new Map<string, number>();

  available(id: string, now: number): boolean {
    return (this.depletedUntil.get(id) ?? 0) <= now;
  }

  deplete(id: string, now: number): void {
    this.depletedUntil.set(id, now + ORE_RESPAWN_MS);
  }
}
