import Phaser from 'phaser';
import { sfx } from '../audio/player';
import { FINALE_BOSS, type Ending } from '../core/finale';
import type { DerivedStats } from '../core/GameCore';
import { Monster, monsterFrame } from '../entities/Monster';
import { stagger } from '../game/combat';
import { climberPhase, DARK_STUN_MS, finaleVolley, volleyHits, type Echo, type FinaleVolley } from '../game/finalePatterns';
import { session, type MapMarker } from '../game/runtime';
import { TILE } from '../game/tuning';
import { measureString, px, t, textRes, type MsgKey } from '../i18n';
import { nameText } from '../i18n/names';
import { buildFinaleMap, finaleArena, type FinaleMap } from '../world/finaleMap';
import { ArenaScene, type HitOptions } from './ArenaScene';
import { BossEntrance } from './bossEntrance';
import type { InputSnapshot } from './controls';
import { drawLantern, drawTallGate } from './gateArt';
import { reducedMotion } from './fx';
import type { Light } from './lighting';
import { drawCastBar, drawSafeSpots, drawStunStars, drawZones, flashArena } from './zoneArt';

const GOLD = 0xffd257;
const DARK = 0x7b45c8;
const SKIN = 'first_climber';
/** How long each line of the kneeling Climber stays, unless the player moves it on. */
const LINE_MS = 3000;
const LINES: readonly MsgKey[] = ['finale.kneel1', 'finale.kneel2', 'finale.kneel3'];
/** A move centred on the Climber waits this long for the player to come near, then the next one takes its turn. */
const WAIT_MS = 2500;
/** The colour and power of each kind of blow. */
const BLOW = { charge: { color: 0xfff0c0, power: 1 }, crescent: { color: GOLD, power: 1.1 }, echo: { color: 0x9fe8ff, power: 1.15 }, dark: { color: DARK, power: 1.25 } };
const ECHO_COLOR: Record<Echo, number> = { slime_king: 0x7df09a, bell_colossus: 0xf0c090, lantern_wraith: 0xfff0b0, golden_dragon: 0xffce45 };

export type FinaleOutcome = 'FinaleLost' | 'FinaleWon';

/**
 * Behind the First Gate: one arena, the First Climber in three phases, then the choice. Not a gate run:
 * there is no loot to lose, a fall sends the player home, and a reload starts at home again.
 */
