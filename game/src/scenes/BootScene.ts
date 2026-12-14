import { display, setDisplay } from '../game/prefs';
import Phaser from 'phaser';
import { installAudio } from '../audio/player';
import { readAudio } from '../audio/settings';
import { initLang } from '../i18n';
import { safeStore } from '../game/storage';
import { bakeArtTiles } from './artTiles';
import { makeTextures } from './textures';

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
    // The pause panel's old reduce-motion choice ('ascent.calm') now lives in the Settings display prefs.
    if (store.getItem('ascent.calm') === '1' && display().reduceMotion === null) setDisplay({ ...display(), reduceMotion: true }, store);
    installAudio(readAudio(store));
    const seed = Math.floor(Math.random() * 2_000_000_000) + 1;
    // The title screen makes the session: it may first swap in the player's cloud save.
    this.scene.start('title', { store, persistent, seed });
  }
}
