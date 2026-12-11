import type { UniqueContext, UniqueSkillDef } from '../../data/uniqueSkills';
import type { TrackedEvent } from '../events';
import type { Notice } from '../notices';
import type { UniqueState } from '../types';

const HINT_AT = [0.5, 0.8];

export function trackUnique(
  states: Record<string, UniqueState>,
  defs: readonly UniqueSkillDef[],
  e: TrackedEvent,
  ctx: UniqueContext,
): { unlocked: UniqueSkillDef[]; hints: Notice[] } {
  const unlocked: UniqueSkillDef[] = [];
  const hints: Notice[] = [];
  for (const def of defs) {
    const st = (states[def.id] ??= { counters: {}, hintsShown: 0, unlocked: false });
    if (st.unlocked) continue;
    def.update(st.counters, e, ctx);
    const p = def.progress(st.counters);
    if (p >= 1) {
      st.unlocked = true;
      unlocked.push(def);
      continue;
    }
    while (st.hintsShown < HINT_AT.length && p >= HINT_AT[st.hintsShown]!) {
      hints.push({ type: 'hint', uniqueId: def.id, text: def.hints[st.hintsShown as 0 | 1] });
      st.hintsShown += 1;
    }
  }
  return { unlocked, hints };
}
