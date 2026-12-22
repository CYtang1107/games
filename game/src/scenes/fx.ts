import Phaser from 'phaser';
import { lastInput } from '../game/inputMode';
import { display, motionReduced } from '../game/prefs';
import { rumble } from '../game/rumble';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type EmitterConfig = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

/** True when the player (Settings) or else the system asks for less motion: then there is no screen shake and no hit-stop. */
export function reducedMotion(): boolean {
  return motionReduced(display(), typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);
}

const FONT = { fontFamily: 'monospace', stroke: '#000000', strokeThickness: 2, resolution: 2 };

/** One-shot effects for a play scene: particles, floating numbers, shake and hit-stop. */
export class Fx {
  /** Scene-clock time until which the arena holds still (hit-stop). */
  stopUntil = 0;
  /** Read live, so a Settings change applies at once. */
  private get calm(){return reducedMotion();}
  private readonly sparks: Emitter;
  private readonly dustCloud: Emitter;
  private readonly drops: Emitter;
  private readonly chipsOut: Emitter;
  private readonly flare: Emitter;
  private readonly smoke: Emitter;

  constructor(private readonly scene: Phaser.Scene) {
    const make = (cfg: EmitterConfig) => scene.add.particles(0, 0, 'spark', { emitting: false, ...cfg }).setDepth(8);
    this.sparks = make({ lifespan: 260, speed: { min: 40, max: 110 }, scale: { start: 1.2, end: 0 }, tint: [0xffffff, 0xffe066] });
    this.dustCloud = make({ lifespan: 420, speed: { min: 8, max: 28 }, scale: { start: 1.6, end: 0.4 }, alpha: { start: 0.6, end: 0 }, tint: 0xc8b490 });
    this.drops = make({ lifespan: 520, speed: { min: 30, max: 70 }, angle: { min: -150, max: -30 }, gravityY: 220, scale: { start: 1.2, end: 0.6 }, tint: 0x9ad0ff });
    this.chipsOut = make({ lifespan: 460, speed: { min: 40, max: 90 }, angle: { min: -160, max: -20 }, gravityY: 260, tint: [0x80808c, 0xd08a3c] });
    this.flare = make({ lifespan: 520, speed: { min: 60, max: 140 }, scale: { start: 1.5, end: 0 }, alpha: { start: 1, end: 0 } });
    this.smoke = make({ lifespan: 520, speed: { min: 10, max: 40 }, scale: { start: 2.2, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: 0xd0d0d8 });
  }

  hit(x: number, y: number, crit: boolean): void {
    this.sparks.explode(crit ? 10 : 5, x, y);
  }

  finisher(x:number,y:number,color:number):void {
    this.hitStop(85);
    this.burst(x,y,color);
    this.floatText(x,y-24,'×3','#ffe098','10px',470);
    if(this.calm)return;
    const cross=this.scene.add.graphics().setPosition(x,y).setDepth(7);
    for(const sign of [-1,1]){
      cross.fillStyle(color).fillTriangle(-17,-12*sign,-4,1*sign,19,13*sign);
      cross.lineStyle(1,0xffffff).lineBetween(-13,-9*sign,14,10*sign);
    }
    this.scene.tweens.add({targets:cross,scale:1.6,alpha:0,duration:220,onComplete:()=>cross.destroy()});
  }

  dust(x: number, y: number): void {
    this.dustCloud.explode(6, x, y + 6);
  }

  splash(x: number, y: number, count = 8): void {
    this.drops.explode(count, x, y);
  }

  chips(x: number, y: number): void {
    this.chipsOut.explode(7, x, y);
  }

  /** An element-coloured burst for a skill. */
  burst(x: number, y: number, color: number): void {
    this.flare.setParticleTint(color);
    this.flare.explode(16, x, y);
  }

  /** A monster falls. */
  puff(x: number, y: number): void {
    this.smoke.explode(10, x, y);
  }

  levelUp(x: number, y: number): void {
    this.burst(x, y, 0xffd040);
    this.floatText(x, y - 14, 'LEVEL UP', '#ffd040', '10px', 1100);
  }

  /** A floating number: white for damage dealt, big yellow for a critical hit, red for damage taken, green for healing. */
  number(x: number, y: number, amount: number, kind: 'dealt' | 'crit' | 'taken' | 'heal'): void {
    const color = kind === 'crit' ? '#ffe066' : kind === 'taken' ? '#ff7070' : kind === 'heal' ? '#8ef0a8' : '#ffffff';
    this.floatText(x, y - 8, (kind === 'heal' ? '+' : '') + String(amount), color, kind === 'crit' ? '11px' : '8px', 650);
  }

  shake(strong = false): void {
    // Read each time, so a change in Settings applies at once.
    if (display().shake && lastInput() === 'pad') rumble(strong);
    if (!reducedMotion() && display().shake) this.scene.cameras.main.shake(strong ? 180 : 110, strong ? 0.008 : 0.004);
  }

  hitStop(ms: number): void {
    if (!reducedMotion()) this.stopUntil = Math.max(this.stopUntil, this.scene.time.now + ms);
  }

  /** Rising motes over a gate or portal, until the returned emitter is destroyed. */
  motes(x: number, y: number, color: number): Emitter {
    return this.scene.add.particles(x, y, 'spark', {
      frequency: 160, lifespan: 1100, speedY: { min: -22, max: -8 }, speedX: { min: -4, max: 4 },
      x: { min: -6, max: 6 }, alpha: { start: 0.9, end: 0 }, scale: { start: 1, end: 0.3 }, tint: color,
    }).setDepth(3);
  }

  heal(x: number, y: number, amount: number): void {
    this.floatText(x, y - 12, '+' + amount, '#88ffba', '9px', 850);
    this.burst(x, y, 0x72edaf);
  }

  private floatText(x: number, y: number, text: string, color: string, size: string, ms: number): void {
    const t = this.scene.add.text(x, y, text, { ...FONT, fontSize: size, color }).setOrigin(0.5).setDepth(9);
    this.scene.tweens.add({ targets: t, y: y - 16, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }
}
