import type { ClimbResult } from '../core/GameCore';
import { formatMs, recordFor, resetsIn, weekId, weekNumber } from '../core/weekly';
import { session } from '../game/runtime';
import { touch } from '../game/touch';
import { VIEW_W } from '../game/tuning';
import { t } from '../i18n';
import type { BoardRow, BoardView, SubmitOutcome } from '../platform/leaderboard';
import type { PanelKit } from './gearTab';
import { skillKeyLabel } from './paths';

export type TowerMode = 'endless' | 'weekly';

/** The Weekly Climb line: "Week 52 · resets in 3d 4h". */
export function weekLabel(now = Date.now()): string {
  const left = resetsIn(now);
  return t('weekly.label', { n: weekNumber(weekId(now)), d: left.d, h: left.h });
}

/** This week's local best, as a line. */
export function localBest(now = Date.now()): string {
  const rec = recordFor(session().core.state.weekly, weekId(now));
  return rec.best > 0 ? t('weekly.best', { n: rec.best, time: formatMs(rec.bestMs) }) : t('weekly.noBest');
}

/** The tower door: two cards, Endless and Weekly Climb, and the way to the weekly board. */
export function drawTowerChoice(k: PanelKit, pick: (m: TowerMode) => void, board: () => void): void {
  const { scene, layer } = k;
  const label = (x: number, y: number, s: string, color: string, width = 176, size = 9) => {
    const txt = k.text(x, y, s, color, size).setOrigin(0.5);
    if (txt.width > width) txt.setScale(width / txt.width, 1);
    return txt;
  };
  label(VIEW_W / 2, 29, t('tower.door'), '#ffe394', 300, 10);
  const cards: [TowerMode, number, string, string[]][] = [
    ['endless', 0xffd257, t('tower.endless'), [t('tower.endlessNote'), t('tower.endlessBest', { n: session().core.state.towerBest ?? 0 })]],
    ['weekly', 0x7fd0ff, t('weekly.name'), [weekLabel(), t('weekly.note'), localBest(), t('weekly.milestones')]],
  ];
  cards.forEach(([mode, col, title, lines], i) => {
    const x = 130 + i * 220;
    const ink = '#' + col.toString(16).padStart(6, '0');
    const card = scene.add.rectangle(x, 124, 196, 150, 0x14253c).setStrokeStyle(mode === 'weekly' ? 2 : 1, col).setName(`tower:${mode}`);
    card.setInteractive({ useHandCursor: true })
      .on('pointerover', () => card.setFillStyle(0x243b54))
      .on('pointerout', () => card.setFillStyle(0x14253c))
      .on('pointerdown', () => pick(mode));
    layer.add(card);
    if (!touch.active) label(x - 82, 58, '[' + skillKeyLabel(i) + ']', ink, 24);
    label(x, 68, title, ink, 150, 11);
    lines.forEach((line, j) => label(x, 90 + j * 15, line, j === 0 && mode === 'weekly' ? '#c9ebff' : '#ecf4ff', 180, 8));
    const g = scene.add.graphics();
    layer.add(g);
    g.fillStyle(col, 0.18).fillRect(x - 86, 172, 172, 20);
    label(x, 182, t('tower.enter'), ink, 160, 10);
  });
  const b = k.button(VIEW_W / 2, 212, t('weekly.board'), board).setOrigin(0.5, 0).setName('tower:board');
  layer.bringToTop(b);
}

export interface ClimbBoardState {
  week: string;
  status: 'loading' | 'ok' | 'offline';
  view: BoardView | null;
  /** The climb that just ended, when the board opened after one. */
  result: ClimbResult | null;
  posted: SubmitOutcome | null;
}

/** The weekly board: the top ten (rank, name, floor, time) with the player's own line highlighted. */
export function drawClimbBoard(k: PanelKit, st: ClimbBoardState): void {
  const { scene, layer } = k;
  k.text(28, 26, t('weekly.boardTitle', { n: weekNumber(st.week) }), '#7de5da', 10);
  let y = 44;
  if (st.result) {
    const over = t('weekly.over', { n: st.result.floor, time: formatMs(st.result.ms) }) + (st.result.stale ? '  ' + t('weekly.stale') : st.result.improved ? '  ' + t('weekly.newBest') : '');
    k.text(34, y, over, '#ffda87');
    y += 14;
  }
  k.text(34, y, localBest(), '#c9ebff');
  if (st.posted === 'posted') k.text(300, y, t('weekly.posted'), '#9be38f', 8);
  y += 18;
  const cols = [34, 64, 230, 300];
  [t('weekly.colRank'), t('weekly.colName'), t('weekly.colFloor'), t('weekly.colTime')].forEach((h, i) => k.text(cols[i]!, y, h, '#8fa3b8', 8));
  y += 13;
  if (st.status === 'loading') {
    k.text(34, y + 6, t('weekly.loading'), '#ffe08a');
    return;
  }
  if (st.status === 'offline' || !st.view || st.view.status !== 'ok') {
    k.text(34, y + 6, t('weekly.offline'), '#ffe08a');
    return;
  }
  const view = st.view;
  if (!view.rows.length && !view.mine) k.text(34, y + 6, t('weekly.empty'), '#bfcee0');
  const row = (rank: string, r: BoardRow, at: number) => {
    if (r.self) layer.add(scene.add.rectangle(30, at - 1, 330, 12, 0x2c4a66).setOrigin(0));
    const ink = r.self ? '#ffe08a' : '#e8f5e0';
    // Names come from other players: shown only as canvas text, never as HTML.
    [rank, r.name, 'F' + r.floor, formatMs(r.ms)].forEach((s, i) => k.text(cols[i]!, at, s, ink));
  };
  view.rows.forEach((r, i) => row(String(i + 1), r, y + i * 13));
  if (view.mine && view.rank === null) row('-', view.mine, y + Math.max(view.rows.length, 1) * 13 + 6);
}
