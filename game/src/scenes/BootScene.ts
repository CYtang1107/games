import Phaser from 'phaser';
import { installAudio } from '../audio/player';
import { readAudio } from '../audio/settings';
import { initLang, measureString, px, t, textRes } from '../i18n';
import { noticeText } from '../game/noticeText';
import { session, setSession } from '../game/runtime';
import { Session } from '../game/session';
import { safeStore } from '../game/storage';
import { VIEW_W } from '../game/tuning';
import { bakeArtTiles } from './artTiles';
import { makeTextures } from './textures';

const text = (size: number) => ({ fontFamily: 'monospace', fontSize: px(size), testString: measureString(), color: '#e8f5e0', resolution: textRes() });

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    // Kenney "Tiny Town" and "Tiny Dungeon" (CC0), 16 px tiles, 12 per row.
    this.load.spritesheet('town', 'art/kenney-town.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('dungeon', 'art/kenney-dungeon.png', { frameWidth: 16, frameHeight: 16 });
  }

  create(): void {
    makeTextures(this);
    bakeArtTiles(this);
    const { store, persistent } = safeStore();
    // Before any notice text is made: the saved choice, else the browser's language.
    initLang(store, navigator.languages?.length ? navigator.languages : [navigator.language]);
    installAudio(readAudio(store));
    const seed = Math.floor(Math.random() * 2_000_000_000) + 1;
    const boot = Session.boot(store, seed);
    if (boot.kind === 'ready') {
      this.begin(boot.session, persistent);
      return;
    }
    // Saves exist but none could be loaded. Show why, and write nothing until the player chooses.
    const lines = boot.notices.map(noticeText).filter((t): t is string => t !== null);
    this.add.text(16, 16, [t('boot.header'), ...lines].join('\n'), { ...text(10), wordWrap: { width: VIEW_W - 32, useAdvancedWrap: true } });
    const button = this.add
      .text(16, 200, t('boot.newGame'), { ...text(12), color: '#ffe08a' })
      .setInteractive({ useHandCursor: true });
    button.on('pointerdown', () => this.begin(Session.fresh(store, seed), persistent));
  }

  private begin(s: Session, persistent: boolean): void {
    if (!persistent) s.note(t('note.noStorage'));
    setSession(s);
    // Always the current session: a loaded save replaces it (see restart.ts).
    const saveNow = () => session().save();
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveNow();
    });
    this.scene.start('world');
    this.scene.launch('ui');
  }
}
