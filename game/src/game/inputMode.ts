/** Which device the player used last: the keys help shows pad glyphs after a pad press. Not saved. */
export type InputMode = 'keys' | 'pad';

let mode: InputMode = 'keys';
let padSeen = false;

export const lastInput = (): InputMode => mode;
export function setLastInput(m: InputMode): void {
  mode = m;
}

/** True the first time a pad is seen this page load (for the "controller detected" line). */
export function firstPadSighting(): boolean {
  if (padSeen) return false;
  padSeen = true;
  return true;
}
export const padEverSeen = (): boolean => padSeen;
