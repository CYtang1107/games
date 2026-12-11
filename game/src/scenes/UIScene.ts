import Phaser from 'phaser';
import { xpToNext } from '../core/progression';
import { STATS, type StatId } from '../core/types';
import { materialName, noticeText } from '../game/noticeText';
import { playScene, session } from '../game/runtime';
import { touch } from '../game/touch';
import { VIEW_H, VIEW_W } from '../game/tuning';

const FONT = { fontFamily: 'monospace', fontSize: '9px', color: '#e8f5e0', resolution: 2 };
const LOG_LINES = 6;
const LOG_LIFE_MS = 9000;

type Panel = 'none' | 'system' | 'anvil';

export class UIScene extends Phaser.Scene {
  private bars!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private log: { text: string; at: number }[] = [];
  private panel: Panel = 'none';
  private panelLayer!: Phaser.GameObjects.Container;
  private panelDirty = false;

  constructor() {
    super('ui');
  }

  create(): void {
    this.bars = this.add.graphics();
    this.status = this.add.text(8, 22, '', FONT);
    this.promptText = this.add.text(VIEW_W / 2, VIEW_H - 40, '', { ...FONT, fontSize: '10px', color: '#ffe08a' }).setOrigin(0.5);
    this.logText = this.add.text(8, VIEW_H - 92, '', { ...FONT, wordWrap: { width: 300 } }).setDepth(15);
    this.panelLayer = this.add.container(0, 0).setDepth(10);

    const kb = this.input.keyboard!;
    kb.addKey('TAB').on('down', () => this.toggle('system'));
    kb.addKey('I').on('down', () => this.toggle('system'));
    kb.addKey('ESC').on('down', () => this.toggle('none'));
    const openAnvil = () => this.toggle('anvil');
    this.game.events.on('openAnvil', openAnvil);
    this.events.once('shutdown', () => this.game.events.off('openAnvil', openAnvil));

    this.addTouchControls();
  }

  update(time: number): void {
    const play = playScene();
    if (!play?.player) return; // the world scene has not finished create() yet
    const s = session();
    for (const n of s.drain()) {
      const line = noticeText(n);
      if (line) this.log.push({ text: `[SYSTEM] ${line}`, at: time });
      if (n.type !== 'xp') this.panelDirty = true;
    }
    this.log = this.log.filter((l) => time - l.at < LOG_LIFE_MS).slice(-LOG_LINES);
    // Over a panel the log shrinks to the last two lines on a dark backing, so refusals stay readable.
    const open = this.panel !== 'none';
    this.logText.setPosition(8, open ? VIEW_H - 46 : VIEW_H - 92);
    this.logText.setBackgroundColor(open ? '#0c1424' : '');
    this.logText.setText(this.log.slice(open ? -2 : 0).map((l) => l.text).join('\n'));

    const p = s.core.state.player;
    const hud = play.hud();
    this.bars.clear();
    this.bar(8, 8, 120, 6, hud.hp / hud.maxHp, 0xd04040);
    this.bar(8, 16, 120, 3, p.xp / xpToNext(p.level), 0x7fd0ff);
    this.status.setText(`Lv ${p.level}  Rank ${p.rank}  HP ${Math.ceil(hud.hp)}/${hud.maxHp}${p.statPoints > 0 ? '  +' + p.statPoints + ` points (${touch.active ? 'SYS' : 'Tab'})` : ''}`);
    this.promptText.setText(this.panel === 'none' ? hud.prompt : '');

    if (this.panelDirty && this.panel !== 'none') this.drawPanel();
    this.panelDirty = false;
    if (touch.systemPressed) {
      touch.systemPressed = false;
      this.toggle('system');
    }
  }

  private bar(x: number, y: number, w: number, h: number, frac: number, color: number): void {
    this.bars.fillStyle(0x000000, 0.6).fillRect(x, y, w, h);
    this.bars.fillStyle(color).fillRect(x, y, w * Phaser.Math.Clamp(frac, 0, 1), h);
  }

  private toggle(p: Panel): void {
    this.panel = this.panel === p ? 'none' : p;
    const play = playScene();
    if (play) play.uiOpen = this.panel !== 'none';
    this.drawPanel();
  }

