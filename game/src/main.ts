import { FishingScene } from './scenes/FishingScene';
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './game/tuning';
import { BootScene } from './scenes/BootScene';
import { DungeonScene } from './scenes/DungeonScene';
import { TitleScene } from './scenes/TitleScene';
import { UIScene } from './scenes/UIScene';
import { WorldScene } from './scenes/WorldScene';
import { SettingsScene } from './scenes/SettingsScene';
import { IntroScene } from './scenes/IntroScene';
import { FinaleScene } from './scenes/FinaleScene';
import { EndingScene } from './scenes/EndingScene';
import { installFullscreen } from './scenes/fullscreen';
import { loadDisplay } from './game/prefs';
import { loadBindings } from './game/bindings';
import { safeStore } from './game/storage';

// Display choices (fullscreen, shake, reduced motion) and key bindings are read before any scene starts.
const prefsStore = safeStore().store;
loadDisplay(prefsStore);
loadBindings(prefsStore);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  pixelArt: true,
  backgroundColor: '#1d2b1f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, fullscreenTarget: 'game' },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { activePointers: 3, gamepad: true },
  scene: [BootScene, TitleScene, WorldScene, DungeonScene, FinaleScene, UIScene, FishingScene, SettingsScene, IntroScene, EndingScene],
});
installFullscreen(game, prefsStore);

// Dev builds only: lets play-tests inspect the running game from the browser console.
if (import.meta.env.DEV) (globalThis as { ascentGame?: Phaser.Game }).ascentGame = game;
