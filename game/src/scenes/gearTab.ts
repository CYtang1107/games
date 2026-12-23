import { getLang } from '../i18n';
import { nameText } from '../i18n/names';
import { loc } from './awakeningPanel';
import { rarityIndex } from '../core/types';
import { bonus,gearTitle } from '../core/adventure';
import { BAG_FILTERS, filterBag } from '../core/items/gear';
import Phaser from 'phaser';
import type { GameCore } from '../core/GameCore';
import type { Gear, GearSlot, Tome } from '../core/types';
import { BALANCE } from '../data/balance';
import { affixEffectText, gearTypeWord, materialName, materialSource, rarityWord, setLines, tomeLabel } from '../game/noticeText';
import { setCounts } from '../data/bossSets';
import type { Session } from '../game/session';
import { touch } from '../game/touch';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { t } from '../i18n';
import { EMPTY_SLOT_COLOR, gearIcon, materialIcon, RARITY_COLOR, tomeIcon, type Icon } from './itemIcons';

type Text = Phaser.GameObjects.Text;

/** What the Gear tab needs from the UI scene's panel helpers. */
export interface PanelKit {
  scene: Phaser.Scene;
  layer: Phaser.GameObjects.Container;
  /** Add text to the panel; `size` is the base font size. */
  text(x: number, y: number, s: string, color?: string, size?: number): Text;
  /** Add a clickable label to the panel. */
  button(x: number, y: number, label: string, onClick: () => void): Text;
  /** The panel's text style at a base size. */
  style(size?: number): Phaser.Types.GameObjects.Text.TextStyle;
  redraw(): void;
}

/** Gear tab state kept between redraws. */
export interface GearTabState {
  sort?: boolean; filter?: number;
  page: number;
  /** Touch: the item whose tooltip is showing ("bag:id", "slot:weapon", "mat:id", "tome:id"); a second tap acts. */
  selected: string | null;
}

const SLOTS: readonly GearSlot[] = ['weapon', 'armor', 'tool'];
/** Boss set slots, in the top corners of the character picture. */
const SET_SLOTS: readonly [GearSlot, number, number][] = [['helm', 31, 43], ['charm', 125, 43]];
const CELL = 20;
const BAG_X = 160;
const BAG_Y = 52;
const BAG_STEP = 24;
const BAG_COLS = 8;
const BAG_PAGE = 16;
const RIGHT = 160;
const PANEL_R = VIEW_W - 22;
const TIP_BOTTOM = VIEW_H - 54;
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface TipLine { text: string; color: string }

/**
 * The System panel's Gear tab: the character with its equipment slots, the bag, materials and tomes,
 * each with a picture and a tooltip (hover on desktop, first tap on touch).
 */
export class GearTab {
  private tip: Phaser.GameObjects.Container | null = null;

  constructor(private readonly kit: PanelKit, private readonly s: Session, private readonly st: GearTabState) {}

  private get core(): GameCore {
    return this.s.core;
  }

  draw(): void {
    this.tip = null;
    this.drawCharacter();
    this.drawSlots();
    this.drawBag();
    this.drawMaterials();
    this.drawTomes();
    const loot = this.core.state.loot;
    this.kit.text(RIGHT, 208, t('gear.loot', { essence: loot.essence, pity: loot.pity, limit: BALANCE.pityLimit }), '#a3b7cb');
    if (this.tip) this.kit.layer.bringToTop(this.tip);
  }

  // ---- left: character, slots, stats ----