  private drawPanel(): void {
    this.panelLayer.removeAll(true);
    if (this.panel === 'none') return;
    const bg = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W - 40, VIEW_H - 40, 0x0c1424, 0.92).setStrokeStyle(1, 0x7fd0ff);
    this.panelLayer.add(bg);
    if (this.panel === 'system') this.drawSystem();
    else this.drawAnvil();
    this.panelLayer.add(this.button(VIEW_W - 60, 26, '[ Close ]', () => this.toggle('none')));
  }

  private text(x: number, y: number, s: string, color = '#e8f5e0'): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, s, { ...FONT, color });
    this.panelLayer.add(t);
    return t;
  }

  private button(x: number, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, label, { ...FONT, color: '#ffe08a' }).setInteractive({ useHandCursor: true });
    t.on('pointerdown', onClick);
    return t;
  }

  private drawSystem(): void {
    const s = session();
    const st = s.core.state;
    const p = st.player;
    let y = 28;
    this.text(28, y, `[SYSTEM]  Lv ${p.level}  Rank ${p.rank}  Pts ${p.statPoints}`, '#7fd0ff');
    y += 16;
    const names: Record<StatId, string> = { str: 'Strength', agi: 'Agility', vit: 'Vitality', per: 'Perception' };
    for (const stat of STATS) {
      this.text(28, y, `${names[stat].padEnd(11)} ${p.stats[stat]}`);
      if (p.statPoints > 0) this.panelLayer.add(this.button(140, y, '[+]', () => { s.run(s.core.allocateStat(stat)); this.drawPanel(); }));
      y += 12;
    }
    y += 6;
    this.text(28, y, 'Mastery', '#7fd0ff');
    y += 12;
    for (const [act, m] of Object.entries(p.masteries)) {
      this.text(28, y, `${act.padEnd(9)} ${m.level}`);
      y += 11;
    }

    const rx = 200;
    let ry = 44;
    this.text(rx, 28, 'Skills', '#7fd0ff');
    if (st.skills.length === 0) {
      this.text(rx, ry, 'None yet. Play your way.', '#8a9aa8');
      ry += 11;
    }
    for (const sk of st.skills.slice(0, 6)) {
      this.text(rx, ry, `${sk.name} (Lv ${sk.level})`);
      ry += 11;
    }
    ry += 8;
    this.text(rx, ry, 'Gear (click to equip)', '#7fd0ff');
    ry += 12;
    for (const g of st.inventory.gear.slice(0, 5)) {
      const on = Object.values(st.equipped).includes(g.id);
      this.panelLayer.add(this.button(rx, ry, `${on ? '* ' : '  '}${g.name} (${g.rarity})`, () => { s.run(s.core.equip(g.id)); this.drawPanel(); }));
      ry += 11;
    }
    ry += 6;
    const mats = Object.entries(st.inventory.materials).filter(([, q]) => q > 0);
    this.text(rx, ry, `Materials: ${mats.map(([id, q]) => `${materialName(id)} ${q}`).join(', ') || 'none'}`, '#c8d8c0').setWordWrapWidth(240);
    this.text(28, VIEW_H - 72, `Tomes ${st.inventory.tomes.length}  Essence ${st.loot.essence}\nPity ${st.loot.pity}/40`, '#8a9aa8');
  }

  private drawAnvil(): void {
    const s = session();
    const st = s.core.state;
    this.text(28, 28, `[ANVIL]  Smithing mastery ${st.player.masteries.smithing.level}`, '#7fd0ff');
    let y = 46;
    for (const r of s.core.data.recipes) {
      const base = s.core.data.gearBases.find((b) => b.id === r.gearBaseId);
      const need = Object.entries(r.materials).map(([id, q]) => `${materialName(id)} ${st.inventory.materials[id] ?? 0}/${q}`).join(', ');
      this.panelLayer.add(this.button(28, y, `[Craft] ${base?.name ?? r.id}`, () => { s.run(s.core.craft(r.id)); this.drawPanel(); }));
      this.text(190, y, `${need}  (mastery ${r.masteryRequired})`, '#c8d8c0');
      y += 14;
    }
    this.text(28, VIEW_H - 72, 'Tomes, combining and the Essence shop arrive in the next update.', '#8a9aa8');
  }

  /** On-screen stick and buttons, only on touch screens. */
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
    pad(VIEW_W - 30, 80, 'SYS', () => { touch.systemPressed = true; });
  }
}
