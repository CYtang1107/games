import Phaser from 'phaser';
import { sfx } from '../audio/player';
import { lastInput } from '../game/inputMode';
import { PadEdges, type PadButton } from '../game/padMap';
import { session } from '../game/runtime';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { measureString, px, t, textRes, type MsgKey } from '../i18n';
import { reducedMotion } from './fx';
import { readPad } from './pad';

export interface IntroData {
  /** Replayed from the pause journal: close back to it instead of starting the world. */
  replay?: boolean;
}

/** How long a panel stays before the next one, unless a key moves it on. */
export const PANEL_MS = 4000;
const FADE_MS = 600;
const LINES: readonly MsgKey[] = ['intro.1', 'intro.2', 'intro.3', 'intro.4'];

/** A fixed scatter (so the stars stay put between panels and runs). */
function scatter(n: number, seed: number): { x: number; y: number; r: number }[] {
  let a = seed;
  const next = () => ((a = (a * 1103515245 + 12345) >>> 0) / 0x100000000);
  return Array.from({ length: n }, () => ({ x: next(), y: next(), r: next() }));
}

/**
 * The story intro: four short panels painted with Phaser graphics, played once before a new game's
 * world (and again from the pause journal). Any key, click, tap or pad button moves on; Esc or Start skips.
 */
export class IntroScene extends Phaser.Scene {
  private panel = 0;
  private replay = false;
  private finishing = false;
  private layer!: Phaser.GameObjects.Container;
  private line!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private timer?: Phaser.Time.TimerEvent;
  private readonly padEdges = new PadEdges();
  private padReady = false;

  constructor() {
    super('intro');
  }

  init(data?: IntroData): void {
    this.replay = data?.replay === true;
    this.panel = 0;
    this.finishing = false;
    this.padReady = false;
  }

