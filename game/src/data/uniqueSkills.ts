import type { TrackedEvent } from '../core/events';
import type { SkillAction, SkillElement, SkillModifier } from '../core/types';
import { BALANCE } from './balance';

export interface UniqueContext { inGate: boolean }

export interface UniqueSkillDef {
  id: string;
  name: string;
  action: SkillAction;
  element: SkillElement;
  modifier: SkillModifier | null;
  /** Shown at 50% and 80% progress. */
  hints: [string, string];
  /** Update this skill's counters for one event. */
  update(c: Record<string, number>, e: TrackedEvent, ctx: UniqueContext): void;
  /** Progress from 0 to 1; reaching 1 unlocks the skill. */
  progress(c: Record<string, number>): number;
}

const n = (c: Record<string, number>, key: string): number => c[key] ?? 0;

export const UNIQUE_SKILLS: UniqueSkillDef[] = [
  {
    id: 'patient_angler', name: 'Patient Angler', action: 'Trap', element: 'Tide', modifier: 'Lingering',
    hints: ['The river rewards those who never let a bite slip away…', 'Your unbroken patience at the water is being recorded.'],
    update(c, e) {
      if (e.type === 'FishCaught') c.streak = n(c, 'streak') + 1;
      else if (e.type === 'BiteMissed') c.streak = 0;
    },
    progress: (c) => n(c, 'streak') / 20,
  },
  // Progress only takes 0, 0.5 and 1, so only the first hint (on entering a gate) ever shows; the second never does.
  {
    id: 'untouched', name: 'Untouched', action: 'Dash', element: 'Shadow', modifier: 'Quick',
    hints: ['A gate entered is a promise. Keep yourself unmarked…', 'A flawless clear is within reach.'],
    update(c, e) {
      if (e.type === 'GateEntered') c.clean = 1;
      else if (e.type === 'DamageTaken' || e.type === 'GateFailed' || e.type === 'GateLeft') c.clean = 0;
      else if (e.type === 'GateCleared' && n(c, 'clean') === 1) c.done = 1;
    },
    progress: (c) => (n(c, 'done') === 1 ? 1 : n(c, 'clean') * 0.5),
  },
  {
    id: 'deep_vein', name: 'Deep Vein', action: 'Burst', element: 'Stone', modifier: 'Piercing',
    hints: ['The deepest ore hides beyond the gates…', 'Gate-born ore is resonating with you.'],
    update(c, e, ctx) {
      if (e.type === 'OreMined' && ctx.inGate) c.mined = n(c, 'mined') + 1;
    },
    progress: (c) => n(c, 'mined') / 30,
  },
  {
    id: 'tempered_hand', name: 'Tempered Hand', action: 'Aura', element: 'Stone', modifier: 'Lingering',
    hints: ['The anvil remembers every tome it binds…', 'Your binding work nears mastery.'],
    update(c, e) {
      if (e.type === 'TomeApplied') c.applied = n(c, 'applied') + 1;
      else if (e.type === 'TomesCombined') c.combined = n(c, 'combined') + 1;
    },
    progress: (c) => (Math.min(n(c, 'applied'), 10) + Math.min(n(c, 'combined'), 5)) / 15,
  },
  {
    id: 'unbroken_chain', name: 'Unbroken Chain', action: 'Strike', element: 'none', modifier: 'Chain',
    hints: ['Do not let the rhythm of battle break…', 'Your killing rhythm is being recorded.'],
    update(c, e) {
      if (e.type === 'Kill') c.chain = e.sinceLastKillMs <= BALANCE.chainKillMs ? n(c, 'chain') + 1 : 1;
    },
    progress: (c) => n(c, 'chain') / 10,
  },
];
