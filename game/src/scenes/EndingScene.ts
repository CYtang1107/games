import Phaser from 'phaser';
import { sfx } from '../audio/player';
import { formatFightTime } from '../core/bosses';
import type { Ending } from '../core/finale';
import { lastInput } from '../game/inputMode';
import { PadEdges, type PadButton } from '../game/padMap';
import { session } from '../game/runtime';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { measureString, px, t, textRes, type MsgKey } from '../i18n';
import { reducedMotion } from './fx';
import { drawRing } from './gateArt';
import { readPad } from './pad';
import { paintRidge, paintSky, scatter } from './storyArt';

export interface EndingData {
  ending: Ending;
  /** This fight's time in ms. */
  ms: number;
  /** Essence the win paid (0 for a second win on one day). */
  essence: number;
}

/** How long a panel stays before the next one, unless a key moves it on. The card waits for the player. */
export const ENDING_PANEL_MS = 6500;
const FADE_MS = 700;
const PANELS = 3;
type G = Phaser.GameObjects.Graphics;

/**
 * After the choice: three painted panels, the card with the run's numbers, the thanks, and home. The win was
 * saved before this scene started. Any key, click, tap or pad button moves on; Esc or Start skips to the card.
 */
export class EndingScene extends Phaser.Scene {
  /** 0-2 the panels, 3 the card, 4 the thanks. */
  private step = 0;
  private info: EndingData = { ending: 'watch', ms: 0, essence: 0 };
  private finishing = false;
  private layer!: Phaser.GameObjects.Container;
  private line!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private nextHint!: Phaser.GameObjects.Text;
  private timer?: Phaser.Time.TimerEvent;
  private readonly padEdges = new PadEdges();
  private padReady = false;

  constructor() {
    super('ending');
  }

  init(data: EndingData): void {
    this.info = data;
    this.step = 0;
    this.finishing = false;
    this.padReady = false;
    this.timer = undefined;
  }

  /** The step on screen (0-2 panels, 3 card, 4 thanks), for the browser test. */
  get panelIndex(): number {
    return this.step;
  }

