import type Phaser from 'phaser';
import { achievementView, type AchievementView } from '../core/achievements';
import { session } from '../game/runtime';
import { getLang, localNames } from '../i18n';
import { loc } from './awakeningPanel';
import type { PanelKit } from './gearTab';

const COLS = 14;
const CELL = 24;
const PITCH = 28;
const GRID_X = 34;
const GRID_Y = 58;

/** The day an achievement unlocked, as YYYY-MM-DD in local time. */
function day(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * The System panel's Achievements tab: how many are unlocked, a grid of every achievement (locked ones
 * greyed, secret ones "???"), and the details of the one under the pointer or the pad focus.
 * Each cell is a clickable control, so the panel's pad focus moves over the grid like any other tab.
 */
export function drawAchievementsTab(kit: PanelKit, state: { selected: string | null }): void {
  const { scene, layer } = kit;
  const view = achievementView(session().core.state, getLang(), localNames());
  const got = view.filter((v) => v.at !== null).length;
  kit.text(34, 42, loc(`Unlocked ${got} / ${view.length}`, `已解锁 ${got} / ${view.length}`, `解除済み ${got} / ${view.length}`), '#7de5da');
  const bar = 160;
  layer.add(scene.add.rectangle(GRID_X + COLS * PITCH - bar - 4, 46, bar, 4, 0x2a3a58).setOrigin(0));
  layer.add(scene.add.rectangle(GRID_X + COLS * PITCH - bar - 4, 46, Math.round((bar * got) / view.length), 4, 0xffd257).setOrigin(0));

  const rows = Math.ceil(view.length / COLS);
  const infoY = GRID_Y + rows * PITCH + 4;
  layer.add(scene.add.rectangle(GRID_X - 3, infoY, COLS * PITCH + 2, 46, 0x162238).setOrigin(0));
  const name = kit.text(GRID_X + 4, infoY + 4, '', '#ffd257', 10);
  const desc = kit.text(GRID_X + 4, infoY + 18, '', '#c9ebff');
  const when = kit.text(GRID_X + 4, infoY + 31, '', '#8fa3bb');
  const show = (v: AchievementView): void => {
    state.selected = v.id;
    name.setText(v.name);
    desc.setText(v.desc);
    when.setText(v.at !== null
      ? loc(`Unlocked ${day(v.at)}`, `解锁于 ${day(v.at)}`, `${day(v.at)} に解除`)
      : loc('Locked', '未解锁', '未解除'));
  };

  view.forEach((v, i) => {
    const x = GRID_X + (i % COLS) * PITCH;
    const y = GRID_Y + Math.floor(i / COLS) * PITCH;
    const open = v.at !== null;
    const cell = scene.add.rectangle(x, y, CELL, CELL, open ? 0x2a3a58 : 0x121a2a).setOrigin(0)
      .setStrokeStyle(1, open ? 0xffd257 : 0x3a4656);
    cell.setInteractive({ useHandCursor: true }).setName(`ach:${v.id}`);
    const icon: Phaser.GameObjects.Image = scene.add.image(x + CELL / 2, y + CELL / 2, `icon_${v.icon}`);
    if (!open) icon.setTint(0x5a6270).setAlpha(0.55);
    cell.on('pointerover', () => show(v)).on('pointerdown', () => show(v));
    layer.add([cell, icon]);
  });
  show(view.find((v) => v.id === state.selected) ?? view[0]!);
}
