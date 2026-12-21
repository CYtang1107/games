import Phaser from 'phaser';
import { achievementById } from '../core/achievements';
import { sfx } from '../audio/player';
import { ToastQueue, toastSlide } from '../game/toastQueue';
import { VIEW_W } from '../game/tuning';
import { achievementName, measureString, px } from '../i18n';
import { loc } from './awakeningPanel';

const W = 150;
const H = 28;
/** Under the minimap (top right), clear of the boss HP bar in the top centre. */
const X = VIEW_W - W - 6;
const Y = 74;

/** The "Achievement unlocked" pop-up: slides in at the top right, one at a time, with a chime. */
export class AchievementToast {
  readonly queue = new ToastQueue();
  private readonly box: Phaser.GameObjects.Container;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly title: Phaser.GameObjects.Text;
  private readonly name: Phaser.GameObjects.Text;
  private shown: string | null = null;

  constructor(scene: Phaser.Scene) {
    const font = (size: number, color: string) => ({ fontFamily: 'Consolas, monospace', fontSize: px(size), color, testString: measureString(), resolution: 1 });
    const bg = scene.add.graphics();
    bg.fillStyle(0x0c1424, 0.94).fillRect(0, 0, W, H);
    bg.lineStyle(1, 0xc9a24a, 1).strokeRect(0.5, 0.5, W - 1, H - 1);
    bg.fillStyle(0x1b2638, 1).fillRect(4, 4, 20, 20);
    bg.lineStyle(1, 0xffd257, 1).strokeRect(4.5, 4.5, 19, 19);
    this.icon = scene.add.image(14, 14, 'icon_unknown');
    this.title = scene.add.text(29, 3, '', font(7, '#ffd257'));
    this.name = scene.add.text(29, 13, '', font(9, '#f4f0e0'));
    this.box = scene.add.container(X, Y, [bg, this.icon, this.title, this.name]).setDepth(40).setVisible(false);
    this.box.setName('achievementToast');
  }

  push(ids: string[]): void {
    this.queue.push(...ids);
  }

  /** Call every frame. `hidden` while a panel (the map, the death screen) or a boss entrance is up: the toast waits. */
  update(dtMs: number, hidden: boolean): void {
    this.queue.step(dtMs, hidden);
    const id = this.queue.current;
    if (id !== this.shown) {
      this.shown = id;
      const def = id ? achievementById(id) : undefined;
      if (def) {
        this.icon.setTexture(`icon_${def.icon}`);
        this.title.setText(loc('Achievement unlocked', '成就解锁', '実績解除'));
        this.name.setText(achievementName(def.id, def.name));
        sfx('achievement');
      }
    }
    this.box.setVisible(id !== null && !hidden);
    if (id !== null) this.box.x = X + Math.round(toastSlide(this.queue.age) * (W + 8));
  }

  /** What the toast shows, for tests: the achievement id or null. */
  get showing(): string | null {
    return this.box.visible ? this.shown : null;
  }
}