  private drawCharacter(): void {
    const sc = this.kit.scene;
    const sky = sc.add.graphics();
    this.kit.layer.add(sky);
    sky.fillStyle(0x223755).fillRect(28, 40, 120, 110);
    sky.fillStyle(0x2d506b).fillRect(28, 84, 120, 66);
    sky.fillStyle(0x447785).fillRect(28, 102, 120, 48);
    sky.fillStyle(0xffda95).fillCircle(115, 69, 15);
    sky.fillStyle(0x223755).fillCircle(109, 65, 13);
    for (let i = 1; i < 27; i++) {
      const x = 31 + i * 43 % 113, y = 44 + i * 17 % 51;
      sky.fillStyle(0xffecb5, i % 3 ? 0.62 : 1).fillRect(x, y, 1, 1);
      if (i % 5 === 0) sky.fillRect(x - 1, y, 3, 1).fillRect(x, y - 1, 1, 3);
    }
    for (let x = 34; x <= 142; x += 9) {
      const top = 96 + x * 13 % 22;
      sky.fillStyle(0x172942);
      for (let i = 0; i < 6; i++) sky.fillRect(x - i, top + i * 3, i * 2 + 1, 132 - top - i * 3);
    }
    sky.fillStyle(0x172942).fillRect(28, 131, 120, 19);
    sky.fillStyle(0x396178).fillEllipse(88, 138, 78, 12);
    sky.fillStyle(0x10192e).fillEllipse(88, 138, 54, 7);
    sky.lineStyle(1, 0x50788a).strokeRect(28, 40, 120, 110);
    for (const y of [103, 180]) sky.fillStyle(0x304760).fillRect(218, y, 232, 1);
    sky.fillStyle(0x1d3047).fillRect(28, 196, 120, 16).fillRect(157, 205, 293, 16);
    const armor=this.equipped('armor');
    if(armor && armor.rarity!=='common')this.kit.layer.add(sc.add.image(86,105,'light').setScale(1.6).setTint(RARITY_COLOR[armor.rarity]).setAlpha(0.55));
    const look=armor?this.core.data.gearBases.find(b=>b.id===armor.baseId)?.look??armor.baseId:'';
    this.kit.layer.add(sc.add.image(86,105,armor?'hero_'+look:'hero').setScale(4));
    const w = this.equipped('weapon');
    if(w && w.rarity!=='common')this.kit.layer.add(sc.add.image(118,115,'light').setTint(RARITY_COLOR[w.rarity]).setAlpha(0.5));
    if (w) this.kit.layer.add(this.icon(116, 123, gearIcon(w.baseId), 2).setOrigin(0.5, 0.8).setRotation(0.3));
  }

  private drawSlots(): void {
    const cells: [GearSlot, number, number][] = [...SLOTS.map((slot, i): [GearSlot, number, number] => [slot, 32 + i * 40, 158]), ...SET_SLOTS];
    cells.forEach(([slot, x, y]) => {
      const small = y < 158;
      const g = this.equipped(slot);
      const key = `slot:${slot}`;
      const cell = this.cell(x, y, g ? RARITY_COLOR[g.rarity] : EMPTY_SLOT_COLOR, this.st.selected === key);
      if (g) this.kit.layer.add(this.icon(x + CELL / 2, y + CELL / 2, gearIcon(g.baseId), 1));
      const label = this.kit.text(x + CELL / 2, y + 23, cap(t(`slot.${slot}`)), small ? '#d7e6f2' : '#a3b7cb', small ? 7 : 8).setOrigin(0.5, 0);
      if (small) label.setStroke('#172942', 3); // readable over the moon
      if (!g) return;
      const lines = () => [...this.gearLines(g, false), { text: t(touch.active ? 'gear.unequipHintTouch' : 'gear.unequipHint'), color: '#a3b7cb' }];
      this.interact(cell, key, x, y, lines, RARITY_COLOR[g.rarity], () => {
        this.s.run(this.core.unequip(slot));
        this.st.selected = null;
        this.kit.redraw();
      });
    });
    const d = this.core.derivedStats();
    const stats = this.kit.text(30, 199, t('gear.stats', { atk: d.attack, def: d.defense, hp: d.maxHp }), '#e8f5e0');
    // Kept left of the tomes row: wider Chinese and Japanese text drops a size.
    if (stats.width > 116) stats.setStyle(this.kit.style(8)).setColor('#e8f5e0');
    if (stats.width > 116) stats.setScale(116 / stats.width, 1);
  }

  // ---- right: bag, materials, tomes ----

