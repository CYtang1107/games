import Phaser from 'phaser';
import { freeSlots } from '../core/items/gear';
import { xpToNext } from '../core/progression';
import { exportSave, importSave } from '../core/save';
import { STATS, type StatId } from '../core/types';
import { BALANCE } from '../data/balance';
import { clockText, dayFraction, isNight } from '../game/daylight';
import { activityName, materialName, noticeText, rarityWord, tomeLabel } from '../game/noticeText';
import { playScene, session, type DeathInfo, type MapMarker, type PlayScene } from '../game/runtime';
import { openSaveDialog } from '../game/saveDialog';
import { touch } from '../game/touch';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { readZoom, stepZoom, writeZoom } from '../game/zoom';
import { getLang, LANG_NAMES, measureString, nextLang, textRes, px, setLang, shrineName, t, type MsgKey } from '../i18n';
import { translateRefusal } from '../i18n/refusals';
import { drawMarkers, MARKER_COLORS, paintMap } from './mapPainter';
import { restartWith } from './restart';

const FONT = { fontFamily: 'monospace', fontSize: '9px', color: '#e8f5e0', resolution: 2 };
/** Text style at a base size; Chinese and Japanese are drawn one pixel larger. */
const font = (base = 9) => ({ ...FONT, fontSize: px(base), testString: measureString(), resolution: textRes() });
const LOG_LINES = 6;
const LOG_LIFE_MS = 9000;
const HK_W = 40;
const HK_H = 14;
const HK_Y = VIEW_H - 20;
const hkX = (i: number) => VIEW_W / 2 - 2 * HK_W - 6 + i * (HK_W + 4);
const MM_W = 96;
const MM_H = 64;
const MM_X = VIEW_W - MM_W - 6;
const MM_Y = 6;

/** The controls list at the side. Kept in the browser (like zoom), not in the save. */
const KEYS_HIDDEN_KEY = 'ascent.keysHidden';
const KEY_LINES: readonly [string, MsgKey][] = [
  ['WASD', 'keys.move'], ['LMB/Space', 'keys.attack'], ['RMB/Q', 'keys.guard'], ['Shift', 'keys.roll'], ['E', 'keys.interact'],
  ['1-4', 'keys.skills'], ['Tab', 'keys.system'], ['M', 'keys.map'], ['Wheel', 'keys.zoom'], ['H', 'keys.hide'],
];

type Panel ='none' | 'system' | 'anvil' | 'map' | 'death';
type AnvilTab = 'craft' | 'tomes' | 'shop';

export class UIScene extends Phaser.Scene {
  private bars!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private bossText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private hotkeyText: Phaser.GameObjects.Text[] = [];
  private log: { text: string; at: number }[] = [];
  private panel: Panel = 'none';
  private anvilTab: AnvilTab = 'craft';
  private selectedTome: string | null = null;
  private death: DeathInfo | null = null;
  private deathPick = 0;
  private panelLayer!: Phaser.GameObjects.Container;
  private panelDirty = false;
  private lastPlay: PlayScene | null = null;
  /** On-screen touch pads. They sit above the panels, so they stop taking taps while a panel is open. */
  private pads: Phaser.GameObjects.Arc[] = [];
  private keysText!: Phaser.GameObjects.Container;
  private clock!: Phaser.GameObjects.Text;
  private keysHidden = false;
  private minimap!: Phaser.GameObjects.Image;
  private minimapBox!: Phaser.GameObjects.Rectangle;
  private mapMarks!: Phaser.GameObjects.Graphics;
  private bigMarks!: Phaser.GameObjects.Graphics;
  private mapVersion = -1;
  private mapPlay: PlayScene | null = null;
  private bigMap: { x: number; y: number; scale: number } | null = null;

  constructor() {
    super('ui');
  }

