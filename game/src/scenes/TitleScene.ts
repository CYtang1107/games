import Phaser from 'phaser';
import { sfx } from '../audio/player';
import type { Notice } from '../core/notices';
import type { SaveStore } from '../core/save';
import { noticeText } from '../game/noticeText';
import { Session } from '../game/session';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { getLang, LANG_NAMES, measureString, nextLang, px, setLang, t, textRes } from '../i18n';
import { connectAccount, type Account } from '../platform/claude';
import { bundleFromStore, type CloudBundle } from '../platform/cloudBundle';
import { watchStore } from '../platform/watchedStore';
import { DUNGEON } from '../world/tileArt';
import { startGame } from './startGame';

export interface TitleData {
  store: SaveStore;
  persistent: boolean;
  seed: number;
}

/** What the title shows: waiting for the account, the menu, the new-game question, or a save that could not load. */
export type TitlePhase = 'checking' | 'ready' | 'confirm' | 'broken';

interface Item {
  label: string;
  enabled: boolean;
  /** Small grey text to the right (the Continue summary). */
  aside?: string;
  press: () => void;
}

const CX = VIEW_W / 2;
const GOLD = '#ffd060';
const font = (size: number, color = '#e8f5e0') => ({
  fontFamily: 'monospace', fontSize: px(size), testString: measureString(), color, resolution: textRes(),
});

/**
 * The first screen: the game's name, who is playing (a Claude account or offline),
 * and Continue / New game / Language. The session is made here, not in BootScene.
 */
export class TitleScene extends Phaser.Scene {
  /** Public for the e2e tests. */
  phase: TitlePhase = 'checking';
  private args!: TitleData;
  /** The store the session uses: the browser store, watched so cloud uploads follow saves. */
  private sessionStore!: SaveStore;
  private account: Account | null = null;
  /** True once the player chose offline or started: a late account answer is ignored. */
  private settled = false;
  private offlineOffered = false;
  private brokenNotices: Notice[] = [];
  private items: Item[] = [];
  private sel = 0;
  private layer!: Phaser.GameObjects.Container;
  private checkingText: Phaser.GameObjects.Text | null = null;
  private dots = 0;

  constructor() {
    super('title');
  }

  init(data: TitleData): void {
    this.args = data;
    this.phase = 'checking';
    this.account = null;
    this.settled = false;
    this.offlineOffered = false;
    this.items = [];
    this.sel = 0;
  }

  create(): void {
    this.sessionStore = watchStore(this.args.store, () => {});
    this.drawBackground();
    this.layer = this.add.container(0, 0);
    this.redraw();

    const kb = this.input.keyboard;
    kb?.on('keydown-UP', () => this.move(-1));
    kb?.on('keydown-DOWN', () => this.move(1));
    kb?.on('keydown-LEFT', () => this.move(-1));
    kb?.on('keydown-RIGHT', () => this.move(1));
    kb?.on('keydown-ENTER', () => this.press());
    kb?.on('keydown-SPACE', () => this.press());

    this.time.addEvent({ delay: 400, loop: true, callback: () => this.tickDots() });
    this.time.delayedCall(3000, () => {
      if (this.phase !== 'checking' || this.settled) return;
      this.offlineOffered = true;
      this.redraw();
    });
    void connectAccount().then((a) => this.onAccount(a));
  }

