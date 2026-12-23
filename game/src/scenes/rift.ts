import Phaser from 'phaser';
import { RIFT_LEAVE, RIFT_WAVES, riftWave, type RiftFoe } from '../core/rifts';
import { sfx } from '../audio/player';
import { t } from '../i18n';
import { TILE } from '../game/tuning';
import type { Point } from '../world/map';
import { reducedMotion, type Fx } from './fx';

export const RIFT_COLOR = 0xff5f8a;

export interface RiftHost {
  fx: Fx;
  player: { x: number; y: number };
  kinds: readonly string[];
  spawn(id: string, foe: RiftFoe, x: number, y: number): void;
  /** Take the rift's living monsters off the field. */
  clear(ids: ReadonlySet<string>): void;
  note(text: string): void;
  /** All waves beaten: pay out. */
  closed(): void;
}

/** Today's rift on the field: the tear, its label and the waves that come out of it. */
export class Rift {
  readonly x: number;
  readonly y: number;
  /** 0 until the seal is broken, then the wave being fought. */
  wave = 0;
  private readonly alive = new Set<string>();
  private nextAt: number | null = null;
  private readonly parts: Phaser.GameObjects.GameObject[];
  private readonly label: Phaser.GameObjects.Text;

  constructor(private readonly scene: Phaser.Scene, readonly at: Point, private readonly host: RiftHost) {
    this.x = (at.x + 0.5) * TILE;
    this.y = (at.y + 0.5) * TILE;
    const glow = scene.add.image(this.x, this.y, 'light').setTint(RIFT_COLOR).setAlpha(0.5).setDisplaySize(64, 48).setDepth(1.6);
    const tear = scene.add.image(this.x, this.y, 'gate').setTint(RIFT_COLOR).setScale(1.3).setDepth(2);
    this.label = scene.add.text(this.x, this.y - 18, t('rift.name'), { fontFamily: 'monospace', fontSize: '8px', color: '#ffb3c8', backgroundColor: '#1a0a14', resolution: 2 })
      .setOrigin(0.5).setDepth(6);
    if (!reducedMotion()) scene.tweens.add({ targets: [tear, glow], alpha: 0.35, duration: 650, yoyo: true, repeat: -1 });
    this.parts = [glow, tear, this.label, host.fx.motes(this.x, this.y + 4, RIFT_COLOR)];
  }

  /** Its monsters never respawn like the region's own do. */
  owns(id: string): boolean {
    return id.startsWith('rift:');
  }

  fell(id: string): void {
    this.alive.delete(id);
  }

  begin(): void {
    if (this.wave > 0) return;
    this.host.note(t('note.riftBroken'));
    this.host.fx.shake(true);
    sfx('portal');
    this.send(1);
    this.nextAt = null;
  }

  update(now: number): void {
    if (this.wave === 0) return;
    const { player } = this.host;
    if (Math.hypot(player.x - this.x, player.y - this.y) > RIFT_LEAVE * TILE) {
      this.host.note(t('note.riftLost'));
      this.reset();
      return;
    }
    if (this.alive.size > 0) return;
    if (this.nextAt === null) this.nextAt = now + 900; // a breath between waves
    if (now < this.nextAt) return;
    this.nextAt = null;
    if (this.wave < RIFT_WAVES) this.send(this.wave + 1);
    else {
      this.wave = 0;
      this.host.fx.burst(this.x, this.y, RIFT_COLOR);
      this.host.closed();
    }
  }

  /** The player fell or walked away: the waves start over next time. */
  reset(): void {
    this.host.clear(this.alive);
    this.alive.clear();
    this.wave = 0;
    this.nextAt = null;
    this.label.setText(t('rift.name'));
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.parts);
    for (const p of this.parts) p.destroy();
  }

  private send(wave: number): void {
    this.wave = wave;
    this.label.setText(`${t('rift.name')} ${wave}/${RIFT_WAVES}`);
    const foes = riftWave(wave, this.host.kinds);
    foes.forEach((foe, i) => {
      const id = `rift:${wave}:${i}`;
      const a = (i / foes.length) * Math.PI * 2 + wave;
      this.alive.add(id);
      this.host.spawn(id, foe, this.x + Math.cos(a) * 28, this.y + Math.sin(a) * 28);
    });
    this.host.fx.burst(this.x, this.y, RIFT_COLOR);
  }
}
