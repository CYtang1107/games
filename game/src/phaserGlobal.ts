// Used only by the "cdn" build: Phaser comes from a <script> tag as the global `Phaser`.
const Phaser = (globalThis as unknown as { Phaser: typeof import('phaser') }).Phaser;
export default Phaser;
