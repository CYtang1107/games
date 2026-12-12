import { defineConfig, type Plugin } from 'vite';

const PHASER_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/phaser/3.90.0/phaser.min.js';

/** In "cdn" mode, load Phaser from cdnjs and leave it out of the bundle (used for the hosted link). */
function phaserFromCdn(): Plugin {
  return {
    name: 'phaser-from-cdn',
    transformIndexHtml: () => [{ tag: 'script', attrs: { src: PHASER_CDN }, injectTo: 'head' }],
  };
}

// base './' makes the built files work from any folder or host.
export default defineConfig(({ mode }) => ({
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
  ...(mode === 'cdn'
    ? {
        plugins: [phaserFromCdn()],
        resolve: { alias: { phaser: '/src/phaserGlobal.ts' } },
      }
    : {}),
}));
