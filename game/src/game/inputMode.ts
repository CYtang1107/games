/** Which device the player used last: the keys help shows pad glyphs after a pad press. Not saved. */
export type InputMode = 'keys' | 'pad';

let mode: InputMode = 'keys';
let padSeen = false;
let padNoted = false;

export const lastInput = (): InputMode => mode;
export function setLastInput(m: InputMode): void {
  mode = m;
}

/** A pad is connected (called by whoever reads it). */
export function markPadSeen(): void {
  padSeen = true;
}
export const padEverSeen = (): boolean => padSeen;

/** True once per page load, for the "controller detected" System line. */
export function firstPadSighting(): boolean {
  if (padNoted) return false;
  padNoted = true;
  return true;
}
