import Phaser from 'phaser';
import { nearestTo, nextFocus, type Dir, type Rect } from '../game/focusNav';

type Clickable = Phaser.GameObjects.GameObject & { getBounds(): Phaser.Geom.Rectangle; visible: boolean };

/**
 * A pad (or arrow-key) focus over a panel that was built for the mouse. It does not change the panel:
 * the focusable controls are the interactive objects in `root` that listen for `pointerdown`, found
 * again each frame (panels redraw by rebuilding), and confirming fires that `pointerdown`, exactly what a
 * click does. The focused control gets a gold outline and its `pointerover` (hover colour, tips).
 */
export class PanelFocus {
  private current: Clickable | null = null;
  /** Where the focus was, so it lands on the nearest control after a redraw. */
  private at: { x: number; y: number } | null = null;
  private readonly box: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene, private readonly root: Phaser.GameObjects.Container, depth = 25) {
    this.box = scene.add.graphics().setDepth(depth);
  }

  /** Forget the focus (a panel opened or closed). */
  reset(): void {
    this.leave();
    this.current = null;
    this.at = null;
    this.box.clear();
  }

  /** Keep the focus on a live control and draw the outline (only when `show`). Call every frame. */
  update(show: boolean): void {
    const items = this.items();
    if (this.current && !items.includes(this.current)) this.current = null;
    if (!this.current && this.at && items.length) this.current = items[nearestTo(items.map(rect), this.at)] ?? null;
    this.box.clear();
    if (!show || !this.current) return;
    const r = rect(this.current);
    this.box.lineStyle(1, 0xffd75a).strokeRect(r.x - 2, r.y - 1, r.w + 4, r.h + 2);
    this.box.fillStyle(0xffd75a).fillRect(r.x - 3, r.y - 2, 2, 2).fillRect(r.x + r.w + 1, r.y + r.h - 1, 2, 2);
  }

  move(dir: Dir): void {
    const items = this.items();
    if (!items.length) return;
    const i = this.current ? items.indexOf(this.current) : -1;
    this.focus(items[i === -1 && this.at ? nearestTo(items.map(rect), this.at) : nextFocus(items.map(rect), i, dir)] ?? null);
  }

  /** Focus the open tab (its label is in <>), or else the panel's first control. */
  start(): void {
    const items = this.items();
    this.focus(items.find((o) => o instanceof Phaser.GameObjects.Text && /^<.*>$/.test(o.text)) ?? items[0] ?? null);
  }

  private focus(next: Clickable | null): void {
    if (next === this.current) return;
    this.leave();
    this.current = next;
    if (next) {
      const r = rect(next);
      this.at = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      next.emit('pointerover', this.scene.input.activePointer);
    }
  }

  /** Press the focused control; with nothing focused yet, focus the first one instead. */
  confirm(): void {
    if (!this.current) {
      this.move('down');
      return;
    }
    const c = this.current;
    c.emit('pointerdown', this.scene.input.activePointer, 0, 0, { stopPropagation: () => undefined });
  }

  /** The focused control, for the e2e test. */
  focused(): Phaser.GameObjects.GameObject | null {
    return this.current;
  }

  private leave(): void {
    if (this.current?.active) this.current.emit('pointerout', this.scene.input.activePointer);
  }

  private items(): Clickable[] {
    const out: Clickable[] = [];
    const walk = (list: Phaser.GameObjects.GameObject[]) => {
      for (const o of list) {
        if (o instanceof Phaser.GameObjects.Container) {
          if (o.visible) walk(o.list);
        } else if (o.input?.enabled && o.listenerCount('pointerdown') > 0 && (o as Clickable).visible !== false) {
          out.push(o as Clickable);
        }
      }
    };
    walk(this.root.list);
    return out;
  }
}

function rect(o: Clickable): Rect {
  const b = o.getBounds();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}
