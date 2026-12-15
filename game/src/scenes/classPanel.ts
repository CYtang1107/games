import Phaser from 'phaser';
import { CALLING_CHANGE_COST, CALLING_COLORS, CALLINGS, callingEffects, type Calling } from '../core/classes';
import { rankInk } from '../core/progression';
import { rankIndex, type Rank } from '../core/types';
import { session } from '../game/runtime';
import { touch } from '../game/touch';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { t, type MsgKey } from '../i18n';
import type { PanelKit } from './gearTab';
import { skillKeyLabel } from './paths';

const ink = (c: number) => '#' + c.toString(16).padStart(6, '0');

export const callingName = (c: Calling): string => t(`class.${c}` as MsgKey);

/** A small picture for each path: a shield, a drawn bow, a four-point star. */
export function drawCallingIcon(g: Phaser.GameObjects.Graphics, c: Calling, x: number, y: number, s = 1): void {
  const col = CALLING_COLORS[c];
  g.lineStyle(Math.max(1, 2 * s), col);
  if (c === 'warden') {
    const pts = [[-8, -9], [8, -9], [8, 1], [0, 10], [-8, 1]].map(([dx, dy]) => new Phaser.Math.Vector2(x + dx! * s, y + dy! * s));
    g.fillStyle(col, 0.25).fillPoints(pts, true).strokePoints(pts, true);
    g.lineBetween(x, y - 6 * s, x, y + 5 * s).lineBetween(x - 5 * s, y - 2 * s, x + 5 * s, y - 2 * s);
  } else if (c === 'hunter') {
    g.beginPath().arc(x - 3 * s, y, 10 * s, -1.15, 1.15).strokePath();
    const ex = x - 3 * s + 10 * s * Math.cos(1.15), ey = 10 * s * Math.sin(1.15);
    g.lineStyle(1, col).lineBetween(ex, y - ey, ex, y + ey);
    g.lineStyle(Math.max(1, 2 * s), col).lineBetween(x - 9 * s, y, x + 9 * s, y);
    g.fillStyle(col).fillTriangle(x + 11 * s, y, x + 6 * s, y - 3 * s, x + 6 * s, y + 3 * s);
  } else {
    const r = 10 * s, q = 3 * s;
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 4;
      const d = i % 2 === 0 ? r : q;
      pts.push(new Phaser.Math.Vector2(x + d * Math.cos(a), y + d * Math.sin(a)));
    }
    g.fillStyle(col, 0.3).fillPoints(pts, true).strokePoints(pts, true);
    g.fillStyle(0xffffff).fillCircle(x, y, Math.max(1, 1.5 * s));
  }
}

export interface CallingPanelOptions {
  /** Changing an existing path (costs Essence, can be cancelled). */
  change: boolean;
  pick: (c: Calling) => void;
  cancel: () => void;
}

/** The class path choice: three cards, the recommended one marked; any can be taken. */
export function drawCallingPanel(k: PanelKit, o: CallingPanelOptions): void {
  const { scene, layer } = k;
  const core = session().core;
  const p = core.state.player;
  const shown: Rank = rankIndex(p.rank) < rankIndex('C') ? 'C' : p.rank;
  const recommended = core.recommendedCalling();
  const label = (x: number, y: number, s: string, color: string, width = 128, size = 9) => {
    const txt = k.text(x, y, s, color, size).setOrigin(0.5);
    if (txt.width > width) txt.setScale(width / txt.width, 1);
    return txt;
  };
  // Covers the screen and swallows clicks meant for what is underneath.
  layer.add(scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x070e20, 0.92).setInteractive());
  const title = o.change ? t('class.titleChange', { cost: CALLING_CHANGE_COST }) : t('class.title', { rank: p.rank });
  label(VIEW_W / 2, 30, title, o.change ? '#ffdc91' : rankInk(p.rank), 390, 13);
  CALLINGS.forEach((c, i) => {
    const x = 94 + i * 146;
    const col = CALLING_COLORS[c];
    const current = p.calling === c;
    const card = scene.add.rectangle(x, 138, 138, 168, current ? 0x1b2433 : 0x14253c).setStrokeStyle(c === recommended ? 2 : 1, col);
    layer.add(card);
    if (!current) {
      card.setInteractive({ useHandCursor: true })
        .on('pointerover', () => card.setFillStyle(0x243b54))
        .on('pointerout', () => card.setFillStyle(0x14253c))
        .on('pointerdown', () => o.pick(c));
    }
    if (!touch.active && !o.change) label(x - 56, 62, '[' + skillKeyLabel(i) + ']', ink(col), 20);
    if (c === recommended) label(x + 22, 62, t('class.recommended'), '#ffd75a', 80, 8);
    const g = scene.add.graphics();
    layer.add(g);
    g.fillStyle(col, 0.12).fillCircle(x, 86, 18).lineStyle(1, col, 0.6).strokeCircle(x, 86, 16);
    drawCallingIcon(g, c, x, 86);
    label(x, 114, callingName(c), ink(col), 128, 11);
    label(x, 128, t(`class.${c}Role` as MsgKey), '#ecf4ff');
    callingEffects(c, shown).forEach((e, j) => label(x, 146 + j * 13, t(`class.${e.key}` as MsgKey, { n: e.n }), '#c9ebff', 128, 8));
    g.fillStyle(col, 0.18).fillRect(x - 61, 192, 122, 22);
    label(x, 203, current ? t('class.current') : t('class.pick'), current ? '#a3b7cb' : ink(col), 110, 10);
  });
  label(VIEW_W / 2, 238, t('class.note', { cost: CALLING_CHANGE_COST }), '#bfcee0', 440, 8);
  if (o.change) {
    const cancel = k.button(VIEW_W - 28, 24, t('class.cancel'), o.cancel).setOrigin(1, 0);
    layer.bringToTop(cancel);
  }
}
