import Phaser from 'phaser';
import { sfx, setAudioSettings } from '../audio/player';
import { readAudio, stepVolume, writeAudio, type AudioSettings } from '../audio/settings';
import { display, setDisplay } from '../game/prefs';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { getLang, LANG_NAMES, measureString, nextLang, px, setLang, t, type MsgKey } from '../i18n';
import { reducedMotion } from './fx';
import { setFullscreen } from './fullscreen';

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export interface SettingsData { store: Store }

const font = (base = 9, color = '#e8f5e0') => ({ fontFamily: 'Consolas, monospace', fontSize: px(base), color, testString: measureString(), resolution: 1 });
const LABEL_X = 44;
const VALUE_X = 230;

/**
 * Settings, drawn over the title screen or the System panel: fullscreen, sound, motion, language and
 * (page two) the keyboard bindings. Everything is kept in the browser, never in the save.
 * Closing emits `settingsClosed` on the game, so the scene underneath can redraw.
 */
export class SettingsScene extends Phaser.Scene {
  private store!: Store;
  private layer!: Phaser.GameObjects.Container;
  private page: 'main' | 'keys' = 'main';

  constructor() {
    super('settings');
  }

  /** Open over `from` (the title or the UI scene). */
  static open(from: Phaser.Scene, store: Store): void {
    if (from.scene.isActive('settings')) return;
    from.scene.launch('settings', { store } satisfies SettingsData);
    from.scene.bringToTop('settings');
  }

  init(data: SettingsData): void {
    this.store = data.store;
    this.page = 'main';
  }

  create(): void {
    this.layer = this.add.container(0, 0);
    this.input.keyboard!.on('keydown-ESC', () => this.back());
    // Fullscreen can change from outside (F11, Esc): keep the row honest.
    const redraw = () => this.draw();
    this.scale.on('enterfullscreen', redraw).on('leavefullscreen', redraw);
    this.events.once('shutdown', () => this.scale.off('enterfullscreen', redraw).off('leavefullscreen', redraw));
    this.draw();
    sfx('panelOpen');
  }

  /** Back: from the keys page to the main page, else close. */
  back(): void {
    if (this.page !== 'main') {
      this.page = 'main';
      this.draw();
      return;
    }
    sfx('panelClose');
    this.scene.stop();
    this.game.events.emit('settingsClosed');
  }

  private draw(): void {
    this.layer.removeAll(true);
    // Covers the screen, so clicks never reach the scene underneath.
    this.layer.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x080b1b, 0.78).setOrigin(0).setInteractive());
    const frame = this.add.graphics();
    frame.fillStyle(0x10192e).fillRect(20, 20, 440, 230).lineStyle(1, 0x60869a).strokeRect(20, 20, 440, 230);
    frame.fillStyle(0x1d3047).fillRect(21, 21, 438, 16);
    for (const x of [20, 460]) for (const y of [20, 250]) {
      frame.fillStyle(0xf4c37b).fillRect(x - 1, y - 1, 3, 3);
      frame.fillRect(x, y, x === 20 ? 10 : -10, 1).fillRect(x, y, 1, y === 20 ? 10 : -10);
    }
    this.layer.add(frame);
    this.text(28, 26, t('opt.title'), '#7de5da');
    const close = this.button(VIEW_W - 60, 26, t(this.page === 'main' ? 'ui.close' : 'opt.back'), () => this.back());
    if (close.x + close.width > VIEW_W - 28) close.setX(VIEW_W - 28 - close.width);
    this.drawMain();
  }

  private drawMain(): void {
    const audio = readAudio(this.store);
    const d = display();
    const onOff = (on: boolean) => `[ ${t(on ? 'opt.on' : 'opt.off')} ]`;
    let y = 48;
    const row = (label: string, hint?: string) => {
      this.text(LABEL_X, y, label);
      if (hint) this.text(VALUE_X + 70, y, hint, '#8fa3b8', 8);
      const at = y;
      y += 17;
      return at;
    };
    const fsOn = this.scale.isFullscreen || d.fullscreen;
    this.button(VALUE_X, row(t('opt.fullscreen'), t('opt.fsHint')), onOff(fsOn), () => {
      setFullscreen(this.game, !fsOn, this.store);
      this.draw();
    });
    const volume = (label: MsgKey, key: 'music' | 'sfx') => {
      const at = row(t(label, { v: Math.round(audio[key] * 100) }));
      this.button(VALUE_X, at, '[-]', () => this.changeAudio({ ...audio, [key]: stepVolume(audio[key], -1) }));
      this.button(VALUE_X + 24, at, '[+]', () => this.changeAudio({ ...audio, [key]: stepVolume(audio[key], 1) }));
    };
    volume('sys.music', 'music');
    volume('sys.sfx', 'sfx');
    this.button(VALUE_X, row(t('sys.sound'), t('opt.muteHint')), onOff(!audio.muted), () => this.changeAudio({ ...audio, muted: !audio.muted }));
    this.button(VALUE_X, row(t('opt.shake')), onOff(d.shake), () => {
      setDisplay({ ...d, shake: !d.shake }, this.store);
      this.draw();
    });
    const calm = reducedMotion();
    this.button(VALUE_X, row(t('opt.motion'), d.reduceMotion === null ? t('opt.followSystem') : undefined), onOff(calm), () => {
      setDisplay({ ...d, reduceMotion: !calm }, this.store);
      this.draw();
    });
    this.button(VALUE_X, row(t('opt.language')), `[ ${LANG_NAMES[getLang()]} ]`, () => {
      setLang(nextLang(getLang()), this.store);
      this.draw();
    });
    this.button(VALUE_X, row(t('opt.controls')), t('opt.changeKeys'), () => {
      this.page = 'keys';
      this.draw();
    });
    this.text(VIEW_W / 2, 232, t('opt.navHint'), '#8fa3b8', 8).setOrigin(0.5, 0);
  }

  private changeAudio(a: AudioSettings): void {
    writeAudio(this.store, a);
    setAudioSettings(a);
    this.draw();
  }

  private text(x: number, y: number, s: string, color = '#e8f5e0', size = 9): Phaser.GameObjects.Text {
    const txt = this.add.text(x, y, s, font(size, color));
    this.layer.add(txt);
    return txt;
  }

  private button(x: number, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const b = this.text(x, y, label, '#ffe08a').setInteractive({ useHandCursor: true });
    b.on('pointerover', () => b.setColor('#ffffff')).on('pointerout', () => b.setColor('#ffe08a'));
    b.on('pointerdown', () => {
      sfx('click');
      onClick();
    });
    return b;
  }
}
