/** Controller vibration: a short tap for a hit, a longer push for a heavy blow. Pads without a motor ignore it. */
interface Motor { playEffect?(type: string, o: { duration: number; weakMagnitude: number; strongMagnitude: number }): Promise<unknown> }
type Pads = readonly ({ connected: boolean; vibrationActuator?: Motor | null } | null)[];

const livePads = (): Pads => (typeof navigator === 'undefined' ? [] : ((navigator.getGamepads?.() ?? []) as unknown as Pads));

export function rumble(strong: boolean, pads: Pads = livePads()): void {
  const motor = pads.find((p) => p?.connected)?.vibrationActuator;
  // The browser refuses while the page is in the background; that is fine.
  motor?.playEffect?.('dual-rumble', strong
    ? { duration: 200, weakMagnitude: 0.5, strongMagnitude: 0.8 }
    : { duration: 110, weakMagnitude: 0.5, strongMagnitude: 0.25 })?.catch(() => undefined);
}
