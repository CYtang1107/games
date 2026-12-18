import { activeQuest, hasWeapon, questCount, type QuestId } from '../core/tutorial';
import type { GameState } from '../core/types';
import { bindings, keyLabel, moveLabel, type Action } from '../game/bindings';
import { lastInput } from '../game/inputMode';
import { t, type MsgKey } from '../i18n';

/** The pad button for each prompt, as the keys list shows them. */
const PAD: Partial<Record<Action | 'move', string>> = { move: 'LS', attack: 'A', guard: 'LB', roll: 'B', interact: 'X', system: 'Start' };

/** The key for an action from the player's own bindings, or the pad button when the pad was used last. */
export function promptKey(a: Action | 'move'): string {
  if (lastInput() === 'pad') return PAD[a] ?? a;
  const b = bindings();
  return a === 'move' ? moveLabel(b) : keyLabel(b[a][0]);
}

const KEY_OF: Record<QuestId, Action | 'move' | null> = {
  move: 'move', strike: 'attack', roll: 'roll', guard: 'guard', parry: 'guard', draw: 'interact', equip: 'system', kill: null, gate: 'interact',
};

/** The quest card's line, "[QUEST] Press Shift to roll", with progress for counted steps; null with no active quest. */
export function questLine(s: Readonly<GameState>, progress: { step: number; count: number }): string | null {
  const id = activeQuest(s);
  const c = questCount(s, progress);
  if (!id || !c) return null;
  const k = KEY_OF[id];
  const key = id === 'equip' && !hasWeapon(s) ? 'quest.equipGear' : (`quest.${id}` as MsgKey);
  const text = t(key, { key: k ? promptKey(k) : '', need: c.need });
  return `${t('quest.tag')} ${text}${c.need > 1 ? `   ${c.count}/${c.need}` : ''}`;
}

/** The short form for the pause journal: "[QUEST] Move 2/6". */
export function questShort(s: Readonly<GameState>, progress: { step: number; count: number }): string | null {
  const id = activeQuest(s);
  const c = questCount(s, progress);
  if (!id || !c) return null;
  return `${t('quest.tag')} ${t(`qn.${id}` as MsgKey)}${c.need > 1 ? ` ${c.count}/${c.need}` : ''}`;
}
