import { describe, expect, it } from 'vitest';
import { trackUnique } from '../../../src/core/skills/unique';
import { newGameState } from '../../../src/core/state';
import { UNIQUE_SKILLS } from '../../../src/data/uniqueSkills';
import type { TrackedEvent } from '../../../src/core/events';

function run(events: TrackedEvent[], inGate = false) {
  const states = newGameState(1).unique;
  const hints: string[] = [];
  const unlocked: string[] = [];
  for (const e of events) {
    const out = trackUnique(states, UNIQUE_SKILLS, e, { inGate });
    hints.push(...out.hints.map((h) => (h.type === 'hint' ? h.uniqueId : '')));
    unlocked.push(...out.unlocked.map((u) => u.id));
  }
  return { states, hints, unlocked };
}

const fish = (count: number): TrackedEvent[] => Array.from({ length: count }, () => ({ type: 'FishCaught', waitMs: 100 }));

describe('Patient Angler', () => {
  it('hints at 10 and 16 fish in a row and unlocks at 20', () => {
    expect(run(fish(9)).hints).toEqual([]);
    expect(run(fish(10)).hints).toEqual(['patient_angler']);
    expect(run(fish(16)).hints).toEqual(['patient_angler', 'patient_angler']);
    const done = run(fish(20));
    expect(done.unlocked).toEqual(['patient_angler']);
    expect(done.states.patient_angler!.unlocked).toBe(true);
  });

  it('resets the streak when a bite is missed', () => {
    const r = run([...fish(15), { type: 'BiteMissed' }, ...fish(15)]);
    expect(r.unlocked).toEqual([]);
    expect(r.states.patient_angler!.counters.streak).toBe(15);
  });

  it('does not unlock twice', () => {
    expect(run(fish(45)).unlocked).toEqual(['patient_angler']);
  });
});

describe('Untouched', () => {
  it('unlocks on a gate cleared without damage', () => {
    expect(run([{ type: 'GateEntered', gateId: 'g' }, { type: 'GateCleared' }]).unlocked).toEqual(['untouched']);
  });

  it('does not unlock if damage was taken', () => {
    const r = run([{ type: 'GateEntered', gateId: 'g' }, { type: 'DamageTaken', amount: 3 }, { type: 'GateCleared' }]);
    expect(r.unlocked).toEqual([]);
  });
});

describe('Deep Vein', () => {
  it('only counts ore mined inside gates', () => {
    const ore = Array.from({ length: 30 }, (): TrackedEvent => ({ type: 'OreMined' }));
    expect(run(ore, false).unlocked).toEqual([]);
    expect(run(ore, true).unlocked).toEqual(['deep_vein']);
  });
});

describe('Tempered Hand', () => {
  it('needs 10 applies and 5 combines; extra applies do not count', () => {
    const applies = Array.from({ length: 30 }, (): TrackedEvent => ({ type: 'TomeApplied' }));
    const combines = Array.from({ length: 5 }, (): TrackedEvent => ({ type: 'TomesCombined' }));
    expect(run(applies).unlocked).toEqual([]);
    expect(run([...applies, ...combines]).unlocked).toEqual(['tempered_hand']);
  });
});

describe('Unbroken Chain', () => {
  it('unlocks after 10 kills each within 2 s', () => {
    const kill = (ms: number): TrackedEvent => ({ type: 'Kill', monsterId: 'slime', firstStrike: false, lowHp: false, sinceLastKillMs: ms });
    const chain = [kill(9000), ...Array.from({ length: 9 }, () => kill(1000))];
    expect(run(chain).unlocked).toEqual(['unbroken_chain']);
    expect(run([...chain.slice(0, 5), kill(5000), ...chain.slice(5)]).unlocked).toEqual([]);
  });
});

describe('older saves', () => {
  it('creates the state for a unique skill the save does not have yet', () => {
    const states = newGameState(1).unique;
    delete states.patient_angler;
    const unlocked: string[] = [];
    for (const e of fish(20)) {
      unlocked.push(...trackUnique(states, UNIQUE_SKILLS, e, { inGate: false }).unlocked.map((u) => u.id));
    }
    expect(unlocked).toEqual(['patient_angler']);
    expect(states.patient_angler).toBeDefined();
    expect(states.patient_angler!.unlocked).toBe(true);
  });
});
