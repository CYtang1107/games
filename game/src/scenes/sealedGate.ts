import type Phaser from 'phaser';
import { FINALE_SOULS, finaleMarks, finaleOpen, finaleWon, FINALE_TILE } from '../core/finale';
import type { GameState } from '../core/types';
import { inReach } from '../game/nearest';
import { TILE } from '../game/tuning';
import { t } from '../i18n';
import type { Light } from './lighting';
import { reducedMotion, type Fx } from './fx';
import { drawRing } from './gateArt';

const MARK_ON = [0xffd257, 0xc89bff, 0x7fe8ff] as const;
const RX = 21, RY = 24;

/** What the ring still waits for: "The First Gate is sealed. Missing: rank S, guardian souls 3/5." */
export function missingLine(s: Readonly<GameState>): string {
  const [rank, monarch, souls] = finaleMarks(s);
  const have = Array.from({ length: FINALE_SOULS }, (_, i) => i + 1).filter((n) => s.souls?.includes(n)).length;
  const list = [
    ...(rank ? [] : [t('finale.needRank')]), ...(monarch ? [] : [t('finale.needMonarch')]), ...(souls ? [] : [t('finale.needSouls', { n: have })]),
  ];
  return t('finale.missing', { list: list.join(t('finale.needRank') === 'rank S' ? ', ' : '、') });
}

/** The broken ring in the home region: three marks that light up, and a dark that wakes once all three are lit. */
export class SealedGate {
  readonly x = (FINALE_TILE.x + 0.5) * TILE;
  readonly y = (FINALE_TILE.y + 0.5) * TILE;
  private readonly cy = this.y - 14;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly core: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private key = '';

  constructor(private readonly scene: Phaser.Scene, private readonly fx: Fx) {
    this.glow = scene.add.image(this.x, this.cy, 'light').setDisplaySize(84, 84).setDepth(1.7).setVisible(false);
    this.core = scene.add.graphics().setDepth(1.8);
    this.ring = scene.add.graphics().setDepth(2);
    // Beside the ring: above it the name sat under the goal line, below it the player stands.
    this.label = scene.add.text(this.x - RX - 10, this.cy, t('finale.name'), {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffe394', backgroundColor: '#251c33', padding: { x: 2, y: 1 },
    }).setOrigin(1, 0.5).setDepth(6).setVisible(false);
  }

  /** Every frame: the label shows only close by; the marks are drawn again when one changes. */
  update(s: Readonly<GameState>, player: { x: number; y: number }): void {
    this.label.setVisible(inReach(player.x, player.y, this.x, this.y, 3 * TILE));
    if (this.label.text !== t('finale.name')) this.label.setText(t('finale.name'));
    const marks = finaleMarks(s);
    const key = marks.map(Number).join('') + (finaleWon(s) ? 'w' : '');
    if (key === this.key) return;
    this.key = key;
    this.draw(marks, finaleWon(s));
  }

  /** The ring lights its surroundings at night once it is open. */
  light(s: Readonly<GameState>): Light[] {
    return finaleOpen(s) ? [{ x: this.x, y: this.cy, radius: 58 }] : [];
  }

  private draw(marks: readonly boolean[], won: boolean): void {
    const open = marks.every(Boolean);
    const g = this.ring.clear();
    g.fillStyle(0x140f1c, 0.35).fillEllipse(this.x, this.y + 11, 58, 10);
    drawRing(g, this.x, this.cy, RX, RY, true, won ? 0xffe39a : 0x9a93ae, won ? 0xa9742c : 0x4c4560);
    // Two stones that fell out of the gaps.
    for (const [dx, dy] of [[31, 23], [-30, 25]] as const) {
      g.fillStyle(0x211b2f).fillRect(this.x + dx - 4, this.cy + dy - 3, 8, 6);
      g.fillStyle(won ? 0xa9742c : 0x6a6280).fillRect(this.x + dx - 3, this.cy + dy - 2, 6, 3);
    }
    // The three marks stand on the lintel over the ring's lower edge, where the player reads them.
    marks.forEach((on, i) => {
      const mx = this.x + (i - 1) * 13, my = this.cy + RY - 1;
      g.fillStyle(0x17111f).fillCircle(mx, my, 5);
      g.lineStyle(1, on ? 0xffffff : 0x6d6482).strokeCircle(mx, my, 5);
      g.fillStyle(on ? (won ? 0xffd257 : MARK_ON[i]!) : 0x3a3348).fillRect(mx - 2, my - 2, 4, 4);
      if (on) g.fillStyle(0xffffff).fillRect(mx - 1, my - 1, 2, 2);
    });
    const c = this.core.clear();
    this.scene.tweens.killTweensOf([this.core, this.glow]);
    this.core.setAlpha(1);
    this.glow.setVisible(open).setTint(won ? 0xffd257 : 0x9a5cff).setAlpha(0.7);
    c.fillStyle(open ? (won ? 0x5a3a10 : 0x24103f) : 0x120d1a, open ? 0.95 : 0.55).fillEllipse(this.x, this.cy, RX * 2 - 8, RY * 2 - 8);
    if (!open) return;
    c.fillStyle(won ? 0xffb93a : 0x7b45c8, 0.75).fillEllipse(this.x, this.cy, RX * 2 - 18, RY * 2 - 16);
    c.fillStyle(won ? 0xfff2c0 : 0xd9b8ff, 0.9).fillEllipse(this.x, this.cy, 10, RY * 2 - 26);
    if (!reducedMotion()) this.scene.tweens.add({ targets: [this.core, this.glow], alpha: 0.5, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.fx.burst(this.x, this.cy, won ? 0xffd257 : 0xb47cff);
  }
}
