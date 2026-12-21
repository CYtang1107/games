import { loc } from './awakeningPanel';
import { summit } from './summit';
import Phaser from 'phaser';
import { setMusic, sfx } from '../audio/player';
import { pickTrack } from '../audio/choose';
import type { Notice } from '../core/notices';
import type { SaveStore } from '../core/save';
import { noticeText } from '../game/noticeText';
import { session } from '../game/runtime';
import { Session } from '../game/session';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { getLang, LANG_NAMES, measureString, nextLang, px, setLang, t, textRes } from '../i18n';
import { connectAccount, type Account } from '../platform/claude';
import {
  bundleFromStore, decide, hashText, isBundle, writeBundleToStore, type CloudBundle,
} from '../platform/cloudBundle';
import { CLOUD_SYNCED_KEY, CloudSaver, type CloudSaverOptions } from '../platform/cloudSave';
import { relTime } from '../platform/relTime';
import { watchStore } from '../platform/watchedStore';
import { DUNGEON } from '../world/tileArt';
import { startGame } from './startGame';
import { SettingsScene } from './SettingsScene';
import { NavRepeat, navDir, PadEdges, type PadButton } from '../game/padMap';
import { padEverSeen } from '../game/inputMode';
import { readPad } from './pad';

/** When the browser save was last written (ms since epoch), for the save cards. Not part of the cloud bundle. */
import { HEROES,heroStore,selectedHero,SLOT_KEY,LOCAL_SAVED_AT_KEY,type HeroSlot } from '../platform/profiles';
export { LOCAL_SAVED_AT_KEY };

const READ_TIMEOUT_MS = 10_000;
const RETRY_READ_MS = 30_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject({ code: 'timeout' }), ms))]);
}

/** The browser save as a bundle, or null when there is none or it does not even parse (a damaged save). */
function realLocal(store: SaveStore): CloudBundle | null {
  const b = bundleFromStore(store, Number(store.getItem(LOCAL_SAVED_AT_KEY)) || 0);
  return b && b.summary.rank !== '?' ? b : null;
}

function cloudNote(code: string): void {
  try {
    session().note(t(code === 'invalid_argument' ? 'note.cloudNoAccess' : 'note.cloudFailed'));
  } catch {
    // No session yet: nothing to show it in.
  }
}

/**
 * The cloud could not be read at the start, so the saver is paused. Ask once more; if the cloud now
 * answers and the browser save is the one to keep, start uploading. Otherwise say a reload will offer the choice.
 */
function retryCloudLater(account: Account, saver: CloudSaver, store: SaveStore): void {
  setTimeout(() => {
    withTimeout(account.doc.read(), READ_TIMEOUT_MS).then((body) => {
      const cloud = isBundle(body) ? body : null;
      const d = decide(realLocal(store), cloud, store.getItem(CLOUD_SYNCED_KEY));
      if (d.kind === 'new' || d.kind === 'useLocal') {
        saver.resume();
        if (d.kind === 'useLocal' && d.upload) {
          saver.markDirty();
          void saver.flush();
        }
      } else {
        session().note(t('note.cloudLater'));
      }
    }, () => {
      // Still unreachable: keep playing on the browser save; nothing is uploaded this visit.
    });
  }, RETRY_READ_MS);
}

export interface TitleData {
  store: SaveStore;
  persistent: boolean;
  seed: number;
}

