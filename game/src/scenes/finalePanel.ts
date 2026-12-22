import { ENDINGS, type Ending } from '../core/finale';
import { VIEW_W } from '../game/tuning';
import { touch } from '../game/touch';
import { t } from '../i18n';
import type { PanelKit } from './gearTab';
import { drawRing } from './gateArt';
import { choiceKey } from './paths';

/** The last choice: take the watch, or break the Gate. */
export function drawFinaleChoice(k: PanelKit, pick: (e: Ending) => void): void {
  const { scene, layer } = k;
  const fit = (x: number, y: number, s: string, color: string, size: number, width: number) => {
    const line = k.text(x, y, s, color, size).setOrigin(0.5);
    if (line.width > width) line.setScale(width / line.width);
    return line;
  };
  fit(VIEW_W / 2, 50, t('finale.choice'), '#fff4d6', 11, 400);
  ENDINGS.forEach((ending, i) => {
    const x = 134 + i * 212;
    const col = ending === 'watch' ? 0x8fb4ff : 0xffc45a;
    const ink = '#' + col.toString(16).padStart(6, '0');
    const card = scene.add.rectangle(x, 138, 196, 140, 0x14253c).setStrokeStyle(1, col).setName(`finale:${ending}`);
    card.setInteractive({ useHandCursor: true })
      .on('pointerover', () => card.setFillStyle(0x243b54)).on('pointerout', () => card.setFillStyle(0x14253c))
      .on('pointerdown', () => pick(ending));
    layer.add(card);
    if (!touch.active) fit(x - 82, 78, choiceKey(i), ink, 9, 24);
    const g = scene.add.graphics();
    layer.add(g);
    // The Gate held shut in blue light, or the ring in pieces.
    if (ending === 'watch') g.fillStyle(0x25406f).fillEllipse(x, 112, 28, 34).fillStyle(0x9fc4ff, 0.8).fillEllipse(x, 112, 8, 26);
    else g.fillStyle(0xffe08a).fillTriangle(x - 2, 90, x + 6, 104, x - 1, 112).fillTriangle(x - 1, 112, x + 5, 112, x - 4, 134);
    drawRing(g, x, 112, 21, 24, ending === 'break');
    fit(x, 153, t(`finale.${ending}`), ink, 11, 180);
    k.text(x, 165, t(`finale.${ending}Note`), '#ecf4ff', 8).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(180, true);
  });
  fit(VIEW_W / 2, 230, t('finale.choiceFoot'), '#aeccdf', 8, 410);
}