  /** The card's lines as shown, for the browser test. */
  cardText(): string[] {
    return this.layer.list.filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text).map((o) => o.text);
  }

  create(): void {
    this.scene.bringToTop();
    this.cameras.main.setBackgroundColor(0x05070f);
    this.cameras.main.resetFX();
    this.layer = this.add.container(0, 0);
    this.line = this.text(VIEW_W / 2, 214, '', 11, '#f1ead2', 400).setOrigin(0.5, 0).setDepth(10);
    this.hint = this.text(VIEW_W - 8, VIEW_H - 6, '', 8, '#8fa3b8').setOrigin(1, 1).setDepth(10);
    this.nextHint = this.text(8, VIEW_H - 6, t('intro.next'), 8, '#8fa3b8').setOrigin(0, 1).setDepth(10);
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') this.skip();
      else this.next();
    });
    this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x000000, 0.001).setOrigin(0).setDepth(-1).setInteractive()
      .on('pointerdown', () => this.next());
    this.show(0);
  }

  update(): void {
    this.hint.setText(this.step < PANELS ? t(lastInput() === 'pad' ? 'intro.skipPad' : 'intro.skip') : '');
    const just = this.padEdges.update(readPad(this)?.held ?? new Set<PadButton>());
    // Buttons still held from the choice do not count.
    if (!this.padReady) {
      this.padReady = true;
      return;
    }
    if (just.has('Start')) this.skip();
    else if (just.size > 0) this.next();
  }

  next(): void {
    if (this.finishing) return;
    if (this.step > PANELS) this.finish();
    else this.show(this.step + 1);
  }

  /** Straight to the card; from the card on, the same as any key. */
  skip(): void {
    if (this.finishing) return;
    if (this.step < PANELS) this.show(PANELS);
    else this.next();
  }

  /** Home, with the HUD back. */
  private finish(): void {
    this.finishing = true;
    this.timer?.remove();
    const done = () => {
      this.scene.setVisible(true, 'ui');
      this.scene.resume('ui');
      this.scene.stop();
      this.scene.wake('world', { outcome: 'FinaleWon', essence: this.info.essence });
    };
    if (reducedMotion()) return done();
    this.cameras.main.fadeOut(400, 5, 7, 15);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, done);
  }

  private text(x: number, y: number, s: string, size: number, color: string, wrap = 0): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, {
      fontFamily: 'Consolas, monospace', testString: measureString(), resolution: textRes(), fontSize: px(size), color, align: 'center',
      ...(wrap ? { wordWrap: { width: wrap, useAdvancedWrap: true } } : {}),
    });
  }

  private show(step: number): void {
    this.step = step;
    this.tweens.killAll();
    this.layer.removeAll(true);
    this.timer?.remove();
    const g = this.add.graphics();
    this.layer.add(g);
    const watch = this.info.ending === 'watch';
    if (step < PANELS) {
      const paint = watch ? [this.paintHandover, this.paintWalkHome, this.paintKeeper] : [this.paintStrike, this.paintShatter, this.paintDawn];
      paint[step]!.call(this, g);
      // A dark strip under the words: snow and dawn are too bright for pale text.
      const strip = this.add.graphics();
      this.layer.add(strip);
      strip.fillStyle(0x05070f, 0.8).fillRect(0, 208, VIEW_W, VIEW_H - 208);
      this.line.setText(t(`ending.${this.info.ending}${step + 1}` as MsgKey));
      this.timer = this.time.delayedCall(ENDING_PANEL_MS, () => this.next());
      if (step === 0) sfx(watch ? 'attune' : 'slam');
      else if (step === 1 && !watch) sfx('bossDie');
    } else {
      this.line.setText('');
      if (step === PANELS) this.paintCard(g);
      else this.paintThanks(g);
    }
    if (reducedMotion()) {
      this.layer.setAlpha(1);
      this.line.setAlpha(1);
      return;
    }
    this.layer.setAlpha(0);
    this.line.setAlpha(0);
    this.tweens.add({ targets: this.layer, alpha: 1, duration: FADE_MS });
    this.tweens.add({ targets: this.line, alpha: 1, duration: FADE_MS, delay: 250 });
  }

  // ---- the pictures ----

  /** A small standing figure, feet at (x, y). */
  private figure(g: G, x: number, y: number, coat: number, hair: number, scale = 1): void {
    const r = (dx: number, dy: number, w: number, h: number, c: number) => g.fillStyle(c).fillRect(x + dx * scale, y + dy * scale, w * scale, h * scale);
    r(-3, -14, 6, 10, coat);
    r(-3, -4, 2, 4, 0x1a1522);
    r(1, -4, 2, 4, 0x1a1522);
    r(-2, -19, 4, 5, 0xe8c9a0);
    r(-3, -21, 6, 3, hair);
  }

  private glow(x: number, y: number, r: number, color: number): G {
    const g = this.add.graphics();
    this.layer.add(g);
    for (let i = 5; i >= 1; i--) g.fillStyle(color, 0.07).fillCircle(x, y, (r * i) / 5);
    if (!reducedMotion()) this.tweens.add({ targets: g, alpha: 0.6, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    return g;
  }

  /** A full ring with a light inside. */
  private gate(x: number, y: number, rx: number, ry: number, inner: number, core: number): void {
    const g = this.add.graphics();
    this.layer.add(g);
    g.fillStyle(inner, 0.85).fillEllipse(x, y, rx * 2 - 8, ry * 2 - 8);
    g.fillStyle(core, 0.8).fillEllipse(x, y, rx * 0.5, ry * 2 - 26);
    drawRing(g, x, y, rx, ry, false);
  }

  private ground(g: G, y: number, color: number): void {
    g.fillStyle(color).fillRect(0, y, VIEW_W, VIEW_H - y);
  }

  /** Watch 1: two figures before the great ring, hands on it. */
  private paintHandover(g: G): void {
    paintSky(g, 0x080818, 0x241c44);
    paintRidge(g, 178, 34, 0x100e24, 5);
    this.ground(g, 190, 0x0b0a18);
    this.glow(240, 118, 110, 0x8a5cff);
    this.gate(240, 118, 58, 66, 0x2b1652, 0xb98cff);
    const f = this.add.graphics();
    this.layer.add(f);
    this.figure(f, 168, 202, 0x5a4a8a, 0xe4e4f0, 1.6);
    this.figure(f, 312, 202, 0x2f8a80, 0xbd6c4a, 1.6);
    // An arm each, reaching for the ring.
    f.fillStyle(0xe8c9a0).fillRect(173, 184, 9, 3).fillRect(298, 184, 9, 3);
  }

  /** Watch 2: snow, a long road, one figure and a lit window far off. */
  private paintWalkHome(g: G): void {
    paintSky(g, 0x0a1126, 0x33456b);
    paintRidge(g, 160, 44, 0x1c2744, 3);
    paintRidge(g, 188, 24, 0x2c3a5c, 11);
    this.ground(g, 184, 0xb9c7de);
    g.fillStyle(0xd9e4f2).fillRect(0, 184, VIEW_W, 3);
    // The road narrows toward the house.
    g.fillStyle(0x93a4c2).fillPoints([{ x: 60, y: 270 }, { x: 170, y: 270 }, { x: 366, y: 187 }, { x: 354, y: 187 }], true);
    g.fillStyle(0x2b1f24).fillRect(346, 164, 34, 22);
    g.fillStyle(0xe6eef8).fillTriangle(340, 164, 363, 148, 386, 164);
    g.fillStyle(0xffc56b).fillRect(352, 170, 7, 7).fillRect(368, 170, 7, 7);
    this.glow(363, 172, 40, 0xffb347);
    this.figure(g, 236, 204, 0x5a4a8a, 0xe4e4f0, 1.3);
    // Footprints back to the Gate.
    for (let i = 0; i < 6; i++) g.fillStyle(0x7f91b2).fillRect(222 - i * 15, 207 + i * 7 - (i % 2) * 3, 3, 2);
    const snow = this.add.graphics();
    this.layer.add(snow);
    for (const s of scatter(90, 21)) snow.fillStyle(0xffffff, 0.35 + s.r * 0.55).fillRect(Math.floor(s.x * VIEW_W), Math.floor(s.y * 210), s.r > 0.7 ? 2 : 1, s.r > 0.7 ? 2 : 1);
    if (!reducedMotion()) this.tweens.add({ targets: snow, y: 9, x: -4, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  /** Watch 3: the player alone before the Gate, and System frames all around. */
  private paintKeeper(g: G): void {
    g.fillStyle(0x03050c).fillRect(0, 0, VIEW_W, VIEW_H);
    this.ground(g, 190, 0x070b18);
    this.glow(240, 118, 100, 0x4aa8ff);
    this.gate(240, 118, 52, 62, 0x0e2c50, 0x8fd8ff);
    const f = this.add.graphics();
    this.layer.add(f);
    this.figure(f, 240, 206, 0x2f8a80, 0xbd6c4a, 1.8);
    for (const [x, y, w, h] of [[40, 52, 92, 54], [62, 124, 80, 40], [348, 46, 92, 46], [338, 108, 84, 58]] as const) {
      f.fillStyle(0x0b2a4a, 0.85).fillRect(x, y, w, h);
      f.lineStyle(1, 0x5fd0ff).strokeRect(x, y, w, h);
      f.fillStyle(0x163e66).fillRect(x + 1, y + 1, w - 2, 7);
      for (let i = 0; i * 9 + 14 < h - 4; i++) f.fillStyle(0x7fd0ff, 0.6).fillRect(x + 6, y + 14 + i * 9, (w - 14) * (0.45 + ((i * 7 + x) % 5) / 10), 2);
    }
  }

  /** Break 1: one bright blow against the ring. */
  private paintStrike(g: G): void {
    paintSky(g, 0x0c0714, 0x3a1c36);
    this.ground(g, 190, 0x120a16);
    this.glow(262, 112, 120, 0xffc45a);
    this.gate(262, 112, 60, 68, 0x2b1652, 0x7b45c8);
    const f = this.add.graphics();
    this.layer.add(f);
    this.figure(f, 164, 200, 0x2f8a80, 0xbd6c4a, 1.8);
    // The blade, its arc, and the crack it leaves.
    f.fillStyle(0xe8c9a0).fillRect(168, 176, 9, 3);
    f.lineStyle(3, 0xd8f0ff).lineBetween(177, 177, 208, 158);
    f.lineStyle(5, 0xfff0c0, 0.9).beginPath().arc(172, 168, 46, -1.5, 0.35).strokePath();
    f.lineStyle(2, 0xffffff).beginPath().arc(172, 168, 49, -1.3, 0.3).strokePath();
    f.lineStyle(2, 0xfff6d8).beginPath().moveTo(220, 150).lineTo(236, 132).lineTo(232, 118).lineTo(256, 104).lineTo(262, 80).lineTo(280, 66).strokePath();
    f.lineStyle(1, 0xffe08a).beginPath().moveTo(256, 104).lineTo(278, 112).lineTo(290, 136).strokePath();
  }

  /** Break 2: the ring flies apart, and the First Climber laughs. */
  private paintShatter(g: G): void {
    paintSky(g, 0x1c1030, 0xa8623c);
    paintRidge(g, 184, 26, 0x2a1830, 9);
    this.ground(g, 192, 0x1a0f1c);
    this.glow(240, 106, 130, 0xffe08a);
    const s = this.add.graphics();
    this.layer.add(s);
    scatter(46, 33).forEach((p, i) => {
      const a = (i / 46) * Math.PI * 2, r = 34 + p.r * 96;
      const x = 240 + Math.cos(a) * r, y = 106 + Math.sin(a) * r * 0.78, w = 4 + p.x * 9;
      // Long splinters, each turned its own way.
      const turn = p.y * Math.PI * 2, at = (d: number, len: number) => [x + Math.cos(turn + d) * len, y + Math.sin(turn + d) * len] as const;
      s.fillStyle(i % 3 === 0 ? 0xd9b8ff : i % 3 === 1 ? 0x9a93ae : 0xffe39a, 0.9)
        .fillTriangle(...at(0, w * 1.5), ...at(2.3, w * 0.7), ...at(-2.7, w * 0.8));
    });
    if (!reducedMotion()) {
      s.setScale(0.55).setPosition(240 * 0.45, 106 * 0.45);
      this.tweens.add({ targets: s, scale: 1, x: 0, y: 0, duration: 1800, ease: 'Expo.out' });
    }
    const f = this.add.graphics();
    this.layer.add(f);
    this.figure(f, 214, 206, 0x5a4a8a, 0xe4e4f0, 1.7);
    f.fillStyle(0xe8c9a0).fillRect(203, 172, 3, 11).fillRect(222, 172, 3, 11); // arms thrown up
    this.figure(f, 270, 206, 0x2f8a80, 0xbd6c4a, 1.7);
  }

  /** Break 3: dawn over the valley; the small gates grow faint. */
  private paintDawn(g: G): void {
    paintSky(g, 0x2a3a6e, 0xf0a860, 0.35);
    this.glow(330, 150, 80, 0xfff0b0);
    const h = this.add.graphics();
    this.layer.add(h);
    h.fillStyle(0xfff2c8).fillCircle(330, 150, 17);
    paintRidge(h, 172, 34, 0x4a4468, 5);
    paintRidge(h, 194, 28, 0x2c2c48, 9);
    this.ground(h, 200, 0x1e2236);
    const fade = this.add.graphics();
    this.layer.add(fade);
    [[70, 160], [128, 176], [190, 158], [258, 178], [388, 172], [430, 186]].forEach(([x, y], k) => {
      const a = 0.75 - k * 0.11;
      fade.fillStyle(0xb47cff, 0.25 * a).fillEllipse(x!, y!, 20, 26).fillStyle(0xd9b8ff, 0.7 * a).fillEllipse(x!, y!, 8, 13);
    });
    if (!reducedMotion()) this.tweens.add({ targets: fade, alpha: 0.35, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.figure(h, 150, 206, 0x2f8a80, 0xbd6c4a, 1.3);
    this.figure(h, 172, 206, 0x5a4a8a, 0xe4e4f0, 1.3);
  }

  /** The run in six lines. */
  private paintCard(g: G): void {
    const st = session().core.state;
    const watch = this.info.ending === 'watch';
    const col = watch ? 0x8fb4ff : 0xffc45a, ink = '#' + col.toString(16).padStart(6, '0');
    paintSky(g, 0x060a18, watch ? 0x16264a : 0x3a2436, 0.6);
    const x = 100, y = 30, w = VIEW_W - 200, h = 202;
    g.fillStyle(0x0c1526, 0.92).fillRect(x, y, w, h);
    g.lineStyle(1, col).strokeRect(x, y, w, h).lineStyle(1, col, 0.35).strokeRect(x + 3, y + 3, w - 6, h - 6);
    drawRing(g, VIEW_W / 2, y + 32, 14, 16, !watch, col, 0x4c4560);
    const add = (o: Phaser.GameObjects.Text) => { this.layer.add(o); return o; };
    add(this.text(VIEW_W / 2, y + 66, t(watch ? 'ending.titleWatch' : 'ending.titleBreak'), 13, ink)).setOrigin(0.5);
    const tally = (k: string) => String(st.tally?.[k] ?? 0);
    const rows: [MsgKey, string][] = [
      ['ending.level', String(st.player.level)], ['ending.days', String(st.world.day)], ['ending.kills', tally('kills')],
      ['ending.parries', tally('parries')], ['ending.crafts', tally('crafts')], ['ending.time', formatFightTime(this.info.ms)],
    ];
    rows.forEach(([key, value], i) => {
      const ry = y + 86 + i * 18;
      add(this.text(x + 30, ry, t(key), 9, '#aeccdf')).setOrigin(0, 0);
      add(this.text(x + w - 30, ry, value, 10, '#fff4d6')).setOrigin(1, 0);
      g.fillStyle(0x2a3a55).fillRect(x + 30, ry + 14, w - 60, 1);
    });
    sfx('rankUp');
  }

  private paintThanks(g: G): void {
    paintSky(g, 0x05070f, 0x161d36);
    paintRidge(g, 200, 40, 0x0d1428, 13);
    this.layer.add(this.text(VIEW_W / 2, 108, 'ASCENT', 22, '#ffe08a').setOrigin(0.5));
    this.layer.add(this.text(VIEW_W / 2, 142, t('ending.thanks'), 12, '#f1ead2').setOrigin(0.5));
  }
}
