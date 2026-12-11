import { describe, expect, it } from 'vitest';
import { Fishing } from '../../src/game/fishing';
import { BALANCE } from '../../src/data/balance';
import { BITE_MAX_MS, BITE_MIN_MS, BITE_WINDOW_MS } from '../../src/game/tuning';

describe('Fishing', () => {
  it('bites after the rolled delay and is caught by reeling in time', () => {
    const f = new Fishing(() => 0); // shortest delay
    f.cast(1000);
    expect(f.update(1000 + BITE_MIN_MS - 1)).toEqual({ kind: 'none' });
    expect(f.update(1000 + BITE_MIN_MS)).toEqual({ kind: 'bite' });
    expect(f.reel(1000 + BITE_MIN_MS + 100)).toEqual({ kind: 'caught', waitMs: BITE_MIN_MS });
    expect(f.phase).toBe('idle');
  });

  it('rolls the delay between the min and max', () => {
    const f = new Fishing(() => 0.999);
    f.cast(0);
    expect(f.update(BITE_MAX_MS - 1)).toEqual({ kind: 'bite' });
  });

  it('can roll a wait long enough to count as patient', () => {
    const f = new Fishing(() => 0.999);
    f.cast(0);
    f.update(BITE_MAX_MS - 1);
    const out = f.reel(BITE_MAX_MS - 1);
    expect(out.kind).toBe('caught');
    if (out.kind === 'caught') expect(out.waitMs).toBeGreaterThanOrEqual(BALANCE.patientWaitMs);
  });

  it('misses when reeling too early or too late', () => {
    const early = new Fishing(() => 0);
    early.cast(0);
    expect(early.reel(100)).toEqual({ kind: 'missed' });

    const late = new Fishing(() => 0);
    late.cast(0);
    late.update(BITE_MIN_MS);
    expect(late.update(BITE_MIN_MS + BITE_WINDOW_MS + 1)).toEqual({ kind: 'missed' });
    expect(late.phase).toBe('idle');
  });

  it('does nothing when idle or after cancelling', () => {
    const f = new Fishing(() => 0);
    expect(f.reel(0)).toEqual({ kind: 'none' });
    f.cast(0);
    f.cancel();
    expect(f.update(BITE_MAX_MS)).toEqual({ kind: 'none' });
  });
});
