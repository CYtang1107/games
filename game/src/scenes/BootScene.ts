import Phaser from 'phaser';
import { noticeText } from '../game/noticeText';
import { session, setSession } from '../game/runtime';
import { Session } from '../game/session';
import { safeStore } from '../game/storage';
import { VIEW_W } from '../game/tuning';
import { bakeArtTiles } from './artTiles';
import { makeTextures } from './textures';

const TEXT = { fontFamily: 'monospace', fontSize: '10px', color: '#e8f5e0', resolution: 2 };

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
    const seed = Math.floor(Math.random() * 2_000_000_000) + 1;
    const boot = Session.boot(store, seed);
    if (boot.kind === 'ready') {
      this.begin(boot.session, persistent);
      return;
    }
    // Saves exist but none could be loaded. Show why, and write nothing until the player chooses.
    const lines = boot.notices.map(noticeText).filter((t): t is string => t !== null);
    this.add.text(16, 16, ['[SYSTEM]', ...lines].join('\n'), { ...TEXT, wordWrap: { width: VIEW_W - 32 } });
    const button = this.add
      .text(16, 200, '[ Start a new game ]', { ...TEXT, fontSize: '12px', color: '#ffe08a' })
      .setInteractive({ useHandCursor: true });
    button.on('pointerdown', () => this.begin(Session.fresh(store, seed), persistent));
  }

  private begin(s: Session, persistent: boolean): void {
    if (!persistent) s.note('This browser is not keeping saves. Progress lasts until the page closes.');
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
