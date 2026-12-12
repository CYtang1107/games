import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/data/balance';
import { BITE_MAX_MS } from '../../src/game/tuning';

describe('tuning against the rules', () => {
  it('lets a long fishing wait reach the patience threshold', () => {
    expect(BITE_MAX_MS).toBeGreaterThan(BALANCE.patientWaitMs);
  });
});
