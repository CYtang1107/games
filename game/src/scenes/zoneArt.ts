import type Phaser from 'phaser';
import type { Zone } from '../game/patterns';

/** Warning shapes for boss attacks, shared by DungeonScene and FinaleScene. All positions are world pixels. */
type G = Phaser.GameObjects.Graphics;
export interface Bounds { west: number; east: number; north: number; south: number }

/** Red zones that hurt when the warning ends; the pale ring closes in as it runs. `faint` suits many overlapping zones. */
export function drawZones(g: G, zones: readonly Zone[], progress: number, faint = false): void {
  for (const z of zones) {
    if (z.inner) {
      const mid = (z.inner + z.radius) / 2;
      g.lineStyle(z.radius - z.inner, 0xff452c, 0.32).strokeCircle(z.x, z.y, mid);
      g.lineStyle(1, 0xffbe6e).strokeCircle(z.x, z.y, z.inner);
    } else {
      g.fillStyle(0xff372c, faint ? 0.10 : 0.25).fillCircle(z.x, z.y, z.radius);
    }
    g.lineStyle(1, 0xff8460, faint ? 0.52 : 1).strokeCircle(z.x, z.y, z.radius);
    g.lineStyle(1, 0xffdf93).strokeCircle(z.x, z.y, z.radius - (z.radius - (z.inner ?? 0)) * progress);
  }
}

/** The small cast bar over the boss. */
export function drawCastBar(g: G, boss: { x: number; y: number }, progress: number): void {
  g.fillStyle(0x240e24).fillRect(boss.x - 16, boss.y - 24, 32, 4);
  g.fillStyle(0xffb05e).fillRect(boss.x - 15, boss.y - 23, 30 * progress, 2);
}

/** The whole arena is about to burn (`color`) but for the safe circles. */
export function drawSafeSpots(g: G, a: Bounds, spots: readonly Zone[], progress: number, color = 0xff452c, alpha = 0.12): void {
  g.fillStyle(color, alpha + 0.2 * progress).fillRect(a.west, a.north, a.east - a.west, a.south - a.north);
  for (const z of spots) {
    g.fillStyle(0x10303e, 0.9).fillCircle(z.x, z.y, z.radius);
    g.lineStyle(2, 0x8fffe0).strokeCircle(z.x, z.y, z.radius);
    g.lineStyle(1, 0xffdf93).strokeCircle(z.x, z.y, z.radius + 4 * (1 - progress));
  }
}

/** The blow itself: a flash over the arena that spares the safe circles. */
export function flashArena(scene: Phaser.Scene, a: Bounds, spots: readonly Zone[], color = 0xff8132, alpha = 0.5): void {
  const flash = scene.add.graphics().setDepth(3.5);
  flash.fillStyle(color, alpha).fillRect(a.west, a.north, a.east - a.west, a.south - a.north);
  for (const z of spots) flash.fillStyle(0x0f2c3a, 0.9).fillCircle(z.x, z.y, z.radius);
  scene.tweens.add({ targets: flash, alpha: 0, duration: 320, onComplete: () => flash.destroy() });
}

/** Three stars circling a stunned boss, `t` ms into its animation. */
export function drawStunStars(g: G, boss: { x: number; y: number }, t: number): void {
  for (let i = 0; i < 3; i++) {
    const a = t / 200 + i * Math.PI * 2 / 3;
    g.fillStyle(0xffe08a).fillCircle(boss.x + 12 * Math.cos(a), boss.y - 26 + 3 * Math.sin(a), 2);
  }
}