  create(): void {
    this.log = [];
    this.panel = 'none';
    this.anvilTab = 'craft';
    this.selectedTome = null;
    this.death = null;
    this.deathPick = 0;
    this.lastPlay = null;
    this.pads = [];
    this.mapVersion = -1;
    this.mapPlay = null;
    this.bigMap = null;
    this.bars = this.add.graphics();
    this.status = this.add.text(8, 22, '', font());
    this.bossText = this.add.text(VIEW_W / 2, 4, '', { ...font(), color: '#ffb0b0' }).setOrigin(0.5, 0);
    this.promptText = this.add.text(VIEW_W / 2, VIEW_H - 40, '', { ...font(10), color: '#ffe08a' }).setOrigin(0.5);
    this.logText = this.add.text(8, VIEW_H - 50, '', { ...font(), wordWrap: { width: 300, useAdvancedWrap: true } }).setOrigin(0, 1).setDepth(15);
    this.hotkeyText = [0, 1, 2, 3].map((i) => {
      const t = this.add.text(hkX(i) + 3, HK_Y + 2, '', font()).setDepth(1);
      // Clicking or tapping a hotkey box casts it.
      this.add.zone(hkX(i), HK_Y, HK_W, HK_H).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerdown', () => { if (this.panel === 'none') touch.skillPressed = i; });
      return t;
    });
    this.panelLayer = this.add.container(0, 0).setDepth(10);
    // Minimap, top right. Clicking or tapping it opens the full map.
    this.minimapBox = this.add.rectangle(MM_X - 1, MM_Y - 1, MM_W + 2, MM_H + 2, 0x05080f, 0.75).setOrigin(0).setStrokeStyle(1, 0x7fd0ff, 0.6);
    this.minimap = this.add.image(MM_X, MM_Y, '__DEFAULT').setOrigin(0).setVisible(false);
    this.mapMarks = this.add.graphics();
    this.bigMarks = this.add.graphics().setDepth(12);
    this.add.zone(MM_X, MM_Y, MM_W, MM_H).setOrigin(0).setInteractive({ useHandCursor: true })
      // Hidden under other panels, so only open the map from play (or close it from the map).
      .on('pointerdown', () => { if (this.panel === 'none' || this.panel === 'map') this.toggle('map'); });

    const kb = this.input.keyboard!;
    kb.addKey('TAB').on('down', () => this.toggle('system'));
    kb.addKey('I').on('down', () => this.toggle('system'));
    kb.addKey('M').on('down', () => this.toggle('map'));

    // The in-game clock, at the edge under the minimap.
    this.clock = this.add.text(VIEW_W - 6, MM_Y + MM_H + 3, '', font()).setOrigin(1, 0).setDepth(5);
    // Right-click guards, so the browser's menu stays shut over the game.
    this.input.mouse?.disableContextMenu();

    // The controls list, under the minimap. Keyboard players only: touch has labelled buttons.
    this.keysHidden = session().saveStore.getItem(KEYS_HIDDEN_KEY) === '1';
    this.buildKeysList();
    kb.addKey('H').on('down', () => {
      if (this.panel !== 'none') return;
      this.keysHidden = !this.keysHidden;
      try {
        session().saveStore.setItem(KEYS_HIDDEN_KEY, this.keysHidden ? '1' : '');
      } catch {
        // Storage is full or blocked: the choice just is not remembered.
      }
    });
    kb.addKey('ESC').on('down', () => { if (this.panel !== 'none') this.toggle(this.panel); });
    // Zoom the world (not the HUD): + / - (with or without the numpad) or the mouse wheel, only during play.
    const zoomBy = (dir: 1 | -1) => {
      if (this.panel !== 'none') return;
      const s = session();
      const next = stepZoom(readZoom(s.saveStore), dir);
      writeZoom(s.saveStore, next);
      playScene()?.applyZoom(next);
    };
    for (const k of ['PLUS', 'NUMPAD_ADD']) kb.addKey(k).on('down', () => zoomBy(1));
    for (const k of ['MINUS', 'NUMPAD_SUBTRACT']) kb.addKey(k).on('down', () => zoomBy(-1));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { if (dy !== 0) zoomBy(dy < 0 ? 1 : -1); });
    const openAnvil = () => this.toggle('anvil');
    const onDied = (info: DeathInfo) => this.openDeath(info);
    this.game.events.on('openAnvil', openAnvil);
    this.game.events.on('playerDied', onDied);
    this.events.once('shutdown', () => {
      this.game.events.off('openAnvil', openAnvil);
      this.game.events.off('playerDied', onDied);
    });