export class FinaleScene extends ArenaScene {
  /** Read by the HUD: this place has its own name and music. */
  readonly place = 'finale' as const;
  private map!: FinaleMap;
  private readonly arena = finaleArena();
  private boss!: Monster;
  private entrance: BossEntrance | null = null;
  private started = false;
  private leaving = false;
  private warning!: Phaser.GameObjects.Graphics;
  private gateArt!: Phaser.GameObjects.Graphics;
  private gate = { open: 0 };
  private echoes: Phaser.GameObjects.Image[] = [];
  private phase: 1 | 2 | 3 = 1;
  private turn = 0;
  private seed = 1;
  /** Time until the next volley may start. */
  private rest = 1400;
  private waited = 0;
  private volley: FinaleVolley | null = null;
  private volleyMs = 0;
  /** Game time until which the wave of dark has left the Climber open. */
  private openUntil = 0;
  private kneeling = false;
  private fightMs = 0;
  private line = -1;
  private lineMs = 0;
  private caption: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('finale');
  }

  get introducingBoss(): boolean {
    return !!this.entrance;
  }

  /** For the browser tests and the HUD: where the fight stands. */
  get stage(): { phase: 1 | 2 | 3; kind: string | null; kneeling: boolean; line: number; open: boolean } {
    return { phase: this.phase, kind: this.volley?.kind ?? null, kneeling: this.kneeling, line: this.line, open: session().time < this.openUntil };
  }

  init(): void {
    this.ready = false;
    this.entrance = null;
    this.started = this.leaving = this.kneeling = false;
    this.gate = { open: 0 };
    this.echoes = [];
    this.phase = 1;
    this.turn = this.waited = this.volleyMs = this.openUntil = this.fightMs = this.lineMs = 0;
    this.rest = 1400;
    this.volley = null;
    this.line = -1;
    this.caption = null;
    this.squad = null;
    this.time.paused = false;
  }

  create(): void {
    const s = session();
    this.seed = (s.core.state.world.day * 7919 + (s.core.state.finale?.wins ?? 0)) >>> 0;
    this.map = buildFinaleMap();
    this.setupArena(this.map, this.map.entrance);
    this.cameras.main.setBackgroundColor(0x07050d);
    this.decorate();
    this.warning = this.add.graphics().setDepth(2.9);
    const at = this.map.boss;
    const def = { ...FINALE_BOSS, name: nameText(FINALE_BOSS.name) };
    this.boss = new Monster(this, def, { id: FINALE_BOSS.id, ...at }, (at.x + 0.5) * TILE, (at.y + 0.5) * TILE, 2, SKIN);
    this.monsters.add(this.boss);
    this.boss.setVisible(false);
    this.raiseSquad();
    this.events.once('shutdown', () => this.dropCaption());
    this.cameras.main.fadeIn(300, 4, 3, 8);
  }

  private decorate(): void {
    const a = this.arena;
    const g = this.add.graphics().setDepth(0.5);
    // Dark stone: a cold wash over the cave floor, with a worn path from the entrance to the Gate.
    g.fillStyle(0x0a0818, 0.45).fillRect(a.west, a.north, a.east - a.west, a.south - a.north);
    const mid = (a.west + a.east) / 2;
    g.fillStyle(0x8a80a8, 0.1).fillRect(mid - 14, a.north, 28, a.south - a.north);
    g.lineStyle(1, 0x9a8fc0, 0.22).strokeCircle(mid, (a.north + a.south) / 2, 58).strokeCircle(mid, (a.north + a.south) / 2, 62);
    this.gateArt = this.add.graphics().setDepth(1);
    drawTallGate(this.gateArt, mid, a.north, 0);
    const lamps = this.add.graphics().setDepth(3.6);
    for (const p of this.map.lanterns) {
      const x = (p.x + 0.5) * TILE, y = (p.y + 0.9) * TILE;
      drawLantern(lamps, x, y);
      const glow = this.add.image(x, y - 12, 'light').setTint(0xff9a4a).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(40, 40).setAlpha(0.35).setDepth(21);
      if (!reducedMotion()) this.tweens.add({ targets: glow, alpha: 0.2, duration: 900 + (p.y % 5) * 130, yoyo: true, repeat: -1 });
    }
  }

  // ---- the arena's own rules ----

  protected liveMonsters(): Monster[] {
    return this.entrance || this.kneeling || !this.started ? [] : super.liveMonsters();
  }

  protected hitMonster(m: Monster, amount: number, o: HitOptions, stats: DerivedStats): void {
    if (this.entrance || this.kneeling || !this.started) return;
    super.hitMonster(m, amount, o, stats);
  }

  protected darkness(): number {
    return this.phase === 3 ? 0.68 : 0.6;
  }

  protected darkColor(): number {
    return 0x08051a;
  }

  protected lightSources(): Light[] {
    const at = (p: { x: number; y: number }, radius: number): Light => ({ x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, radius });
    const floor = { x: (this.arena.west + this.arena.east) / 2, y: (this.arena.north + this.arena.south) / 2 };
    return [...super.lightSources(), { ...floor, radius: 165 }, ...this.map.lanterns.map((p) => at(p, 40)), at(this.map.gate, 64 + 50 * this.gate.open),
      { x: this.boss.x, y: this.boss.y, radius: 56 }, ...(this.volley?.safe ?? []).map((z) => ({ x: z.x, y: z.y, radius: 34 }))];
  }

  protected mapTitle(): string {
    return t('finale.name');
  }

  protected mapMarkers(): MapMarker[] {
    return [{ x: this.map.gate.x, y: this.map.gate.y, kind: 'finale' }, ...(this.kneeling ? [] : [{ x: this.boss.x / TILE - 0.5, y: this.boss.y / TILE - 0.5, kind: 'boss' as const }])];
  }

  protected bossForHud(): Monster | null {
    return this.started && !this.kneeling ? this.boss : null;
  }

  update(time: number, delta: number): void {
    if (!this.ready || this.dead) return super.update(time, delta);
    if (!this.started && !this.entrance) this.introduce();
    if (this.entrance) {
      this.controls.read(); // keys pressed during the entrance do nothing afterwards
      if (this.entrance.advance(delta)) {
        this.entrance = null;
        this.started = true;
        this.boss.setVisible(true);
        this.time.paused = false;
        this.physics.world.resume();
        this.player.grantInvuln(session().time, 650);
        session().note(t('finale.say1'));
      }
      this.updateLighting();
      return;
    }
    this.caption?.setVisible(!this.uiOpen);
    super.update(time, delta);
  }

  private introduce(): void {
    this.player.setVelocity(0, 0);
    this.physics.world.pause();
    this.time.paused = true;
    this.entrance = new BossEntrance(this, this.boss, { color: GOLD, top: t('finale.header'), bottom: t('finale.foot') });
  }

  // ---- the fight ----

  protected specialAttack(m: Monster, dt: number, now: number, stats: DerivedStats): boolean {
    if (m !== this.boss) return false;
    if (now < this.openUntil) {
      // The dark is spent: the Climber stands open to every blow.
      m.setVelocity(0, 0);
      m.setAngle(0);
      m.showState(now);
      drawStunStars(this.warning.clear(), m, now);
      return true;
    }
    if (!this.volley) {
      this.warning.clear();
      // Never cut short a warning already on screen: phases change between volleys.
      const phase = climberPhase(m.hp, m.def.hp);
      if (phase !== this.phase) this.enterPhase(phase, m);
      if (m.brain.state === 'telegraph' || m.staggerUntil > now) return false;
      this.rest -= dt;
      if (this.rest > 0) return false;
      const next = finaleVolley(this.phase, this.turn, m, this.player, this.arena, this.seed);
      if (Phaser.Math.Distance.Between(m.x, m.y, this.player.x, this.player.y) > next.range) {
        // Walk closer first; a player who keeps away only makes the Climber choose again.
        this.waited += dt;
        if (this.waited > WAIT_MS) {
          this.waited = 0;
          this.turn++;
        }
        return false;
      }
      this.begin(next);
    }
    this.warn(m, dt);
    if (this.volleyMs >= this.volley!.warnMs) this.strike(m, now, stats);
    return true;
  }

  private enterPhase(phase: 1 | 2 | 3, m: Monster): void {
    // One huge blow can skip phase two; its line is skipped with it.
    this.phase = phase;
    this.turn = this.waited = 0;
    this.rest = 700;
    m.def.name = nameText(FINALE_BOSS.name) + (phase === 2 ? '  II' : '  III');
    session().note(t(phase === 2 ? 'finale.say2' : 'finale.say3'));
    this.fx.burst(m.x, m.y, phase === 2 ? 0x9fe8ff : DARK);
    this.fx.hitStop(110);
    if (phase < 3) return;
    // The Gate opens behind them.
    sfx('portal');
    this.fx.shake(true);
    const mid = (this.arena.west + this.arena.east) / 2;
    this.tweens.add({ targets: this.gate, open: 1, duration: reducedMotion() ? 1 : 1200, ease: 'Quad.easeInOut',
      onUpdate: () => drawTallGate(this.gateArt.clear(), mid, this.arena.north, this.gate.open) });
    this.fx.motes(mid, this.arena.north - 20, 0xb47cff);
  }

  private begin(v: FinaleVolley): void {
    this.volley = v;
    this.volleyMs = this.waited = 0;
    this.turn++;
    if (!v.echo) {
      if (v.kind === 'dark') sfx('portal');
      return;
    }
    // A faint image of the guardian whose move this is stands behind the Climber.
    const m = this.boss;
    const dragon = v.echo === 'golden_dragon';
    const img = this.add.image(m.x, m.y - 26, dragon ? 'warden5' : 'dungeon', dragon ? undefined : monsterFrame(v.echo))
      .setScale(3.2).setTint(ECHO_COLOR[v.echo]).setAlpha(0).setDepth(3.8);
    this.tweens.add({ targets: img, alpha: 0.45, duration: 200 });
    this.echoes.push(img);
  }

  private warn(m: Monster, dt: number): void {
    const v = this.volley!;
    this.volleyMs += dt;
    const progress = Math.min(1, this.volleyMs / v.warnMs);
    m.setVelocity(0, 0);
    m.setAngle(Math.sin(progress * Math.PI) * -14);
    m.setTint(v.kind === 'dark' ? 0xc79bff : progress > 0.8 ? 0xff9474 : 0xffdb9b);
    const g = this.warning.clear();
    if (v.kind === 'dark') {
      drawSafeSpots(g, this.arena, v.safe, progress, 0x4a1f8a, 0.3);
      this.pointToSafety(g, v);
    }
    else drawZones(g, v.zones, progress, v.echo === 'golden_dragon');
    drawCastBar(g, m, progress);
  }

  /** A small arrow beside the player toward the nearest safe circle, until they stand in one. */
  private pointToSafety(g: Phaser.GameObjects.Graphics, v: FinaleVolley): void {
    const p = this.player;
    if (!volleyHits(v, p)) return;
    const far = (z: { x: number; y: number }) => Math.hypot(z.x - p.x, z.y - p.y);
    const z = [...v.safe].sort((a, b) => far(a) - far(b))[0]!;
    const a = Math.atan2(z.y - p.y, z.x - p.x), x = p.x + 20 * Math.cos(a), y = p.y + 20 * Math.sin(a);
    g.fillStyle(0x8fffe0).fillTriangle(x + 7 * Math.cos(a), y + 7 * Math.sin(a), x + 5 * Math.cos(a + 2.2), y + 5 * Math.sin(a + 2.2), x + 5 * Math.cos(a - 2.2), y + 5 * Math.sin(a - 2.2));
  }

  private strike(m: Monster, now: number, stats: DerivedStats): void {
    const v = this.volley!;
    const { color, power } = BLOW[v.kind];
    if (v.kind === 'dark') {
      flashArena(this, this.arena, v.safe, DARK, 0.7);
      this.fx.shake(true);
    } else {
      const flash = this.add.graphics().setDepth(3.5);
      const ink = v.echo ? ECHO_COLOR[v.echo] : color;
      for (const [i, z] of v.zones.entries()) {
        if (z.inner !== undefined) flash.lineStyle(z.radius - z.inner, ink, 0.5).strokeCircle(z.x, z.y, (z.inner + z.radius) / 2);
        else flash.fillStyle(ink, 0.6).fillCircle(z.x, z.y, z.radius).fillStyle(0xffffff, 0.8).fillCircle(z.x, z.y, 3);
        if (i % 5 === 0) this.fx.burst(z.x, z.y, ink);
      }
      this.tweens.add({ targets: flash, alpha: 0, duration: 340, onComplete: () => flash.destroy() });
    }
    sfx('slam');
    m.setAngle(0);
    m.brain.state = 'recover';
    m.brain.timer = Math.min(550, v.restMs);
    if (volleyHits(v, this.player)) this.monsterHit(m, now, stats, power);
    if (v.move) this.tweens.add({ targets: m, x: v.move.x, y: v.move.y, duration: v.kind === 'charge' ? 170 : 240, ease: 'Quad.easeIn' });
    if (v.kind === 'dark') {
      stagger(m.brain, DARK_STUN_MS);
      m.staggerUntil = this.openUntil = now + DARK_STUN_MS;
    }
    this.rest = v.restMs;
    this.clearVolley();
  }

  private clearVolley(): void {
    this.volley = null;
    this.warning.clear();
    for (const img of this.echoes) this.tweens.add({ targets: img, alpha: 0, scale: 3.8, duration: 260, onComplete: () => img.destroy() });
    this.echoes = [];
  }

  // ---- the end of the fight ----

  /** At zero HP the Climber kneels: no kill, no drops, no burst. */
  protected spares(m: Monster): boolean {
    if (m !== this.boss) return false;
    if (!this.kneeling) this.kneel(m);
    return true;
  }

  protected onMonsterDied(m: Monster): void {
    m.destroy();
  }

  private kneel(m: Monster): void {
    const s = session();
    this.fightMs = s.time - (m.firstDamageAt ?? s.time);
    this.kneeling = true;
    this.openUntil = 0;
    this.clearVolley();
    m.hp = 0;
    m.setVelocity(0, 0);
    this.tweens.killTweensOf(m);
    m.setAngle(0).clearTint();
    m.staggerUntil = m.flashUntil = 0;
    this.tweens.add({ targets: m, scaleY: 1.5, y: m.y + 4, duration: 350, ease: 'Quad.easeOut' });
    // A blow landed in the same moment cannot take the win back.
    this.player.hp = Math.max(1, this.player.hp);
    this.weapons.cancel();
    sfx('bossDie');
    this.fx.hitStop(160);
    const glow = this.add.image(m.x, m.y, 'light').setTint(GOLD).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.9).setDisplaySize(70, 60).setAlpha(0.5);
    if (!reducedMotion()) this.tweens.add({ targets: glow, alpha: 0.25, duration: 900, yoyo: true, repeat: -1 });
    this.line = 0;
    this.lineMs = 0;
    this.showLine();
  }

  /** The caption stands on the HUD's own scene, so the camera's zoom does not touch it. */
  private showLine(): void {
    this.dropCaption();
    const ui = this.scene.get('ui');
    this.caption = ui.add.text(240, 204, t(LINES[this.line]!), {
      fontFamily: 'Consolas, monospace', fontSize: px(11), color: '#fff4d6', backgroundColor: 'rgba(8,6,20,0.82)', padding: { x: 8, y: 5 },
      align: 'center', wordWrap: { width: 380, useAdvancedWrap: true }, testString: measureString(), resolution: textRes(),
    }).setOrigin(0.5).setDepth(900);
  }

  /** A pause stops this scene, but not the HUD the caption stands on: hide it under the panel. */
  pauseForChoice(paused: boolean): void {
    this.caption?.setVisible(!paused);
    super.pauseForChoice(paused);
  }

  /** While a caption is up the HUD's log makes room for it. */
  get speaking(): boolean {
    return !!this.caption;
  }

  private dropCaption(): void {
    this.caption?.destroy();
    this.caption = null;
  }

  protected interact(input: InputSnapshot, delta: number): void {
    if (!this.kneeling || this.uiOpen || this.leaving) return;
    if (this.line < LINES.length) {
      this.lineMs += delta;
      if (this.lineMs < LINE_MS && !(this.lineMs > 400 && input.interact)) return;
      this.lineMs = 0;
      this.line++;
      if (this.line < LINES.length) this.showLine();
      else {
        this.dropCaption();
        this.game.events.emit('finaleChoice');
      }
      return;
    }
    // The choice was closed without an answer: the Climber waits.
    this.prompt = t('prompt.finaleAnswer');
    if (input.interact) this.game.events.emit('finaleChoice');
  }

  /** The answer. The win is paid and saved here, before the ending plays, so closing the game cannot lose it. */
  chooseEnding(ending: Ending): void {
    if (!this.kneeling || this.leaving) return;
    this.leaving = true;
    const s = session();
    const r = s.run(s.core.winFinale(this.fightMs, ending));
    if (!r.ok) return this.goHome('FinaleLost');
    s.save();
    this.ready = false;
    this.scene.pause('ui');
    this.scene.setVisible(false, 'ui');
    this.scene.launch('ending', { ending, ms: this.fightMs, essence: r.value.essence });
    this.scene.stop();
  }

  protected onKnockedOut(): void {
    this.goHome('FinaleLost');
  }

  private goHome(outcome: FinaleOutcome): void {
    this.leaving = true;
    this.ready = false;
    session().save();
    this.scene.stop();
    this.scene.wake('world', { outcome });
  }
}