  private drawBag(): void {
    const i=this.st.filter??0;
    const gear=filterBag(this.core.state.inventory.gear,i);
    if(this.st.sort)gear.sort((a,b)=>rarityIndex(b.rarity)-rarityIndex(a.rarity));
    // Accessories: the helm and charm boss pieces.
    const labels=[loc('All','全部','全て'),loc('Weapon','武器','武器'),loc('Armor','护甲','防具'),loc('Tool','工具','道具'),loc('Accessory','饰品','装飾品')];
    // Chinese and Japanese letters are taller: a little lower, clear of the tabs.
    const top=getLang()==='en'?38:40;
    const filter=this.kit.button(334,top,'['+(labels[i]??labels[0])+']',()=>{
      this.st.filter=(i+1)%BAG_FILTERS.length;this.st.page=0;this.st.selected=null;this.kit.redraw();
    });
    // The longest label shrinks so it never runs into the sort button.
    if(filter.width>54)filter.setScale(54/filter.width,1);
    this.kit.button(392,top,this.st.sort?loc('[Rarity]','[品质]','[レア度]'):loc('[Order]','[获取顺序]','[入手順]'),()=>{
      this.st.sort=!this.st.sort;this.st.page=0;this.st.selected=null;this.kit.redraw();
    });
    this.kit.text(BAG_X, top, t(touch.active ? 'gear.bagTouch' : 'gear.bag'), '#7de5da');
    const pages = Math.max(1, Math.ceil(gear.length / BAG_PAGE));
    this.st.page = Math.min(this.st.page, pages - 1);
    const shown = gear.slice(this.st.page * BAG_PAGE, (this.st.page + 1) * BAG_PAGE);
    const on = new Set(Object.values(this.core.state.equipped));
    for (let i = 0; i < BAG_PAGE; i++) {
      const x = BAG_X + (i % BAG_COLS) * BAG_STEP;
      const y = BAG_Y + Math.floor(i / BAG_COLS) * BAG_STEP;
      const g = shown[i];
      const key = g ? `bag:${g.id}` : '';
      const cell = this.cell(x, y, g ? RARITY_COLOR[g.rarity] : EMPTY_SLOT_COLOR, g !== undefined && (on.has(g.id) || this.st.selected === key));
      if (!g) continue;
      this.kit.layer.add(this.icon(x + CELL / 2, y + CELL / 2, gearIcon(g.baseId), 1));
      if(g.locked)this.kit.text(x+14,y,'L','#ffe08a',7);
      if (on.has(g.id)) this.kit.text(x + 1, y, 'E', '#ffe08a', 7);
      this.interact(cell, key, x, y, () => this.gearLines(g, true), RARITY_COLOR[g.rarity], () => {
        this.s.run(this.core.equip(g.id));
        this.st.selected = null;
        this.kit.redraw();
      });
    }
    if (pages > 1) {
      const px = BAG_X + BAG_COLS * BAG_STEP + 4;
      this.kit.button(px, BAG_Y + 2, '[<]', () => { this.st.page = (this.st.page + pages - 1) % pages; this.kit.redraw(); });
      this.kit.button(px, BAG_Y + 26, '[>]', () => { this.st.page = (this.st.page + 1) % pages; this.kit.redraw(); });
      this.kit.text(px, BAG_Y + 14, t('gear.page', { n: this.st.page + 1, total: pages }), '#a3b7cb', 8);
    }
  }

  private drawMaterials(): void {
    this.kit.text(RIGHT, 99, t('gear.materials'), '#7de5da');
    const mats = Object.entries(this.core.state.inventory.materials).filter(([, q]) => q > 0);
    if (mats.length === 0) {
      this.kit.text(RIGHT, 111, t('sys.none'), '#a3b7cb');
      return;
    }
    const perRow = 3;
    const max = 12;
    const shown = mats.length > max ? mats.slice(0, max - 1) : mats;
    shown.forEach(([id, qty], i) => {
      const x = RIGHT + (i % perRow) * 97;
      const y = 110 + Math.floor(i / perRow) * 16;
      this.kit.layer.add(this.icon(x + 8, y + 8, materialIcon(id), 1));
      const label = this.kit.text(x + 18, y + 3, `${materialName(id)} ${qty}`, '#e8f5e0', 8);
      const zone = this.kit.scene.add.zone(x, y, 18 + label.width, 16).setOrigin(0);
      this.kit.layer.add(zone);
      const lines = (): TipLine[] => [
        { text: materialName(id), color: '#ffffff' },
        { text: t('gear.have', { n: qty }), color: '#e8f5e0' },
        { text: materialSource(id), color: '#a3b7cb' },
      ];
      this.interact(zone, `mat:${id}`, x, y, lines, 0x7fd0ff, null);
    });
    if (mats.length > max) this.kit.text(RIGHT + 2 * 97 + 18, 110 + 3 * 16 + 3, t('ui.more', { n: mats.length - shown.length }), '#a3b7cb', 8);
  }

