/** Seeded pseudo-random generator (mulberry32). `state` can be saved and restored. */
export class Rng {
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max], both inclusive. */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new Error(`int() needs integer bounds with min <= max, got ${min}..${max}`);
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('pick from empty list');
    return items[Math.floor(this.next() * items.length)] as T;
  }

  weighted<T>(entries: readonly { item: T; weight: number }[]): T {
    const usable = (w: number): boolean => Number.isFinite(w) && w > 0;
    const total = entries.reduce((sum, e) => sum + (usable(e.weight) ? e.weight : 0), 0);
    if (total <= 0) throw new Error('weighted pick needs a positive total weight');
    let r = this.next() * total;
    let last = -1;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]!;
      if (!usable(e.weight)) continue;
      last = i;
      r -= e.weight;
      if (r < 0) return e.item;
    }
    return entries[last]!.item;
  }
}
