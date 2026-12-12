import { FishingScene } from './scenes/FishingScene';
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './game/tuning';
import { BootScene } from './scenes/BootScene';
import { DungeonScene } from './scenes/DungeonScene';
import { TitleScene } from './scenes/TitleScene';
import { UIScene } from './scenes/UIScene';
import { WorldScene } from './scenes/WorldScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  pixelArt: true,
  backgroundColor: '#1d2b1f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { activePointers: 3, gamepad: true },
  scene: [BootScene, TitleScene, WorldScene, DungeonScene, UIScene, FishingScene],
});

// Dev builds only: lets play-tests inspect the running game from the browser console.
if (import.meta.env.DEV) (globalThis as { ascentGame?: Phaser.Game }).ascentGame = game;