  /** The panel on screen (0-3), for the e2e test. */
  get panelIndex(): number {
    return this.panel;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x05070f);
    this.cameras.main.resetFX();
    this.layer = this.add.container(0, 0);
    const font = { fontFamily: 'Consolas, monospace', testString: measureString(), resolution: textRes() };
    this.line = this.add.text(VIEW_W / 2, 214, '', { ...font, fontSize: px(11), color: '#f1ead2', align: 'center', wordWrap: { width: 400, useAdvancedWrap: true } })
      .setOrigin(0.5, 0).setDepth(10);
    this.hint = this.add.text(VIEW_W - 8, VIEW_H - 6, '', { ...font, fontSize: px(8), color: '#8fa3b8' }).setOrigin(1, 1).setDepth(10);
    this.add.text(8, VIEW_H - 6, t('intro.next'), { ...font, fontSize: px(8), color: '#5f7186' }).setOrigin(0, 1).setDepth(10);
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') this.finish();
      else this.next();
    });
    // Covers the screen, so a click or tap never reaches the journal underneath a replay.
    this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x000000, 0.001).setOrigin(0).setDepth(-1).setInteractive()
      .on('pointerdown', () => this.next());
    this.show(0);
  }

  update(): void {
    this.hint.setText(t(lastInput() === 'pad' ? 'intro.skipPad' : 'intro.skip'));
    const pad = readPad(this);
    const just = this.padEdges.update(pad?.held ?? new Set<PadButton>());
    // Buttons already held when the intro opened (the one that chose New game) do not count.
    if (!this.padReady) {
      this.padReady = true;
      return;
    }
    if (just.has('Start')) this.finish();
    else if (just.size > 0) this.next();
  }

  /** The next panel, or the world after the last one. */
  next(): void {
    if (this.finishing) return;
    if (this.panel >= LINES.length - 1) this.finish();
    else this.show(this.panel + 1);
  }

  /** Leave the intro: to the world (a new game) or back to the journal (a replay). */
  finish(): void {
    if (this.finishing) return;
    this.finishing = true;
    this.timer?.remove();
    const done = () => {
      if (this.replay) {
        this.scene.stop();
        this.game.events.emit('introClosed');
        return;
      }
      const s = session();
      s.core.markIntroSeen();
      s.save();
      this.scene.start('world');
      this.scene.launch('ui');
    };
    if (reducedMotion()) done();
    else {
      this.cameras.main.fadeOut(400, 5, 7, 15);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, done);
    }
  }

  private show(i: number): void {
    this.panel = i;
    this.layer.removeAll(true);
    this.tweens.killAll();
    const g = this.add.graphics();
    this.layer.add(g);
    [this.paintValley, this.paintGates, this.paintHouse, this.paintSystem][i]!.call(this, g);
    // The System frame carries its own line, so the caption under it stays empty.
    this.line.setText(i === 3 ? '' : t(LINES[i]!));
    const calm = reducedMotion();
    if (calm) {
      this.layer.setAlpha(1);
      this.line.setAlpha(1);
    } else {
      this.layer.setAlpha(0);
      this.line.setAlpha(0);
      this.tweens.add({ targets: this.layer, alpha: 1, duration: FADE_MS });
      this.tweens.add({ targets: this.line, alpha: 1, duration: FADE_MS, delay: 250 });
    }
    if (i === 3) sfx('skillNew');
    this.timer?.remove();
    this.timer = this.time.delayedCall(PANEL_MS, () => this.next());
  }

  private sky(g: Phaser.GameObjects.Graphics, top: number, bottom: number): void {
    const bands = 18;
    const a = Phaser.Display.Color.IntegerToColor(top);
    const b = Phaser.Display.Color.IntegerToColor(bottom);
    for (let k = 0; k < bands; k++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, bands - 1, k);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b)).fillRect(0, Math.floor((k * VIEW_H) / bands), VIEW_W, Math.ceil(VIEW_H / bands) + 1);
    }
    for (const s of scatter(70, 7)) {
      g.fillStyle(0xdfe8ff, 0.3 + s.r * 0.6).fillRect(Math.floor(s.x * VIEW_W), Math.floor(s.y * 150), 1, 1);
    }
  }

  /** Ridges: a jagged line of hills filled down to the bottom. */
  private ridge(g: Phaser.GameObjects.Graphics, base: number, height: number, color: number, seed: number): void {
    const pts = scatter(12, seed);
    const poly: Phaser.Types.Math.Vector2Like[] = [{ x: 0, y: VIEW_H }];
    pts.forEach((p, k) => poly.push({ x: (k / (pts.length - 1)) * VIEW_W, y: base - p.r * height }));
    poly.push({ x: VIEW_W, y: VIEW_H });
    g.fillStyle(color).fillPoints(poly, true);
  }

  /** 1. A night valley; a thin crack of light opens in the sky. */
  private paintValley(g: Phaser.GameObjects.Graphics): void {
    this.sky(g, 0x060a1c, 0x1b2546);
    this.ridge(g, 170, 50, 0x111a33, 3);
    this.ridge(g, 195, 30, 0x0a1124, 11);
    const crack = this.add.graphics();
    this.layer.add(crack);
    const x = VIEW_W / 2;
    crack.fillStyle(0xffe7a8, 0.12).fillEllipse(x, 70, 46, 110);
    crack.fillStyle(0xffe7a8, 0.25).fillEllipse(x, 70, 16, 90);
    for (let y = 22; y < 120; y += 2) {
      const dx = Math.round(Math.sin(y * 0.7) * 1.5);
      crack.fillStyle(0xfffbe6).fillRect(x + dx, y, 1, 2);
    }
    if (!reducedMotion()) {
      crack.setScale(1, 0.05).setPosition(0, 70 * 0.95);
      this.tweens.add({ targets: crack, scaleY: 1, y: 0, duration: 1600, ease: 'Sine.out', delay: 300 });
    }
  }

  /** 2. Many small gates glow along the hills. */
  private paintGates(g: Phaser.GameObjects.Graphics): void {
    this.sky(g, 0x0a0d24, 0x2a2350);
    this.ridge(g, 150, 40, 0x18183a, 5);
    this.ridge(g, 185, 35, 0x0f1029, 9);
    const glow = this.add.graphics();
    this.layer.add(glow);
    const spots = [[60, 150], [120, 168], [185, 140], [250, 162], [318, 146], [380, 170], [430, 150], [95, 190], [290, 192], [210, 186]];
    spots.forEach(([x, y], k) => {
      const c = k % 3 === 0 ? 0xb47cff : 0x6ec8ff;
      glow.fillStyle(c, 0.18).fillEllipse(x!, y!, 22, 28);
      glow.fillStyle(c, 0.55).fillEllipse(x!, y!, 9, 14);
      glow.fillStyle(0xffffff, 0.8).fillEllipse(x!, y!, 3, 7);
    });
    if (!reducedMotion()) this.tweens.add({ targets: glow, alpha: 0.6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  /** 3. A lantern-lit house and a small figure. */
  private paintHouse(g: Phaser.GameObjects.Graphics): void {
    this.sky(g, 0x070a18, 0x161d36);
    this.ridge(g, 175, 25, 0x0d1428, 13);
    g.fillStyle(0x101a14).fillRect(0, 196, VIEW_W, VIEW_H - 196);
    const hx = 196, hy = 196;
    g.fillStyle(0x2b1f24).fillRect(hx, hy - 46, 76, 46);
    g.fillStyle(0x3d2a2d).fillTriangle(hx - 8, hy - 46, hx + 38, hy - 76, hx + 84, hy - 46);
    g.fillStyle(0x1a1215).fillRect(hx + 30, hy - 26, 14, 26);
    g.fillStyle(0xffc56b).fillRect(hx + 9, hy - 36, 12, 10).fillRect(hx + 55, hy - 36, 12, 10);
    const lamp = this.add.graphics();
    this.layer.add(lamp);
    lamp.fillStyle(0xffb347, 0.12).fillCircle(hx + 92, hy - 30, 30);
    lamp.fillStyle(0xffb347, 0.25).fillCircle(hx + 92, hy - 30, 14);
    g.fillStyle(0x4b3a2a).fillRect(hx + 91, hy - 30, 2, 30);
    g.fillStyle(0xffe1a0).fillRect(hx + 89, hy - 34, 6, 6);
    // The figure: small, facing the hills.
    const fx = 312, fy = 196;
    g.fillStyle(0x1c2233).fillRect(fx - 3, fy - 14, 6, 10).fillRect(fx - 3, fy - 4, 2, 4).fillRect(fx + 1, fy - 4, 2, 4);
    g.fillStyle(0xe8c9a0).fillRect(fx - 2, fy - 19, 4, 5);
    if (!reducedMotion()) this.tweens.add({ targets: lamp, alpha: 0.7, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  /** 4. A blue System frame flickers on. */
  private paintSystem(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0x03050c).fillRect(0, 0, VIEW_W, VIEW_H);
    const frame = this.add.graphics();
    this.layer.add(frame);
    const x = 70, y = 70, w = VIEW_W - 140, h = 120;
    frame.fillStyle(0x0b2a4a, 0.85).fillRect(x, y, w, h);
    frame.lineStyle(1, 0x5fd0ff).strokeRect(x, y, w, h);
    frame.lineStyle(1, 0x2b7fb3).strokeRect(x + 3, y + 3, w - 6, h - 6);
    frame.fillStyle(0x163e66).fillRect(x + 1, y + 1, w - 2, 14);
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) frame.fillStyle(0xbff1ff).fillRect(cx! - 2, cy! - 2, 5, 5);
    const font = { fontFamily: 'Consolas, monospace', testString: measureString(), resolution: textRes() };
    const title = this.add.text(VIEW_W / 2, y + 3, 'SYSTEM', { ...font, fontSize: px(9), color: '#bff1ff' }).setOrigin(0.5, 0);
    const body = this.add.text(VIEW_W / 2, y + h / 2 + 6, t('intro.4'), { ...font, fontSize: px(11), color: '#e6fbff', align: 'center', wordWrap: { width: w - 30, useAdvancedWrap: true } }).setOrigin(0.5);
    this.layer.add([title, body]);
    if (!reducedMotion()) {
      frame.setAlpha(0);
      body.setAlpha(0);
      this.tweens.chain({
        targets: frame,
        tweens: [
          { alpha: 0.8, duration: 70 }, { alpha: 0.1, duration: 60 }, { alpha: 1, duration: 90 },
          { alpha: 0.3, duration: 50 }, { alpha: 1, duration: 120 },
        ],
      });
      this.tweens.add({ targets: body, alpha: 1, duration: 400, delay: 450 });
    }
  }
}
