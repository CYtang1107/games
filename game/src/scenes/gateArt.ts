import type Phaser from 'phaser';

/** Pictures of the First Gate, shared by the ring at home, the arena and the ending. */
type G = Phaser.GameObjects.Graphics;

/** Points around the ring where stones stand, in order; the broken ring leaves some out. */
const STONES = 14;
/** The gaps of the broken ring at home. */
const GAPS = new Set([2, 9]);

/** A ring of standing stones, `rx` by `ry` px, centred on (x, y). `broken` leaves gaps and lets stones lean. */
export function drawRing(g: G, x: number, y: number, rx: number, ry: number, broken: boolean, light = 0x9a93ae, dark = 0x4c4560): void {
  // The stones grow with the ring.
  const s = rx / 21;
  for (let i = 0; i < STONES; i++) {
    if (broken && GAPS.has(i)) continue;
    const a = (i / STONES) * Math.PI * 2 - Math.PI / 2;
    const lean = broken && i % 4 === 1 ? 2 : 0;
    const px = Math.round(x + Math.cos(a) * rx) + lean, py = Math.round(y + Math.sin(a) * ry) + lean;
    const w = Math.round((i % 3 === 0 ? 8 : 7) * s), h = Math.round((i % 2 ? 7 : 8) * s), edge = Math.max(1, Math.round(3 * s));
    g.fillStyle(0x211b2f).fillRect(px - w / 2 - 1, py - h / 2 - 1, w + 2, h + 2);
    g.fillStyle(dark).fillRect(px - w / 2, py - h / 2, w, h);
    g.fillStyle(light).fillRect(px - w / 2, py - h / 2, w, edge).fillRect(px - w / 2, py - h / 2, Math.max(1, edge - 1), h - 2);
  }
}

/**
 * The tall Gate on the arena's north wall: `open` runs from 0 (shut) to 1 (wide open). (x, y) is the middle
 * of its foot. Drawn again whenever `open` changes.
 */
export function drawTallGate(g: G, x: number, y: number, open: number): void {
  const w = 64, h = 70;
  g.fillStyle(0x15101f).fillRect(x - w / 2 - 10, y - h - 4, w + 20, h + 4);
  // The dark behind the doors, and what comes through it.
  g.fillStyle(0x08040f).fillRect(x - w / 2, y - h, w, h);
  if (open > 0) {
    const gap = w * open;
    g.fillStyle(0x3b1d66).fillRect(x - gap / 2, y - h + 4, gap, h - 4);
    g.fillStyle(0x7b45c8, 0.8).fillRect(x - gap * 0.32, y - h + 8, gap * 0.64, h - 8);
    g.fillStyle(0xd9b8ff, 0.9).fillRect(x - gap * 0.12, y - h + 14, gap * 0.24, h - 14);
  }
  // Two doors that slide apart, with iron bands.
  const leaf = (w / 2) * (1 - open);
  for (const side of [-1, 1]) {
    const lx = side < 0 ? x - w / 2 : x + w / 2 - leaf;
    if (leaf < 1) continue;
    g.fillStyle(0x4a4058).fillRect(lx, y - h, leaf, h);
    g.fillStyle(0x5f5472).fillRect(lx, y - h, leaf, 3);
    for (const band of [16, 38, 60]) g.fillStyle(0xc9983e).fillRect(lx, y - h + band, leaf, 3);
  }
  // Pillars and lintel.
  for (const side of [-1, 1]) {
    const px = side < 0 ? x - w / 2 - 10 : x + w / 2;
    g.fillStyle(0x6d6482).fillRect(px, y - h - 4, 10, h + 4);
    g.fillStyle(0x9a90b0).fillRect(px, y - h - 4, 3, h + 4);
    g.fillStyle(0x3a3348).fillRect(px - 1, y - 6, 12, 6);
  }
  g.fillStyle(0x7a7092).fillRect(x - w / 2 - 12, y - h - 8, w + 24, 8);
  g.fillStyle(0xb0a6c6).fillRect(x - w / 2 - 12, y - h - 8, w + 24, 2);
  g.fillStyle(0xffd257).fillRect(x - 3, y - h - 7, 6, 6);
}

/** A banked lantern on a post: a low flame, one for each winter. (x, y) is its foot. */
export function drawLantern(g: G, x: number, y: number): void {
  g.fillStyle(0x1b1524).fillRect(x - 4, y - 1, 8, 3);
  g.fillStyle(0x5a4a38).fillRect(x - 1, y - 9, 2, 9);
  g.fillStyle(0x2a2130).fillRect(x - 4, y - 18, 8, 10);
  g.fillStyle(0xa8622a).fillRect(x - 3, y - 16, 6, 7);
  g.fillStyle(0xffc56b).fillRect(x - 1, y - 13, 2, 3);
  g.fillStyle(0x8a7a5a).fillRect(x - 4, y - 19, 8, 1);
}
