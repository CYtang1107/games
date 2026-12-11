import Phaser from 'phaser';

class Hello extends Phaser.Scene {
  create(): void {
    this.add.text(16, 16, 'Ascent', { fontFamily: 'monospace', fontSize: '16px', color: '#e8f5e0' });
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: '#1d2b1f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Hello],
});