    // The death screen: 1-9 picks a shrine; arrows or W/S move; Enter, Space or E wakes there.
    ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE']
      .forEach((k, i) => kb.addKey(k).on('down', () => this.chooseShrine(i)));
    for (const k of ['UP', 'W']) kb.addKey(k).on('down', () => this.moveDeathPick(-1));
    for (const k of ['DOWN', 'S']) kb.addKey(k).on('down', () => this.moveDeathPick(1));
    for (const k of ['ENTER', 'SPACE', 'E']) kb.addKey(k).on('down', () => this.chooseShrine(this.deathPick));

    this.addTouchControls();
  }

  /** The controls list under the minimap. Rebuilt when the language changes, since its width changes. */
  private buildKeysList(): void {
    this.keysText?.destroy();
    const keyCol = this.add.text(4, 3, KEY_LINES.map(([k]) => k).join('\n'), { ...font(), color: '#ffe08a' });
    const whatCol = this.add.text(keyCol.width + 10, 3, KEY_LINES.map(([, what]) => t(what)).join('\n'), { ...font(), color: '#c8d8e0' });
    const boxW = keyCol.width + 10 + whatCol.width + 4;
    const boxH = Math.max(keyCol.height, whatCol.height) + 6;
    const backing = this.add.rectangle(0, 0, boxW, boxH, 0x05080f, 0.6).setOrigin(0);
    this.keysText = this.add.container(VIEW_W - 6 - boxW, MM_Y + MM_H + 18, [backing, keyCol, whatCol]).setDepth(5);
  }

  /** Switch to the next language and redraw everything that shows text. Public for the e2e test. */
  cycleLang(): void {
    setLang(nextLang(getLang()), session().saveStore);
    for (const txt of [this.status, this.bossText, this.logText, this.clock, this.promptText, ...this.hotkeyText]) {
      txt.style.testString = measureString();
      txt.setResolution(textRes());
      txt.setFontSize(px(txt === this.promptText ? 10 : 9));
    }
    this.buildKeysList();
    this.drawPanel();
  }

  update(time: number): void {
    const play = playScene();
    if (!play?.player) return;
    if (play !== this.lastPlay) {
      // Moving between home and a gate closes any open panel.
      this.lastPlay = play;
      if (this.panel !== 'none' && this.panel !== 'death') this.toggle(this.panel);
    }
    const s = session();
    for (const n of s.drain()) {
      const line = noticeText(n);
      if (line) this.log.push({ text: t('log.system', { line }), at: time });
      if (n.type !== 'xp') this.panelDirty = true;
    }
    this.log = this.log.filter((l) => time - l.at < LOG_LIFE_MS).slice(-LOG_LINES);
    // Over a panel the log shrinks to the last two lines on a dark backing, so refusals stay readable.
    const open = this.panel !== 'none';
    // Anchored at its bottom edge so long lines grow upward, never over the prompt or hotkeys.
    this.logText.setPosition(8, open ? VIEW_H - 22 : VIEW_H - 50);
    this.logText.setBackgroundColor(open ? '#0c1424' : '');
    this.logText.setText(this.log.slice(open ? -2 : 0).map((l) => l.text).join('\n'));
    // Nothing happens while the map is open, and the log would cover its legend.
    this.logText.setVisible(this.panel !== 'map' && this.panel !== 'death');

    const st = s.core.state;
    const p = st.player;
    const hud = play.hud();
    this.bars.clear();
    this.bar(8, 8, 120, 6, hud.hp / hud.maxHp, 0xd04040);
    this.bar(8, 16, 120, 3, p.xp / xpToNext(p.level), 0x7fd0ff);
    const where = st.world.activeGate ? t('hud.inGate') : t('hud.day', { day: st.world.day });
    const points = p.statPoints > 0 ? t('hud.points', { n: p.statPoints, key: touch.active ? 'SYS' : 'Tab' }) : '';
    this.status.setText(t('hud.status', { level: p.level, rank: p.rank, hp: Math.ceil(hud.hp), maxHp: hud.maxHp, where, points }));

    if (hud.boss) {
      this.bar(VIEW_W / 2 - 80, 16, 160, 5, hud.boss.hp / hud.boss.maxHp, 0xc03030);
      this.bossText.setText(hud.boss.name);
    } else {
      this.bossText.setText('');
    }

    hud.hotkeys.forEach((h, i) => {
      this.bars.fillStyle(0x000000, 0.55).fillRect(hkX(i), HK_Y, HK_W, HK_H);
      if (!h.empty) this.bars.fillStyle(0x7fd0ff, h.ready >= 1 ? 0.45 : 0.2).fillRect(hkX(i), HK_Y, HK_W * Phaser.Math.Clamp(h.ready, 0, 1), HK_H);
      this.hotkeyText[i]!.setText(h.label).setColor(h.empty ? '#6a7a88' : '#e8f5e0');
    });

    this.updateMap(play, time);
    this.keysText.setVisible(!touch.active && !this.keysHidden && this.panel === 'none');
    const f = dayFraction(s.nextDayInMs);
    this.clock.setText(t('hud.clock', { day: st.world.day, time: clockText(f) })).setColor(isNight(f) ? '#9ab8ff' : '#ffe08a')
      .setVisible(this.panel === 'none');
    this.promptText.setText(open ? '' : hud.prompt);
    if (this.panelDirty && open) this.drawPanel();
    this.panelDirty = false;
    if (touch.systemPressed) {
      touch.systemPressed = false;
      this.toggle('system');
    }
    if (touch.mapPressed) {
      touch.mapPressed = false;
      this.toggle('map');
    }
  }

  private bar(x: number, y: number, w: number, h: number, frac: number, color: number): void {
    this.bars.fillStyle(0x000000, 0.6).fillRect(x, y, w, h);
    this.bars.fillStyle(color).fillRect(x, y, w * Phaser.Math.Clamp(frac, 0, 1), h);
  }

  private updateMap(play: PlayScene, time: number): void {
    const view = play.mapView();
    if (play !== this.mapPlay || view.version !== this.mapVersion) {
      this.mapPlay = play;
      this.mapVersion = view.version;
      const key = paintMap(this, view);
      const sc = Math.min(MM_W / view.grid.width, MM_H / view.grid.height);
      this.minimap.setTexture(key).setScale(sc).setVisible(true)
        .setPosition(MM_X + (MM_W - view.grid.width * sc) / 2, MM_Y + (MM_H - view.grid.height * sc) / 2);
      if (this.panel === 'map') this.drawPanel();
    }
    // Panels cover the middle of the screen; the minimap hides under them instead of poking over a corner.
    const shown = this.panel === 'none';
    this.minimapBox.setVisible(shown);
    this.minimap.setVisible(shown);
    this.mapMarks.clear();
    if (shown) drawMarkers(this.mapMarks, view, this.minimap.x, this.minimap.y, this.minimap.scaleX, time, 2);
    this.bigMarks.clear();
    if (this.panel === 'map' && this.bigMap) drawMarkers(this.bigMarks, view, this.bigMap.x, this.bigMap.y, this.bigMap.scale, time, 4);
  }

  /** The full map: the same painted terrain, large, with a legend. */
  private drawMapPanel(): void {
    const play = playScene();
    if (!play?.player) return;
    const view = play.mapView();
    const key = paintMap(this, view);
    const w = view.grid.width;
    const h = view.grid.height;
    const scale = Math.min((VIEW_W - 60) / w, (VIEW_H - 92) / h);
    const x = Math.round(VIEW_W / 2 - (w * scale) / 2);
    const y = 38;
    this.text(28, 24, view.title, '#ffe08a'); // text() adds itself to panelLayer
    this.panelLayer.add(this.add.image(x, y, key).setOrigin(0).setScale(scale));
    this.bigMap = { x, y, scale };

    const legend: [MapMarker['kind'] | 'you', string][] = [
      ['you', t('map.you')], ['gate', t('map.gate')], ['trial', t('map.trial')], ['anvil', t('map.anvil')], ['shrine', t('map.shrine')],
      ['shrine_off', t('map.shrineOff')], ['ore', t('map.ore')], ['spent', t('map.spent')], ['portal', t('map.portal')],
      ['clear', t('map.clearPortal')], ['boss', t('map.boss')],
    ];
    const g = this.add.graphics();
    this.panelLayer.add(g);
    let lx = 28;
    let ly = VIEW_H - 50;
    for (const [kind, label] of legend) {
      const t = this.text(0, ly, label);
      if (lx + 8 + t.width > VIEW_W - 28) {
        lx = 28;
        ly += 11;
        t.setY(ly);
      }
      g.fillStyle(kind === 'you' ? 0xffffff : MARKER_COLORS[kind]).fillRect(lx, ly + 2, 5, 5);
      t.setX(lx + 8);
      lx += t.width + 18;
    }
  }

  private toggle(p: Panel): void {
    if (this.panel === 'death') return; // only choosing a shrine leaves the death screen
    this.panel = this.panel === p ? 'none' : p;
    if (this.panel !== 'anvil') this.selectedTome = null;
    // Pads would cover panel buttons (the panel's own [ Close ] closes it).
    for (const c of this.pads) if (c.input) c.input.enabled = this.panel === 'none';
    const play = playScene();
    if (play) play.uiOpen = this.panel !== 'none';
    this.drawPanel();
  }

  private drawPanel(): void {
    this.panelLayer.removeAll(true);
    this.bigMap = null;
    if (this.panel === 'none') return;
    if (this.panel === 'death') {
      this.drawDeath();
      return;
    }
    const bg = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W - 40, VIEW_H - 40, 0x0c1424, 0.94).setStrokeStyle(1, 0x7fd0ff);
    this.panelLayer.add(bg);
    if (this.panel === 'system') this.drawSystem();
    else if (this.panel === 'map') this.drawMapPanel();
    else this.drawAnvil();
    const close = this.button(VIEW_W - 60, 26, t('ui.close'), () => this.toggle(this.panel));
    // The longer Chinese and Japanese label slides left so it stays on the screen.
    if (close.x + close.width > VIEW_W - 10) close.setX(VIEW_W - 10 - close.width);
    this.panelLayer.add(close);
  }

  private openDeath(info: DeathInfo): void {
    this.death = info;
    this.deathPick = 0;
    this.panel = 'death';
    this.selectedTome = null;
    for (const c of this.pads) if (c.input) c.input.enabled = false;
    const play = playScene();
    if (play) play.uiOpen = true;
    this.drawPanel();
  }

  private moveDeathPick(dir: number): void {
    if (this.panel !== 'death' || !this.death) return;
    const n = Math.max(1, this.death.choices.length);
    this.deathPick = (this.deathPick + dir + n) % n;
    this.drawPanel();
  }

  private chooseShrine(i: number): void {
    if (this.panel !== 'death' || !this.death) return;
    const choice = this.death.choices[i];
    if (!choice && i > 0) return; // that number is not on the list
    this.death = null;
    this.panel = 'none';
    for (const c of this.pads) if (c.input) c.input.enabled = true;
    const play = playScene();
    if (play) {
      play.uiOpen = false;
      play.respawn(choice?.id ?? '');
    }
    this.drawPanel();
  }

  /** YOU DIED, what did it, and the shrines to wake at. Only a choice closes it. */
  private drawDeath(): void {
    const info = this.death;
    if (!info) return;
    // Covers the screen and swallows taps meant for what is underneath.
    this.panelLayer.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x05040a, 0.82).setOrigin(0).setInteractive());
    this.panelLayer.add(this.add.text(VIEW_W / 2, 50, t('death.title'), { ...font(24), color: '#d04040' }).setOrigin(0.5));
    const lines = [info.cause ? t('death.by', { cause: info.cause }) : t('death.fell')];
    if (info.lootLost) lines.push(t('death.lootLost'));
    this.panelLayer.add(this.add.text(VIEW_W / 2, 74, lines.join('\n'), { ...font(), color: '#c8b8b8', align: 'center' }).setOrigin(0.5, 0));
    this.panelLayer.add(this.add.text(VIEW_W / 2, 108, t('death.wake'), { ...font(), color: '#7fd0ff' }).setOrigin(0.5, 0));
    const choices = info.choices.length > 0 ? info.choices : [{ id: '', name: t('death.wakeUp') }];
    choices.slice(0, 9).forEach((c, i) => {
      const sel = i === this.deathPick;
      const nearest = i === 0 && choices.length > 1 ? t('death.nearest') : '';
      const row = this.add.text(VIEW_W / 2 - 70, 124 + i * 14, `${sel ? '>' : ' '} [${i + 1}] ${shrineName(c.id, c.name)}${nearest}`,
        { ...font(10), color: sel ? '#ffe08a' : '#e8f5e0' })
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.chooseShrine(i));
      this.panelLayer.add(row);
    });
    const hint = t(touch.active ? 'death.hintTouch' : 'death.hintKeys');
    this.panelLayer.add(this.add.text(VIEW_W / 2, VIEW_H - 28, hint, { ...font(), color: '#8a9aa8' }).setOrigin(0.5));
  }

  private text(x: number, y: number, s: string, color = '#e8f5e0'): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, s, { ...font(), color });
    this.panelLayer.add(t);
    return t;
  }

  private button(x: number, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, label, { ...font(), color: '#ffe08a' }).setInteractive({ useHandCursor: true });
    t.on('pointerdown', onClick);
    return t;
  }

  private drawSystem(): void {
    const s = session();
    const st = s.core.state;
    const p = st.player;
    let y = 28;
    this.text(28, y, t('sys.header', { level: p.level, rank: p.rank, points: p.statPoints }), '#7fd0ff');
    y += 16;
    for (const stat of STATS) {
      this.text(28, y, t(`stat.${stat}`));
      this.text(110, y, String(p.stats[stat]));
      if (p.statPoints > 0) this.panelLayer.add(this.button(140, y, '[+]', () => { s.run(s.core.allocateStat(stat)); this.drawPanel(); }));
      y += 12;
    }
    y += 6;
    this.text(28, y, t('sys.mastery'), '#7fd0ff');
    y += 12;
    for (const [act, m] of Object.entries(p.masteries)) {
      this.text(28, y, activityName(act));
      this.text(110, y, String(m.level));
      y += 11;
    }

    const rx = 200;
    let ry = 44;
    this.text(rx, 28, t('sys.skills'), '#7fd0ff');
    if (st.skills.length === 0) {
      this.text(rx, ry, t('sys.noSkills'), '#8a9aa8');
      ry += 11;
    }
    for (const sk of st.skills.slice(0, 6)) {
      const slot = st.hotkeys.indexOf(sk.id);
      this.text(rx, ry, t('sys.skillRow', { name: sk.name.slice(0, 22), level: sk.level }), slot >= 0 ? '#e8f5e0' : '#a8b8c8');
      for (let i = 0; i < BALANCE.hotkeySlots; i++) {
        this.panelLayer.add(this.button(rx + 172 + i * 16, ry, i === slot ? `(${i + 1})` : `[${i + 1}]`, () => {
          s.run(s.core.setHotkey(i, sk.id));
          this.drawPanel();
        }));
      }
      ry += 11;
    }
    if (st.skills.length > 6) {
      this.text(rx, ry, t('ui.more', { n: st.skills.length - 6 }), '#8a9aa8');
      ry += 11;
    }
    ry += 8;
    this.text(rx, ry, t('sys.gear'), '#7fd0ff');
    ry += 12;
    for (const g of st.inventory.gear.slice(0, 5)) {
      const on = Object.values(st.equipped).includes(g.id);
      this.panelLayer.add(this.button(rx, ry, t('sys.gearRow', { mark: on ? '* ' : '  ', name: g.name, rarity: rarityWord(g.rarity) }), () => { s.run(s.core.equip(g.id)); this.drawPanel(); }));
      ry += 11;
    }
    ry += 6;
    const mats = Object.entries(st.inventory.materials).filter(([, q]) => q > 0);
    this.text(rx, ry, t('sys.materials', { list: mats.map(([id, q]) => `${materialName(id)} ${q}`).join(', ') || t('sys.none') }), '#c8d8c0').setWordWrapWidth(240, true);
    this.text(28, VIEW_H - 72, t('sys.loot', { tomes: st.inventory.tomes.length, essence: st.loot.essence, pity: st.loot.pity, limit: BALANCE.pityLimit }), '#8a9aa8');
    this.panelLayer.add(this.button(VIEW_W - 28, VIEW_H - 62, t('sys.saveData'), () => this.openSaveData()).setOrigin(1, 0));
    this.panelLayer.add(this.button(VIEW_W - 28, VIEW_H - 50, t('ui.language', { name: LANG_NAMES[getLang()] }), () => this.cycleLang()).setOrigin(1, 0));
  }

  private openSaveData(): void {
    const s = session();
    const kb = this.game.input.keyboard;
    // Phaser captures game keys (WASD, E, Space...) on the page; let the dialog's text boxes have them.
    if (kb) kb.enabled = false;
    openSaveDialog({
      exportText: () => exportSave(s.core.snapshot()),
      importText: (text) => {
        if (s.core.state.world.activeGate) return t('save.leaveGate');
        const r = importSave(text);
        if (!r.ok) return translateRefusal(r.reason);
        restartWith(this.game, r.value, r.notices);
        return null;
      },
      onClose: () => { if (kb) kb.enabled = true; },
    });
  }

  private drawAnvil(): void {
    const st = session().core.state;
    this.text(28, 28, t('anvil.header', { level: st.player.masteries.smithing.level, essence: st.loot.essence }), '#7fd0ff');
    const tabs: [AnvilTab, string][] = [['craft', t('anvil.tabCraft')], ['tomes', t('anvil.tabTomes')], ['shop', t('anvil.tabShop')]];
    let tx = 28;
    for (const [id, label] of tabs) {
      const tab = this.button(tx, 42, id === this.anvilTab ? `<${label}>` : `[${label}]`, () => {
        this.anvilTab = id;
        this.selectedTome = null;
        this.drawPanel();
      });
      this.panelLayer.add(tab);
      tx += tab.width + 11; // by measured width: Chinese and Japanese characters are wider than Latin ones
    }
    if (this.anvilTab === 'craft') this.drawCraft();
    else if (this.anvilTab === 'tomes') this.drawTomes();
    else this.drawShop();
  }

  private drawCraft(): void {
    const s = session();
    const st = s.core.state;
    let y = 60;
    for (const r of s.core.data.recipes) {
      const base = s.core.data.gearBases.find((b) => b.id === r.gearBaseId);
      const need = Object.entries(r.materials).map(([id, q]) => `${materialName(id)} ${st.inventory.materials[id] ?? 0}/${q}`).join(', ');
      this.panelLayer.add(this.button(28, y, t('anvil.craft', { name: base?.name ?? r.id }), () => { s.run(s.core.craft(r.id)); this.drawPanel(); }));
      this.text(190, y, t('anvil.recipeNeed', { need, level: r.masteryRequired }), '#c8d8c0');
      y += 14;
    }
  }

  private drawTomes(): void {
    const s = session();
    const st = s.core.state;
    const tomes = st.inventory.tomes;
    this.text(28, 60, t('anvil.yourTomes'), '#7fd0ff');
    if (tomes.length === 0) this.text(28, 72, t('anvil.noTomes'), '#8a9aa8');
    tomes.slice(0, 10).forEach((tome, i) => {
      const y = 72 + i * 11;
      const sel = tome.id === this.selectedTome;
      this.panelLayer.add(this.button(28, y, `${sel ? '>' : ' '} ${tomeLabel(tome)}`, () => {
        this.selectedTome = sel ? null : tome.id;
        this.drawPanel();
      }));
      this.panelLayer.add(this.button(130, y, t('anvil.salvage', { n: BALANCE.essencePerTier[tome.tier - 1]! }), () => {
        const r = s.run(s.core.salvageTome(tome.id));
        if (r.ok) s.note(t('note.salvaged', { tome: tomeLabel(tome), n: r.value }));
        if (this.selectedTome === tome.id) this.selectedTome = null;
        this.drawPanel();
      }));
    });
    if (tomes.length > 10) this.text(28, 72 + 110, t('ui.more', { n: tomes.length - 10 }), '#8a9aa8');

    const sel = tomes.find((x) => x.id === this.selectedTome);
    const rx = 240;
    if (!sel) {
      this.text(rx, 60, t('anvil.pickTome'), '#8a9aa8');
      return;
    }
    this.text(rx, 60, t('anvil.applyTo', { tome: tomeLabel(sel) }), '#7fd0ff');
    const gear = st.inventory.gear.slice(0, 8);
    if (gear.length === 0) this.text(rx, 72, t('anvil.noGear'), '#8a9aa8');
    gear.forEach((g, i) => {
      const used = g.affixes.length;
      this.panelLayer.add(this.button(rx, 72 + i * 11, t('anvil.apply', { name: g.name, used, total: used + freeSlots(g) }), () => {
        const r = s.run(s.core.applyTome(g.id, sel.id));
        if (r.ok) {
          s.note(t('note.applied', { tome: tomeLabel(sel), gear: g.name }));
          this.selectedTome = null;
        }
        this.drawPanel();
      }));
    });
    const twin = tomes.find((x) => x.id !== sel.id && x.affixId === sel.affixId && x.tier === sel.tier);
    const cy = 72 + Math.max(1, gear.length) * 11 + 8;
    if (twin) {
      this.panelLayer.add(this.button(rx, cy, t('anvil.combine', { tome: tomeLabel(sel) }), () => {
        const r = s.run(s.core.combineTomes(sel.id, twin.id));
        if (r.ok) s.note(t('note.combined', { tome: tomeLabel(r.value) }));
        this.selectedTome = r.ok ? r.value.id : null;
        this.drawPanel();
      }));
    } else {
      this.text(rx, cy, t('anvil.needTwin'), '#8a9aa8');
    }
  }

  private drawShop(): void {
    const s = session();
    const st = s.core.state;
    this.text(28, 60, t('anvil.shopCost', { cost: BALANCE.essenceTomeCost, have: st.loot.essence }), '#7fd0ff');
    s.core.data.affixes.forEach((a, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      this.panelLayer.add(this.button(28 + col * 210, 76 + row * 12, t('anvil.buy', { name: a.name, rarity: rarityWord(a.rarity) }), () => {
        const r = s.run(s.core.buyTome(a.id));
        if (r.ok) s.note(t('note.bought', { tome: tomeLabel(r.value) }));
        this.drawPanel();
      }));
    });
  }

  /** On-screen stick and buttons, only on touch screens. Hotkey boxes are tappable too. */
  private addTouchControls(): void {
    if (!this.sys.game.device.input.touch) return;
    touch.active = true;
    const baseX = 60;
    const baseY = VIEW_H - 60;
    const base = this.add.circle(baseX, baseY, 34, 0xffffff, 0.12).setDepth(20);
    const knob = this.add.circle(baseX, baseY, 14, 0xffffff, 0.3).setDepth(21);
    let stickId: number | null = null;
    const moveStick = (ptr: Phaser.Input.Pointer) => {
      const v = new Phaser.Math.Vector2(ptr.x - baseX, ptr.y - baseY);
      if (v.length() > 30) v.setLength(30);
      knob.setPosition(baseX + v.x, baseY + v.y);
      touch.moveX = Math.abs(v.x) > 8 ? Math.sign(v.x) : 0;
      touch.moveY = Math.abs(v.y) > 8 ? Math.sign(v.y) : 0;
    };
    base.setInteractive().on('pointerdown', (ptr: Phaser.Input.Pointer) => { stickId = ptr.id; moveStick(ptr); });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => { if (ptr.id === stickId) moveStick(ptr); });
    this.input.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      if (ptr.id !== stickId) return;
      stickId = null;
      knob.setPosition(baseX, baseY);
      touch.moveX = 0;
      touch.moveY = 0;
    });

    const pad = (x: number, y: number, label: string, down: () => void, up?: () => void) => {
      const c = this.add.circle(x, y, 18, 0xffffff, 0.15).setDepth(20).setInteractive();
      this.pads.push(c);
      this.add.text(x, y, label, { ...FONT, fontSize: '10px' }).setOrigin(0.5).setDepth(21);
      c.on('pointerdown', down);
      if (up) {
        c.on('pointerup', up);
        c.on('pointerout', up);
      }
    };
    pad(VIEW_W - 40, VIEW_H - 40, 'ATK', () => { touch.attackPressed = true; });
    pad(VIEW_W - 84, VIEW_H - 30, 'ROLL', () => { touch.dodgePressed = true; });
    pad(VIEW_W - 50, VIEW_H - 84, 'E', () => { touch.interactPressed = true; touch.interactHeld = true; }, () => { touch.interactHeld = false; });
    pad(VIEW_W - 94, VIEW_H - 72, 'GRD', () => { touch.guardHeld = true; }, () => { touch.guardHeld = false; });
    pad(VIEW_W - 30, 104, 'SYS', () => { touch.systemPressed = true; });
    pad(VIEW_W - 72, 104, 'MAP', () => { touch.mapPressed = true; });
  }
}
