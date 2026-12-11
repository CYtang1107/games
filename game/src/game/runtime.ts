import type { Session } from './session';

let current: Session | null = null;

export function setSession(s: Session): void {
  current = s;
}

/** The running session. Scenes call this after BootScene has set it. */
export function session(): Session {
  if (!current) throw new Error('The game session has not started yet.');
  return current;
}
