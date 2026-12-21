import Phaser from 'phaser';
import { sfx, setAudioSettings } from '../audio/player';
import { readAudio, stepVolume, writeAudio, type AudioSettings } from '../audio/settings';
import { display, readBoardName, setDisplay, writeBoardName } from '../game/prefs';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { getLang, LANG_NAMES, measureString, nextLang, px, setLang, t, type MsgKey } from '../i18n';
import { reducedMotion } from './fx';
import { setFullscreen } from './fullscreen';
import {
  ACTIONS, bindings, clearSlot, keyLabel, keyNameFromCode, rebind, resetBindings, setBindings, type Action, type Slot,
} from '../game/bindings';
import { lastInput } from '../game/inputMode';
import { NavRepeat, navDir, PadEdges, type PadButton } from '../game/padMap';
import { readPad } from './pad';
import { session } from '../game/runtime';
import { activeQuest } from '../core/tutorial';
import { PanelFocus } from './panelFocus';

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
  /** The binding slot waiting for a key press, on the keys page. */
  private capture: { action: Action; slot: Slot } | null = null;
  /** A line under the keys table: what to press, or why a key was refused. */
  private status = '';
  private focus!: PanelFocus;
  private readonly padEdges = new PadEdges();
  private readonly navRepeat = new NavRepeat();
  /** The arrows were used: show the focus outline for keyboard players too. */
  private keysNav = false;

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
    this.capture = null;
    this.status = '';
  }

  create(): void {
    this.layer = this.add.container(0, 0);
    this.focus = new PanelFocus(this, this.layer, 50);
    this.keysNav = false;
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => this.onKey(e));
    // Fullscreen can change from outside (F11, Esc): keep the row honest.
    const redraw = () => this.draw();
    this.scale.on('enterfullscreen', redraw).on('leavefullscreen', redraw);
    this.events.once('shutdown', () => this.scale.off('enterfullscreen', redraw).off('leavefullscreen', redraw));
    this.draw();
    sfx('panelOpen');
  }

  update(time: number): void {
    const pad = readPad(this);
    const just = this.padEdges.update(pad?.held ?? new Set<PadButton>());
    const dir = this.navRepeat.step(pad ? navDir(pad) : null, time);
    if (just.has('B')) this.back();
    else if (!this.capture) {
      if (just.has('A')) this.focus.confirm();
      else if (dir) this.focus.move(dir);
    }
    if (this.scene.isActive()) this.focus.update(this.keysNav || lastInput() === 'pad');
  }

  /** Esc goes back; arrows move the focus and Enter or Space presses it; or a key for the waiting slot. */
  private onKey(e: KeyboardEvent): void {
    if (e.repeat && this.capture) return;
    const name = keyNameFromCode(e.keyCode, Phaser.Input.Keyboard.KeyCodes);
    if (name === 'ESC') {
      this.back();
      return;
    }
    if (this.capture) {
      this.captureKey(name);
      return;
    }
    const dir = ({ UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right' } as const)[name as 'UP'];
    if (dir) {
      this.keysNav = true;
      this.focus.move(dir);
    } else if (name === 'ENTER' || name === 'SPACE') {
      this.keysNav = true;
      this.focus.confirm();
    }
  }

  /** Back: from the keys page to the main page, else close. */
  back(): void {
    if (this.capture) {
      this.capture = null;
      this.status = '';
      this.draw();
      return;
    }
    if (this.page !== 'main') {
      this.page = 'main';
      this.focus.reset();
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
    this.text(28, 26, t(this.page === 'main' ? 'opt.title' : 'opt.keysTitle'), '#7de5da');
    const close = this.button(VIEW_W - 60, 26, t(this.page === 'main' ? 'ui.close' : 'opt.back'), () => this.back());
    if (close.x + close.width > VIEW_W - 28) close.setX(VIEW_W - 28 - close.width);
    if (this.page === 'main') this.drawMain();
    else this.drawKeys();
  }

  /** The keyboard table: each action with its main and second key; choose one, then press a key. */
  private drawKeys(): void {
    const b = bindings();
    const half = Math.ceil(ACTIONS.length / 2);
    for (const col of [0, 1]) {
      const x = 36 + col * 214;
      this.text(x + 78, 42, t('opt.colMain'), '#8fa3b8', 8);
      this.text(x + 140, 42, t('opt.colSecond'), '#8fa3b8', 8);
    }
    ACTIONS.forEach((a, i) => {
      const col = i < half ? 0 : 1;
      const x = 36 + col * 214;
      const y = 56 + (i % half) * 17;
      this.text(x, y, t(`bind.${a}` as MsgKey));
      for (const slot of [0, 1] as const) {
        const waiting = this.capture?.action === a && this.capture.slot === slot;
        const key = b[a][slot];
        const label = waiting ? '[ ... ]' : `[${key ? keyLabel(key) : ' - '}]`;
        const btn = this.button(x + 78 + slot * 62, y, label, () => {
          this.capture = { action: a, slot };
          this.status = t('opt.pressKey', { action: t(`bind.${a}` as MsgKey) });
          this.draw();
        }).setName(`bind:${a}:${slot}`);
        if (waiting) btn.setColor('#ffffff').setBackgroundColor('#2c4a66');
      }
    });
    this.text(36, 196, this.status || t('opt.mouseNote'), this.status ? '#ffe08a' : '#8fa3b8', 8).setWordWrapWidth(410, true);
    this.button(36, 214, t('opt.reset'), () => {
      resetBindings(this.store);
      this.capture = null;
      this.status = t('opt.resetDone');
      this.draw();
    }).setName('bind:reset');
    this.text(VIEW_W / 2, 232, t('opt.navHint'), '#8fa3b8', 8).setOrigin(0.5, 0);
  }

  /** While a slot waits: the pressed key goes there, unless it is reserved or another action has it. */
  private captureKey(name: string | null): void {
    const c = this.capture;
    if (!c || !name) return;
    const label = keyLabel(name);
    const r = name === 'BACKSPACE' || name === 'DELETE' ? clearSlot(bindings(), c.action, c.slot) : rebind(bindings(), c.action, c.slot, name);
    if (r.ok) {
      setBindings(r.value, this.store);
      this.capture = null;
      this.status = '';
      sfx('click');
    } else {
      this.status = r.reason === 'taken' ? t('opt.taken', { key: label, action: t(`bind.${r.by}` as MsgKey) })
        : r.reason === 'reserved' ? t('opt.reserved', { key: label }) : t('opt.mainNeeded');
    }
    this.draw();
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
      this.focus.reset();
      this.draw();
    });
    // The first-steps quests, for the game being played (not shown over the title screen).
    if (this.scene.isActive('ui')) {
      const s = session();
      const on = activeQuest(s.core.state) !== null;
      this.button(VALUE_X, row(t('opt.tutorial'), t(on ? 'opt.tutorialHint' : 'opt.tutorialNew')), onOff(on), () => {
        // Off is final for this save: the hint says only a new game turns it back on.
        if (on && s.core.endTutorial()) s.save();
        this.draw();
      });
    }
    // The name the Weekly Climb board shows (kept in the browser; off posts an anonymous tag).
    const named = readBoardName(this.store);
    this.button(VALUE_X, row(t('opt.boardName'), named ? undefined : t('opt.boardNameHint')), onOff(named), () => {
      writeBoardName(this.store, !named);
      this.draw();
    }).setName('opt:boardName');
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