  private drawBackground(): void {
    const g = this.add.graphics();
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0x0b0f1e), Phaser.Display.Color.ValueToColor(0x24314a), steps - 1, i,
      );
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
      g.fillRect(0, Math.floor((VIEW_H * i) / steps), VIEW_W, Math.ceil(VIEW_H / steps) + 1);
    }
    // Fixed stars (a seeded pattern, so every visit looks the same), a few of them twinkling.
    const rnd = new Phaser.Math.RandomDataGenerator(['ascent']);
    for (let i = 0; i < 70; i++) {
      const star = this.add.rectangle(rnd.between(0, VIEW_W), rnd.between(0, VIEW_H - 60), 1, 1, 0xdfe8ff, rnd.realInRange(0.25, 0.9));
      if (i % 7 === 0) this.tweens.add({ targets: star, alpha: 0.1, duration: rnd.between(900, 2200), yoyo: true, repeat: -1 });
    }
    // The ground and the hero standing on it.
    g.fillStyle(0x10161f, 1);
    g.fillRect(0, VIEW_H - 22, VIEW_W, 22);
    g.fillStyle(0x2b3a2a, 1);
    g.fillRect(0, VIEW_H - 22, VIEW_W, 2);
    const hero = this.add.image(VIEW_W - 64, VIEW_H - 22, 'dungeon', DUNGEON.player).setOrigin(0.5, 1).setScale(4);
    this.tweens.add({ targets: hero, y: hero.y - 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Rebuild every piece of text: after a phase change, a new selection or a language switch. */
  private redraw(): void {
    this.layer.removeAll(true);
    this.checkingText = null;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.layer.add(o);
      return o;
    };
    const title = add(this.add.text(CX, 50, 'ASCENT', { ...font(28, GOLD), fontStyle: 'bold' }).setOrigin(0.5));
    title.setShadow(2, 2, '#1a0f00', 0, false, true);

    if (this.phase === 'broken') {
      const lines = this.brokenNotices.map(noticeText).filter((x): x is string => x !== null);
      add(this.add.text(16, 76, [t('boot.header'), ...lines].join('\n'), {
        ...font(9), wordWrap: { width: VIEW_W - 32, useAdvancedWrap: true },
      }));
    } else {
      add(this.add.text(CX, 78, t('title.tagline'), font(9, '#b8c6d8')).setOrigin(0.5));
      if (this.phase === 'confirm') {
        add(this.add.text(CX, 124, t('title.confirmNew'), {
          ...font(10, '#ffe08a'), align: 'center', wordWrap: { width: VIEW_W - 80, useAdvancedWrap: true },
        }).setOrigin(0.5));
      } else {
        this.accountLines(add);
      }
    }

    this.items = this.menu();
    if (this.sel >= this.items.length || !this.items[this.sel]?.enabled) this.sel = Math.max(0, this.items.findIndex((i) => i.enabled));
    const top = this.phase === 'broken' ? 200 : 160;
    this.items.forEach((item, i) => {
      const chosen = i === this.sel && item.enabled;
      const color = !item.enabled ? '#5a6470' : chosen ? '#ffffff' : '#ffe08a';
      const label = chosen ? `> ${item.label} <` : item.label;
      const txt = add(this.add.text(CX, top + i * 18, label, font(11, color)).setOrigin(0.5, 0));
      if (item.enabled) {
        txt.setInteractive({ useHandCursor: true });
        txt.on('pointerover', () => {
          if (this.sel !== i) {
            this.sel = i;
            this.redraw();
          }
        });
        txt.on('pointerdown', () => {
          this.sel = i;
          this.press();
        });
      }
      if (item.aside) add(this.add.text(CX + txt.width / 2 + 10, top + i * 18 + 2, item.aside, font(8, '#8fa3b8')));
    });
  }

  private accountLines(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    if (this.phase === 'checking') {
      this.checkingText = add(this.add.text(CX, 112, this.checkingLine(), font(9, '#a3b7cb')).setOrigin(0.5));
      return;
    }
    add(this.add.text(CX, 112, t('title.offline'), font(9, '#a3b7cb')).setOrigin(0.5));
  }

  private checkingLine(): string {
    return t('title.checking') + '.'.repeat(this.dots) + ' '.repeat(3 - this.dots);
  }

  private tickDots(): void {
    this.dots = (this.dots + 1) % 4;
    this.checkingText?.setText(this.checkingLine());
  }

  private menu(): Item[] {
    const lang: Item = { label: t('ui.language', { name: LANG_NAMES[getLang()] }), enabled: true, press: () => this.cycleLang() };
    if (this.phase === 'broken') {
      return [{ label: t('title.newGame'), enabled: true, press: () => this.go(Session.fresh(this.sessionStore, this.args.seed)) }];
    }
    if (this.phase === 'confirm') {
      return [
        { label: t('title.no'), enabled: true, press: () => this.setPhase('ready') },
        { label: t('title.yes'), enabled: true, press: () => this.go(Session.fresh(this.sessionStore, this.args.seed)) },
      ];
    }
    const ready = this.phase === 'ready';
    const local = this.localBundle();
    const out: Item[] = [];
    if (local) {
      out.push({
        label: t('title.continue'), enabled: ready, press: () => this.continueGame(),
        aside: local.summary.level > 0 ? this.summary(local) : undefined,
      });
    }
    out.push({ label: t('title.newGame'), enabled: ready, press: () => (local ? this.setPhase('confirm') : this.go(Session.fresh(this.sessionStore, this.args.seed))) });
    out.push({ ...lang, enabled: ready });
    if (this.phase === 'checking' && this.offlineOffered) out.push({ label: t('title.playOffline'), enabled: true, press: () => this.onAccount(null, true) });
    return out;
  }

  private summary(b: CloudBundle): string {
    return t('title.summary', { level: b.summary.level, rank: b.summary.rank, day: b.summary.day });
  }

  private localBundle(): CloudBundle | null {
    return bundleFromStore(this.args.store, Date.now());
  }

  private move(d: number): void {
    const n = this.items.length;
    if (n === 0) return;
    let i = this.sel;
    for (let k = 0; k < n; k++) {
      i = (i + d + n) % n;
      if (this.items[i]!.enabled) break;
    }
    if (i !== this.sel) {
      this.sel = i;
      sfx('click');
      this.redraw();
    }
  }

  private press(): void {
    const item = this.items[this.sel];
    if (!item?.enabled) return;
    sfx('click');
    item.press();
  }

  private setPhase(p: TitlePhase): void {
    this.phase = p;
    this.sel = 0;
    this.redraw();
  }

  private cycleLang(): void {
    setLang(nextLang(getLang()), this.args.store);
    this.redraw();
  }

  /** The account check finished (null = offline). `force` = the player chose to play offline. */
  private onAccount(account: Account | null, force = false): void {
    if (this.settled || !this.scene.isActive()) return;
    if (force) this.settled = true;
    this.account = account;
    this.setPhase('ready');
  }

  private continueGame(): void {
    const boot = Session.boot(this.sessionStore, this.args.seed);
    if (boot.kind === 'ready') {
      this.go(boot.session);
      return;
    }
    // Saves exist but none could be loaded. Show why, and write nothing until the player chooses.
    this.brokenNotices = boot.notices;
    this.setPhase('broken');
  }

  private go(s: Session): void {
    this.settled = true;
    startGame(this, s, this.args.persistent, null);
  }
}