  private drawTomes(): void {
    this.kit.text(RIGHT, 176, t('gear.tomes'), '#7de5da');
    const tomes = this.core.state.inventory.tomes;
    if (tomes.length === 0) {
      this.kit.text(RIGHT, 188, t('sys.none'), '#a3b7cb');
      return;
    }
    const max = 9;
    const shown = tomes.length > max ? tomes.slice(0, max - 1) : tomes;
    shown.forEach((tome, i) => {
      const x = RIGHT + i * 32;
      const y = 187;
      this.kit.layer.add(this.icon(x + 8, y + 8, tomeIcon(tome.affixId), 1));
      this.kit.text(x + 17, y + 6, ['', 'I', 'II', 'III'][tome.tier] ?? '', '#ffe08a', 8);
      const zone = this.kit.scene.add.zone(x, y, 30, 16).setOrigin(0);
      this.kit.layer.add(zone);
      this.interact(zone, `tome:${tome.id}`, x, y, () => this.tomeLines(tome), this.tomeColor(tome), null);
    });
    if (tomes.length > max) this.kit.text(RIGHT + (max - 1) * 32, 193, t('ui.more', { n: tomes.length - shown.length }), '#a3b7cb', 8);
  }

  // ---- tooltips ----

  private gearLines(g: Gear, compare: boolean): TipLine[] {
    const lines: TipLine[] = [
      { text: nameText(gearTitle(g)), color: hex(RARITY_COLOR[g.rarity]) },
      { text: cap(t('gear.tipLine', { rarity: rarityWord(g.rarity), type: gearTypeWord(g.baseId), stat: this.statText(g) }).trim()), color: '#e8f5e0' },
      ...g.affixes.map((a) => ({ text: `${tomeLabel(a)}: ${affixEffectText(a.affixId, a.tier)}`, color: '#c8d8e0' })),
      ...setLines(g.baseId, this.wornSets()).map((l, i) => ({ text: l.text, color: i === 0 ? (l.on ? '#ffd36b' : '#c9a85a') : l.on ? '#8ce5c4' : '#7f8c99' })),
    ];
    if(g.rarity==='legendary'){
      const effect={
        sword:loc('Third hit: fire blast','三连击引发爆炸','3連撃で爆発'),
        bow:loc('Chain to two foes','闪电连锁两个敌人','雷が2体に連鎖'),
        hammer:loc('Charged slam: freeze','蓄力重击冻结敌人','溜め攻撃で凍結'),
        dagger:loc('Crit: drain 15%','暴击吸血15%','会心で15%吸収'),
        armor:loc('Perfect dodge: shadow strike','完美闪避召唤影袭','完全回避で影撃'),
        axe:loc('Finisher: double damage','终结技双倍伤害','最終撃は威力2倍'),
        spear:loc('Finisher: double damage','终结技双倍伤害','最終撃は威力2倍'),
      };
      const kind=g.slot==='armor'?'armor':this.core.data.gearBases.find(b=>b.id===g.baseId)?.weapon;
      if(kind)lines.push({text:effect[kind],color:'#ffda87'});
    }
    const worn = this.equipped(g.slot);
    if (compare && worn && worn.id !== g.id) {
      lines.push({ text: t('gear.tipEquipped', { name: nameText(gearTitle(worn)), stat: this.statText(worn) }).replace(/\s+\)/, ')').replace(/\s+）/, '）'), color: '#a3b7cb' });
    }
    return lines;
  }

  private tomeLines(tome: Tome): TipLine[] {
    return [
      { text: tomeLabel(tome), color: hex(this.tomeColor(tome)) },
      { text: affixEffectText(tome.affixId, tome.tier), color: '#e8f5e0' },
      { text: t('gear.tomeHint'), color: '#a3b7cb' },
    ];
  }

  private tomeColor(tome: Tome): number {
    const def = this.core.data.affixes.find((a) => a.id === tome.affixId);
    return def ? RARITY_COLOR[def.rarity] : 0xffffff;
  }

  private statText(g: Gear): string {
    const base = this.core.data.gearBases.find((b) => b.id === g.baseId);
    if (!base) return '';
    if(g.slot==='tool' && g.plus)return t('v.luck')+' +'+bonus(g);
    if (base.attack > 0) return t('gear.atk', { n: base.attack+bonus(g) });
    if (base.defense > 0) return t('gear.def', { n: base.defense+bonus(g) });
    return '';
  }

  /**
   * Desktop: hover shows the tooltip and a click acts. Touch: the first tap shows the tooltip, a second tap acts.
   * Items with no action (materials, tomes) just show their tooltip.
   */
  private interact(target: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Zone, key: string, x: number, y: number,
    lines: () => TipLine[], border: number, act: (() => void) | null): void {
    target.setInteractive({ useHandCursor: act !== null });
    if (touch.active) {
      target.on('pointerdown', () => {
        if (this.st.selected === key && act) act();
        else {
          this.st.selected = this.st.selected === key ? null : key;
          this.kit.redraw();
        }
      });
      if (this.st.selected === key) this.showTip(x, y, lines(), border);
      return;
    }
    target.on('pointerover', () => this.showTip(x, y, lines(), border));
    target.on('pointerout', () => this.hideTip());
    target.on('pointerdown', () => {
      if (act) act();
      else this.showTip(x, y, lines(), border);
    });
  }

  /** A dark box with a rarity-coloured border beside (x, y), kept inside the panel. */
  private showTip(x: number, y: number, lines: TipLine[], border: number): void {
    this.hideTip();
    const sc = this.kit.scene;
    const texts = lines.filter((l) => l.text).map((l, i) => sc.add.text(5, 4 + i * 11, l.text, { ...this.kit.style(9), color: l.color }));
    const w = Math.ceil(Math.max(...texts.map((tx) => tx.width))) + 10;
    const h = texts.length * 11 + 7;
    let tx = x + CELL + 4;
    if (tx + w > PANEL_R) tx = Math.max(22, x - w - 4);
    // Above the bottom strip, where the System log shows its last lines over open panels.
    const ty = Phaser.Math.Clamp(y, 22, TIP_BOTTOM - h);
    const bg = sc.add.rectangle(0, 0, w, h, 0x0a0e14, 0.97).setOrigin(0).setStrokeStyle(1, border);
    this.tip = sc.add.container(tx, ty, [bg, ...texts]).setDepth(30);
    this.kit.layer.add(this.tip);
  }

  private hideTip(): void {
    this.tip?.destroy();
    this.tip = null;
  }

  // ---- helpers ----

  /** Pieces worn per boss set. */
  private wornSets(): Record<string, number> {
    const gear = this.core.state.inventory.gear;
    return setCounts(Object.values(this.core.state.equipped).map((id) => gear.find((g) => g.id === id)?.baseId));
  }

  private equipped(slot: GearSlot): Gear | undefined {
    const id = this.core.state.equipped[slot];
    return id ? this.core.state.inventory.gear.find((g) => g.id === id) : undefined;
  }

  private cell(x: number, y: number, border: number, bright: boolean): Phaser.GameObjects.Rectangle {
    const r = this.kit.scene.add.rectangle(x, y, CELL, CELL, bright ? 0x305366 : 0x192941).setOrigin(0).setStrokeStyle(bright ? 2 : 1, border);
    this.kit.layer.add(r);
    this.kit.layer.add(this.kit.scene.add.rectangle(x + 1, y + 1, CELL - 2, 2, border, 0.22).setOrigin(0));
    r.on('pointerover', () => r.setFillStyle(0x3c5770))
      .on('pointerout', () => r.setFillStyle(bright ? 0x305366 : 0x192941));
    return r;
  }

  private icon(x: number, y: number, icon: Icon, scale: number): Phaser.GameObjects.Image {
    const img = this.kit.scene.add.image(x, y, icon.texture, icon.frame).setScale(scale);
    if (icon.tint !== undefined) img.setTint(icon.tint);
    return img;
  }
}
