/** How long each achievement toast stays, slide in and out included. */
export const TOAST_MS = 3200;
export const SLIDE_MS = 240;

/** 1 = fully off screen to the right, 0 = in place. Eased in and out. */
export function toastSlide(ageMs: number): number {
  const edge = Math.min(ageMs, TOAST_MS - ageMs);
  if (edge >= SLIDE_MS) return 0;
  const k = Math.max(0, edge) / SLIDE_MS;
  return (1 - k) * (1 - k);
}

/** Achievement toasts, one at a time. Time stops while the toast is hidden (map or death screen). */
export class ToastQueue {
  private waiting: string[] = [];
  current: string | null = null;
  /** How long the current toast has been on screen. */
  age = 0;

  push(...ids: string[]): void {
    this.waiting.push(...ids);
  }

  step(dtMs: number, hidden: boolean): void {
    if (hidden) return;
    if (this.current !== null) {
      this.age += dtMs;
      if (this.age < TOAST_MS) return;
      this.current = null;
    }
    const next = this.waiting.shift();
    if (next !== undefined) {
      this.current = next;
      this.age = 0;
    }
  }
}