/** What the title shows: waiting for the account, the menu, the new-game question, or a save that could not load. */
export type TitlePhase = 'checking' | 'ready' | 'confirm' | 'broken' | 'pick';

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
  private root!: SaveStore;
  private hero:HeroSlot=1;
  private readonly desktop=typeof location!=='undefined' && location.protocol==='ascent:';
  /** The store the session uses: the browser store, watched so cloud uploads follow saves. */
  private sessionStore!: SaveStore;
  private account: Account | null = null;
  private saver: CloudSaver | null = null;
  /** The cloud could not be read: play the browser save, and upload nothing until a later read. */
  private cloudUnknown = false;
  private uploadAtStart = false;
  /** Both saves changed since the last sync: the two the player picks from. */
  private pickFrom: { local: CloudBundle; cloud: CloudBundle } | null = null;
  /** True once the player chose offline or started: a late account answer is ignored. */
  private settled = false;
  private offlineOffered = false;
  private brokenNotices: Notice[] = [];
  private items: Item[] = [];
  private sel = 0;
  private layer!: Phaser.GameObjects.Container;
  private checkingText: Phaser.GameObjects.Text | null = null;
  private dots = 0;
  private readonly padEdges = new PadEdges();
  private readonly navRepeat = new NavRepeat();
  /** A pad was seen when the menu was last drawn (for the "controller detected" line). */
  private padShown = false;

  constructor() {
    super('title');
  }

  init(data: TitleData): void {
    this.root=data.store;
    this.hero=this.desktop?selectedHero(this.root):1;
    this.args={...data,store:heroStore(this.root,this.hero)};
    this.phase = 'checking';
    this.account = null;
    this.saver = null;
    this.cloudUnknown = false;
    this.uploadAtStart = false;
    this.pickFrom = null;
    this.settled = false;
    this.offlineOffered = false;
    this.items = [];
    this.sel = 0;
  }

  private bindStore():void {
    const raw = this.args.store;
    this.sessionStore = watchStore(raw, () => {
      try {
        raw.setItem(LOCAL_SAVED_AT_KEY, String(Date.now()));
      } catch {
        // Only the save cards' "saved ... ago" line needs it.
      }
      this.saver?.markDirty();
    });
  }

  private selectHero(id:HeroSlot):void{
    if(!this.desktop || this.settled || (this.phase!=='ready' && this.phase!=='broken'))return;
    this.hero=id;
    this.args.store=heroStore(this.root,id);
    this.bindStore();
    try{this.root.setItem(SLOT_KEY,String(id));}catch{ /* selection still works until restart */ }
    this.setPhase('ready');
  }

  create():void {
    // Calm and hopeful; it starts with the first click or key press, like all sound.
    setMusic(pickTrack({ inGate: false, bossNear: false, night: false, dead: false, title: true }));
    this.bindStore();
    this.drawBackground();
    this.layer = this.add.container(0, 0);
    this.redraw();

    const kb = this.input.keyboard;
    if(this.desktop){
      HEROES.forEach((slot,i)=>kb?.on('keydown-'+['ONE','TWO','THREE'][i],()=>this.selectHero(slot)));
      kb?.on('keydown-ESC',()=>{if(this.phase==='confirm'||this.phase==='broken')this.setPhase('ready');});
    }
    kb?.on('keydown-UP', () => this.move(-1));
    kb?.on('keydown-DOWN', () => this.move(1));
    kb?.on('keydown-LEFT', () => this.move(-1));
    kb?.on('keydown-RIGHT', () => this.move(1));
    kb?.on('keydown-ENTER', () => this.press());
    kb?.on('keydown-SPACE', () => this.press());
    // Settings may have changed the language.
    const onSettings = () => this.redraw();
    this.game.events.on('settingsClosed', onSettings);
    this.events.once('shutdown', () => this.game.events.off('settingsClosed', onSettings));

    this.time.addEvent({ delay: 400, loop: true, callback: () => this.tickDots() });
    this.time.delayedCall(3000, () => {
      if (this.phase !== 'checking' || this.settled) return;
      this.offlineOffered = true;
      this.redraw();
    });
    if(this.desktop)this.time.delayedCall(1,()=>this.onAccount(null));
    else void connectAccount().then((a) => this.onAccount(a));
  }

  private drawBackground(): void {
    summit(this);
    this.add.image(400,228,'dungeon',DUNGEON.player).setOrigin(.5,1).setScale(2.5);
  }

  /** Rebuild every piece of text: after a phase change, a new selection or a language switch. */
  /** The pad moves the selection (d-pad or stick) and A presses it, like the arrows and Enter. */
  update(time: number): void {
    const pad = readPad(this);
    const just = this.padEdges.update(pad?.held ?? new Set<PadButton>());
    const dir = this.navRepeat.step(pad ? navDir(pad) : null, time);
    if (padEverSeen() !== this.padShown) this.redraw();
    if (!pad || this.scene.isActive('settings')) return;
    if (dir) this.move(dir === 'up' || dir === 'left' ? -1 : 1);
    if (just.has('A') || just.has('Start')) this.press();
  }

  private redraw(): void {
    this.padShown = padEverSeen();
    this.layer.removeAll(true);
    this.checkingText = null;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.layer.add(o);
      return o;
    };
    const title = add(this.add.text(CX, 50, 'ASCENT', { ...font(28, GOLD), fontStyle: 'bold' }).setOrigin(0.5));
    title.setShadow(2, 2, '#1a0f00', 0, false, true);

    if (this.phase === 'broken') {
      add(this.add.rectangle(CX,133,460,116,0x0b1428,.97));
      const lines = this.brokenNotices.map(noticeText).filter((x): x is string => x !== null);
      add(this.add.text(16, 76, [t('boot.header'), ...lines].join('\n'), {
        ...font(9), wordWrap: { width: VIEW_W - 32, useAdvancedWrap: true },
      }));
    } else if (this.phase === 'pick') {
      add(this.add.rectangle(CX,148,462,150,0x0b1428,.96));
      this.drawPick(add);
      return;
    } else {
      add(this.add.text(CX, 78, t('title.tagline'), {...font(9, '#a9e5dd'),align:'center',wordWrap:{width:178,useAdvancedWrap:true}}).setOrigin(0.5));
      if (this.phase === 'confirm') {
        if(this.desktop)add(this.add.text(CX,97,loc('Hero slot ','角色存档 ','セーブ枠 ')+this.hero,font(9,'#ff988a')).setOrigin(.5));
        add(this.add.text(CX, 124, t('title.confirmNew'), {
          ...font(10, '#ffe08a'), align: 'center', wordWrap: { width: 176, useAdvancedWrap: true },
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
      if(chosen){
        add(this.add.rectangle(CX,top+i*18+6,166,17,0x265159).setStrokeStyle(1,0x79d4c9));
      }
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
      if (item.aside) add(this.add.text(CX, 141, item.aside, font(9, '#c0dbdc')).setOrigin(.5));
    });
    if (this.padShown) add(this.add.text(CX, VIEW_H - 14, t('title.padOn'), font(8, '#8fa3b8')).setOrigin(0.5));
  }

  private accountLines(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    if (this.phase === 'checking') {
      this.checkingText = add(this.add.text(CX, 112, this.checkingLine(), font(9, '#a3b7cb')).setOrigin(0.5));
      return;
    }
    if (!this.account) {
      if(this.desktop){
        const label=loc('Hero slots','角色存档','セーブ枠');
        add(this.add.text(CX,97,label+'     /     F11 '+loc('Fullscreen','全屏','全画面'),font(8,'#aec3df')).setOrigin(.5));
        HEROES.forEach((id,i)=>{
          const x=CX+(i-1)*60, active=this.hero===id;
          const summary=bundleFromStore(heroStore(this.root,id),0)?.summary;
          const line=summary?(summary.level?'Lv '+summary.level:'?'):loc('Empty','空','空き');
          const card=add(this.add.rectangle(x,117,55,20,active?0x205856:0x182741)
            .setStrokeStyle(1,active?0x7cead7:0x435774).setInteractive({useHandCursor:true}));
          card.on('pointerdown',()=>this.selectHero(id));
          add(this.add.text(x,117,id+'  '+line,font(8,active?'#fff3bf':'#bed3e7')).setOrigin(.5));
        });
        return;
      }
      const message=t('title.offline');
      add(this.add.text(CX, 112, message, {...font(9, '#c5cede'),align:'center',wordWrap:{width:175,useAdvancedWrap:true}}).setOrigin(0.5));
      return;
    }
    // The name is shown as plain text only, and never stored.
    const name = this.account.name.trim().slice(0, 32);
    add(this.add.text(CX, 110, name ? t('title.signedIn', { name }) : t('title.signedInNoName'), font(10, '#7de5da')).setOrigin(0.5));
    add(this.add.text(CX, 125, t('title.cloudOn'), font(9, '#a3b7cb')).setOrigin(0.5));
  }

  /** Two save cards side by side: the cloud's and this browser's. */
  private drawPick(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const from = this.pickFrom!;
    add(this.add.text(CX, 92, t('title.pickHeader'), {
      ...font(9, '#ffe08a'), align: 'center', wordWrap: { width: VIEW_W - 60, useAdvancedWrap: true },
    }).setOrigin(0.5));
    const cards: [string, CloudBundle, () => void][] = [
      [t('title.pickCloud'), from.cloud, () => this.pickCloud()],
      [t('title.pickLocal'), from.local, () => this.pickLocal()],
    ];
    this.items = cards.map(([label, , press]) => ({ label, enabled: true, press }));
    if (this.sel > 1) this.sel = 0;
    cards.forEach(([label, b], i) => {
      const x = CX + (i === 0 ? -98 : 98);
      const chosen = i === this.sel;
      const card = add(this.add.rectangle(x, 160, 180, 66, 0x141c2c, 0.92).setStrokeStyle(chosen ? 2 : 1, chosen ? 0xffd060 : 0x4a5a70));
      card.setInteractive({ useHandCursor: true });
      card.on('pointerover', () => {
        if (this.sel !== i) {
          this.sel = i;
          this.redraw();
        }
      });
      card.on('pointerdown', () => {
        this.sel = i;
        this.press();
      });
      add(this.add.text(x, 136, chosen ? `> ${label} <` : label, font(10, chosen ? '#ffffff' : '#ffe08a')).setOrigin(0.5, 0));
      add(this.add.text(x, 156, this.summary(b), font(9)).setOrigin(0.5, 0));
      if (b.savedAt > 0) {
        add(this.add.text(x, 170, t('title.savedAgo', { when: relTime(Date.now() - b.savedAt) }), font(9, '#8fa3b8')).setOrigin(0.5, 0));
      }
    });
    add(this.add.text(CX, 206, t('title.pickWarn'), font(9, '#ff9f80')).setOrigin(0.5, 0));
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
    out.push({ label: t('opt.title'), enabled: true, press: () => SettingsScene.open(this, this.args.store) });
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
    if (this.scene.isActive('settings')) return;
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
    if (this.scene.isActive('settings')) return;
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
    if (force) {
      this.settled = true;
      account = null;
      this.saver = null;
    }
    this.account = account;
    if (!account) {
      this.setPhase('ready');
      return;
    }
    void this.readCloud(account);
  }

  private makeSaver(account: Account, opts: CloudSaverOptions = {}): CloudSaver {
    return new CloudSaver(account.doc, this.args.store, { ...opts, onFail: cloudNote });
  }

  /** Signed in: read the cloud save and decide which save to play. */
  private async readCloud(account: Account): Promise<void> {
    let body: unknown = null;
    let known = true;
    try {
      body = await withTimeout(account.doc.read(), READ_TIMEOUT_MS);
    } catch {
      known = false;
    }
    if (this.settled || !this.scene.isActive()) return;
    const raw = this.args.store;
    if (!known) {
      // Never overwrite a cloud save we could not see: the saver waits for a later successful read.
      this.cloudUnknown = true;
      this.saver = this.makeSaver(account, { paused: true });
      this.setPhase('ready');
      return;
    }
    const cloud = isBundle(body) ? body : null;
    const d = decide(realLocal(raw), cloud, raw.getItem(CLOUD_SYNCED_KEY));
    const cloudHash = cloud ? hashText(cloud.save) : null;
    if (d.kind === 'ask') {
      this.pickFrom = { local: d.local, cloud: d.cloud };
      this.setPhase('pick');
      return;
    }
    if (d.kind === 'useCloud') this.takeCloud(cloud!);
    if (d.kind === 'useLocal') this.uploadAtStart = d.upload;
    this.saver = this.makeSaver(account, { syncedHash: d.kind === 'useLocal' && d.upload ? null : cloudHash });
    this.setPhase('ready');
  }

  /** Copy the cloud save into the browser store, so Continue loads it. */
  private takeCloud(cloud: CloudBundle): void {
    const raw = this.args.store;
    writeBundleToStore(raw, cloud);
    raw.setItem(CLOUD_SYNCED_KEY, hashText(cloud.save));
    raw.setItem(LOCAL_SAVED_AT_KEY, String(cloud.savedAt));
  }

  private pickCloud(): void {
    const cloud = this.pickFrom!.cloud;
    this.takeCloud(cloud);
    this.saver = this.makeSaver(this.account!, { syncedHash: hashText(cloud.save) });
    this.setPhase('ready');
  }

  private pickLocal(): void {
    this.saver = this.makeSaver(this.account!);
    this.uploadAtStart = true;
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
    const account = this.account;
    const saver = account ? this.saver : null;
    startGame(this, s, this.args.persistent, saver);
    if (!account || !saver) return;
    s.note(t('note.cloudOn'));
    if (this.cloudUnknown) {
      s.note(t('note.cloudUnknown'));
      retryCloudLater(account, saver, this.args.store);
    }
    if (this.uploadAtStart) saver.markDirty();
    void saver.flush();
  }

  /** Every piece of text on the title now. Public for the e2e tests. */
  texts(): string[] {
    return this.layer.list.filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text).map((o) => o.text);
  }
}
