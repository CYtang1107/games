import { shortName } from '../i18n/names';
import { FUSIONS, SOUL_CD } from '../core/awakening';
import type { Skill } from '../core/types';
import { GEMS } from './stone';
import { loc } from './awakeningPanel';
import Phaser from 'phaser';
import type { DerivedStats } from '../core/GameCore';
import { sfx } from '../audio/player';
import { Monster } from '../entities/Monster';
import { isDummy, type TrainingDummy } from '../entities/TrainingDummy';
import { activeQuest } from '../core/tutorial';
import { Player } from '../entities/Player';
import { alert, damage, stagger, stepBrain } from '../game/combat';
import { modEffects, type ModEffects } from '../core/tower';
import { CALLING_COLORS, empowerPlan } from '../core/classes';
import { blockOutcome, STAGGER_MS } from '../game/guard';
import { session, setPlayScene, type DeathInfo, type HudState, type MapMarker, type MapView } from '../game/runtime';
import { readZoom } from '../game/zoom';
import { shrineName, t as tr } from '../i18n';
import { castPlan, distToSegment, skillShort, type CastPlan } from '../game/skillCast';
import {
  DEATH_FADE_MS, DODGE_SPEED, LOW_HP, MONSTER_AGGRO, MONSTER_REACH, MONSTER_SPEED,
  PERFECT_DODGE_MS, RESPAWN_FADE_MS, TILE,
} from '../game/tuning';
import { isSolid, SOLID_KINDS, TILE_KINDS, tileAt, type Grid, type Point, type TileKind } from '../world/map';
import { respawnChoices, respawnTile, type Shrine } from '../world/shrines';
import { artFor, DUNGEON, torchSpots } from '../world/tileArt';
import { ART_INDEX, ART_TEXTURE } from './artTiles';
import { interactKey, slotKey } from './quests';
import { Controls, type InputSnapshot } from './controls';
import { Fx } from './fx';
import { Lighting, type Light } from './lighting';
import { WeaponAttacks } from './weaponAttacks';
import { WeaponSkills } from './weaponSkills';
import { ShadeSquad } from './shades';

interface Aura { until: number; nextTick: number; plan: CastPlan; skillId: string; counted: boolean }
interface Trap { x: number; y: number; until: number; plan: CastPlan; sprite: Phaser.GameObjects.Image; skillId: string; counted: boolean; color: number }
export interface HitOptions {
  slow?: { ms: number; factor: number }; knockback?: number; unawareBonus?: number; crit?: boolean;
  /** A shade's blow: shoved from the shade, no player lifesteal, and the kill feeds that shade. */
  shade?: { id: string; x: number; y: number };
}

const ELEMENT_COLOR: Record<string, number> = { Frost: 0x9ad0ff, Stone: 0xc8a070, Tide: 0x4aa0e0, Shadow: 0x9a70d0, none: 0xffffff };
const dist = (a: Point, b: Point) => Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);

/**
 * The shared play scene: tilemap, player, monsters, melee, dodge rolls, gear effects and skills.
 * WorldScene (home), DungeonScene (inside a gate) and FinaleScene (the First Gate) extend it.
 */
export abstract class ArenaScene extends Phaser.Scene {
  grid!: Grid;
  player!: Player;
  layer!: Phaser.Tilemaps.TilemapLayer;
  /** The visible tiles. `layer` (one index per tile kind) is hidden and only handles collision. */
  artLayer!: Phaser.Tilemaps.TilemapLayer;
  /** Bumped whenever a tile changes, so the map knows to repaint. */
  mapVersion = 0;
  controls!: Controls;
  monsters!: Phaser.Physics.Arcade.Group;
  prompt = '';
  /** True while a UI panel is open: the player and monsters stop. */
  uiOpen = false;

  pauseForChoice(paused: boolean): void {
    if (paused) this.scene.pause();
    else {
      this.skipInput = true;
      this.scene.resume();
    }
  }
  /** False until setupArena has run, and after the scene starts leaving. */
  protected ready = false;
  private auras: Aura[] = [];
  private weaponSkills!: WeaponSkills;
  private traps: Trap[] = [];
  private auraRing!: Phaser.GameObjects.Graphics;
  fx!: Fx;
  private lastLevel = 0;
  private lighting!: Lighting;
  /** True from the moment HP hits 0 until the player respawns. The scene holds still meanwhile. */
  dead = false;
  /** The monster that last hurt the player, named on the death screen. */
  protected lastHitBy: string | null = null;
  /** Game time the player last took damage (for a hitless boss kill). */
  private hurtAt = Number.NEGATIVE_INFINITY;
  /** The first update after a respawn throws away input pressed on the death screen. */
  private skipInput = false;
  private spawnPoint: Point = { x: 0, y: 0 };
  private torches: { x: number; y: number; glow: Phaser.GameObjects.Image }[] = [];
  /** Weapon taps, charges, hold attacks and projectiles. */
  weapons!: WeaponAttacks;

  /** A monster died and the kill was reported. Destroy it, or schedule a respawn. */
  protected abstract onMonsterDied(m: Monster): void;
  /** The player fell and the view has faded out. */
  protected abstract onKnockedOut(): void;
  /** Scene-specific interactions (fishing, mining, gates, portals). Runs every frame. */
  protected abstract interact(input: InputSnapshot, delta: number, now: number): void;
  /** The boss to show in the HUD, if any. */
  protected bossForHud(): Monster | null {
    return null;
  }

  /** How dark this place is right now (0 = full light). */
  protected darkness(): number {
    return 0;
  }

  /** The colour of the dark. */
  protected darkColor(): number {
    return 0x05040a;
  }

  /** Light sources this frame, in world pixels: the player and flickering torches. */
  protected lightSources(): Light[] {
    const t = this.time.now;
    return [
      { x: this.player.x, y: this.player.y, radius: 84 },
      ...this.torches.map((tc, i) => ({ x: tc.x, y: tc.y + 6, radius: 44 + Math.sin(t / 110 + i * 1.7) * 3 })),
    ];
  }

  protected updateLighting(): void {
    const dark = this.darkness();
    const t = this.time.now;
    // Torch glow flickers, and shows more as it gets darker.
    const strength = Math.min(1, 0.25 + dark * 1.5);
    this.torches.forEach((tc, i) => tc.glow.setAlpha((0.16 + Math.sin(t / 90 + i * 2.3) * 0.05) * strength));
    this.lighting.draw(dark, this.lightSources());
  }

  /** Build the tilemap, player, camera and monster group. Call from create(); resets per-run state. */
  protected setupArena(grid: Grid, spawn: Point): void {
    this.grid = grid;
    this.prompt = '';
    this.uiOpen = false;
    this.dead = false;
    this.lastHitBy = null;
    this.hurtAt = Number.NEGATIVE_INFINITY;
    this.skipInput = false;
    this.spawnPoint = spawn;
    this.auras = [];
    this.traps = [];
    // Collision uses one tile index per kind on a hidden layer; the art layer is what you see.
    const kinds = grid.tiles.map((row) => row.map((k) => TILE_KINDS.indexOf(k)));
    const kindMap = this.make.tilemap({ data: kinds, tileWidth: TILE, tileHeight: TILE });
    const kindSet = kindMap.addTilesetImage('kinds', 'kinds', TILE, TILE, 0, 0)!;
    this.layer = kindMap.createLayer(0, kindSet, 0, 0)!.setVisible(false);
    this.layer.setCollision([...SOLID_KINDS].map((k) => TILE_KINDS.indexOf(k)));
    const art = grid.tiles.map((row, y) => row.map((_, x) => this.artIndex(x, y)));
    const artMap = this.make.tilemap({ data: art, tileWidth: TILE, tileHeight: TILE });
    const artSet = artMap.addTilesetImage(ART_TEXTURE, ART_TEXTURE, TILE, TILE, 0, 0)!;
    this.artLayer = artMap.createLayer(0, artSet, 0, 0)!.setDepth(0);
    this.mapVersion = 0;

    const w = grid.width * TILE;
    const h = grid.height * TILE;
    this.physics.world.setBounds(0, 0, w, h);
    this.player = new Player(this, (spawn.x + 0.5) * TILE, (spawn.y + 0.5) * TILE, session().core.derivedStats().maxHp);
    this.physics.add.collider(this.player, this.layer);
    this.cameras.main.setBounds(0, 0, w, h).startFollow(this.player, true, 0.15, 0.15);
    this.cameras.main.resetFX(); // no fade left over from a previous run of this scene
    this.applyZoom(readZoom(session().saveStore));
    this.controls = new Controls(this);
    this.monsters = this.physics.add.group();
    this.physics.add.collider(this.monsters, this.layer);
    this.threat=this.add.graphics().setDepth(2.8);
    this.auraRing = this.add.graphics().setDepth(3);
    this.lighting = new Lighting(this, this.darkColor());
    this.torches = torchSpots(grid).map((p) => {
      const x = (p.x + 0.5) * TILE;
      const y = (p.y + 0.5) * TILE;
      this.add.image(x, y, 'dungeon', DUNGEON.torch).setDepth(1);
      const glow = this.add.image(x, y + 4, 'light').setTint(0xffa040).setBlendMode(Phaser.BlendModes.ADD).setDepth(21);
      return { x, y, glow };
    });

    this.fx = new Fx(this);
    this.weapons = new WeaponAttacks(this, {
      live: () => this.weaponTargets(),
      hit: (m, amount, o, stats) => this.hitMonster(m, amount, o, stats),
      nearest: (p, range, exclude) => this.nearestTo(p, range, exclude),
    });
    this.weaponSkills = new WeaponSkills(this, {
      live: () => this.liveMonsters(),
      hit: (m, amount, o, stats) => this.hitMonster(m, amount, o, stats),
      nearest: (p, range, exclude) => this.nearestTo(p, range, exclude),
    });
    this.lastLevel = session().core.state.player.level;
    this.physics.world.resume(); // in case the scene left during a hit-stop

    setPlayScene(this);
    this.events.off('wake', this.claimHud, this);
    this.events.on('wake', this.claimHud, this);
    this.ready = true;
  }

  private claimHud(): void {
    setPlayScene(this);
    this.applyZoom(readZoom(session().saveStore));
  }

  update(_time: number, delta: number): void {
    if (!this.ready) return;
    if (this.dead) {
      this.updateLighting();
      return;
    }
    // Hit-stop: hold everything still for a few frames after a heavy blow.
    if (this.time.now < this.fx.stopUntil) {
      if (!this.physics.world.isPaused) this.physics.world.pause();
      return;
    }
    if (this.physics.world.isPaused) this.physics.world.resume();
    const s = session();
    s.update(delta);
    const now = s.time;
    const stats = s.core.derivedStats();
    this.player.hp = Math.min(this.player.hp, stats.maxHp);
    const calling = s.core.state.player.calling;
    this.player.showCalling(calling ? CALLING_COLORS[calling] : null);
    const input = this.controls.read(this.uiOpen || this.skipInput);
    if (this.skipInput) {
      // Keys pressed to pick a shrine were also seen here; drop them so they do not attack or cast.
      this.skipInput = false;
      return;
    }
    this.prompt = '';
    // Guarding: slow, and no attacks, rolls or casts until the guard comes down.
    const guarding = !this.uiOpen && input.guard && !this.player.dodging(now);
    this.player.setGuard(guarding, now);
    // A roll this frame cancels any charge, so check it before the weapon runs.
    const rolling = !this.uiOpen && !guarding && !this.weapons.dizzy(now) && input.dodge && this.player.tryDodge(now, stats);
    if (rolling) {
      this.fx.dust(this.player.x, this.player.y);
      sfx('roll');
      if (activeQuest(s.core.state)) s.quest({ type: 'roll' });
    }
    const w = this.weapons.update(input, stats, now, { canAct: !this.uiOpen && !guarding && !this.player.dodging(now), paused: this.uiOpen });
    this.player.steer(input, stats, now, this.uiOpen || w.frozen, w.speed*this.movementFactor());
    if (!this.uiOpen && !guarding && !w.frozen && input.soul) this.castSoul(now,stats);
    if (!this.uiOpen && !guarding && !w.frozen && input.skill !== null) this.castSkill(input.skill, stats, now);
    const dodge = this.player.finishedDodge(now);
    // Only a roll with a monster nearby counts, so rolling in an empty field does not farm Evasion.
    if (dodge && this.monsterNear(MONSTER_AGGRO)) s.send({ type: 'Dodge', perfect: dodge.perfect });

    if(dodge?.perfect && s.core.equippedItem('armor')?.rarity==='legendary'){
      const target=this.nearestTo(this.player,84,[]);
      if(target){
        const echo=this.add.image(this.player.x,this.player.y,this.player.texture.key,this.player.frame.name)
          .setTint(0xba84ff).setAlpha(0.8).setDepth(5).setFlipX(target.x<this.player.x);
        this.tweens.add({targets:echo,x:target.x,y:target.y,alpha:0,duration:200,onComplete:()=>echo.destroy()});
        this.fx.burst(target.x,target.y,0xab75ff);
        this.hitMonster(target,stats.attack*1.5,{},stats);
      }
    }
    this.interact(input, delta, now);
    if (!this.ready) return; // interact() may have started leaving the scene
    const level = s.core.state.player.level;
    if (level > this.lastLevel) this.fx.levelUp(this.player.x, this.player.y);
    this.lastLevel = level;
    this.updateMonsters(delta, now, stats);
    if (!this.uiOpen) this.updateAllies(delta, now, stats);
    this.updateEffects(now, stats);
    this.weaponSkills.update(now, this.uiOpen);
    this.updateLighting();
    if (this.player.hp <= 0) this.fallDown();
  }

  // ---- helpers for subclasses ----

  /** The tile the player stands on (feet). */
  playerTile(): Point {
    return { x: Math.floor(this.player.x / TILE), y: Math.floor((this.player.y + 4) / TILE) };
  }

  /** The tile in front of the player. */
  facingTile(): Point {
    const t = this.playerTile();
    const f = this.player.facing;
    const dx = Math.abs(f.x) >= Math.abs(f.y) ? Math.sign(f.x) : 0;
    const dy = dx === 0 ? Math.sign(f.y) : 0;
    return { x: t.x + dx, y: t.y + dy };
  }

  /** Change one tile in the grid and on screen (collision follows the new kind). */
  protected setTile(x: number, y: number, kind: TileKind): void {
    this.grid.tiles[y]![x] = kind;
    this.layer.putTileAt(TILE_KINDS.indexOf(kind), x, y);
    // A wall's face and water's foam depend on their neighbours, so repaint the 3×3 around the change.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (tileAt(this.grid, x + dx, y + dy) !== null) this.artLayer.putTileAt(this.artIndex(x + dx, y + dy), x + dx, y + dy);
      }
    }
    this.mapVersion++;
  }

  private artIndex(x: number, y: number): number {
    return ART_INDEX.get(artFor(this.grid, x, y)) ?? 0;
  }

  protected liveMonsters(): Monster[] {
    return this.monsters.getChildren().filter((o) => o.active) as Monster[];
  }

  protected monsterNear(range: number): boolean {
    return this.liveMonsters().some((m) => dist(m, this.player) <= range);
  }

  /** HP reached 0: everything stops, the player topples and the view fades; then the scene decides what follows. */
  private fallDown(): void {
    this.dead = true;
    this.squad?.clear();
    sfx('death');
    this.weapons.cancel();
    this.prompt = '';
    for (const m of this.liveMonsters()) m.setVelocity(0, 0);
    this.player.fall();
    this.physics.world.pause();
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => { if (this.ready) this.onKnockedOut(); });
    cam.fadeOut(DEATH_FADE_MS, 4, 3, 8);
  }

  /** Open the death screen: hold still (if not already) and offer the attuned shrines, nearest first. */
  protected showDeath(cause: string | null, lootLost: boolean): void {
    if (!this.dead) {
      this.dead = true;
      this.squad?.clear();
      for (const m of this.liveMonsters()) m.setVelocity(0, 0);
      this.player.setVelocity(0, 0);
      this.physics.world.pause();
    }
    const cam = this.cameras.main;
    const fade = cam.fadeEffect;
    // Already dark after falling here; after falling in a gate, this scene still has to fade.
    if (!(fade.direction && (fade.isRunning || fade.isComplete))) cam.fadeOut(300, 4, 3, 8);
    const choices = this.deathChoices();
    const info: DeathInfo = { cause, lootLost, choices: choices.map(({ id, name }) => ({ id, name })) };
    this.game.events.emit('playerDied', info);
  }

  respawn(shrineId: string): void {
    if (!this.dead) return;
    const shrine = this.shrines().find((sh) => sh.id === shrineId) ?? this.shrines()[0];
    const t = shrine ? respawnTile(shrine) : this.spawnPoint;
    const s = session();
    this.player.setPosition((t.x + 0.5) * TILE, (t.y + 0.5) * TILE);
    this.player.rise(s.time, s.core.derivedStats().maxHp);
    // The shades rise again beside the player at the shrine.
    this.squad?.clear();
    this.lastHitBy = null;
    this.hurtAt = Number.NEGATIVE_INFINITY;
    this.dead = false;
    sfx('wake');
    this.skipInput = true;
    this.physics.world.resume();
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.fadeIn(RESPAWN_FADE_MS, 4, 3, 8);
    if (shrine) s.note(tr('note.wake', { name: shrineName(shrine.id, shrine.name) }));
    s.save();
  }

  applyZoom(zoom: number): void {
    this.cameras.main.setZoom(zoom);
  }

  hud(): HudState {
    const s = session();
    const now = s.time;
    const held = s.core.equippedWeaponKind();
    const hotkeys = s.core.state.hotkeys.map((id, slot) => {
      const skill = id ? s.core.state.skills.find((k) => k.id === id) : undefined;
      if (!skill) return { slot, label: slotKey(slot), ready: 1, empty: true };
      const recipe=FUSIONS.find(r=>skill.source==='unique' && skill.name===r.name);
      const cd = Math.max(castPlan(skill, 0, held).cooldownMs,recipe?castPlan({...skill,action:recipe.extra},0).cooldownMs:0)*this.towerFx().cooldown*s.core.callingBonus().skillCooldown;
      return { slot, label: `${slotKey(slot)} ${shortName(skill.name) ?? skillShort(skill.name)}`, ready: 1 - s.cooldowns.remaining(skill.id, now) / cd, empty: false, match: castPlan(skill, 0, held).affinity };
    });
    const boss = this.bossForHud();
    return {
      hp: this.player.hp,
      maxHp: s.core.derivedStats().maxHp,
      prompt: this.prompt.replace('{key}', interactKey()),
      hotkeys,
      boss: boss && boss.active ? { name: boss.def.name, hp: Math.max(0, boss.hp), maxHp: boss.def.hp } : null,
      arrows: s.core.equippedWeaponKind() === 'bow' ? (s.core.state.inventory.materials.arrow ?? 0) : null,
      tower: this.towerLine(),
    };
  }

  mapView(): MapView {
    return {
      grid: this.grid,
      version: this.mapVersion,
      known: (x, y) => this.isKnown(x, y),
      player: { x: this.player.x / TILE, y: this.player.y / TILE },
      markers: this.mapMarkers(),
      title: this.mapTitle(),
    };
  }

  /** Is this tile shown on the map? Everything is, unless a scene hides unexplored parts. */
  protected isKnown(_x: number, _y: number): boolean {
    return true;
  }

  protected mapMarkers(): MapMarker[] {
    return [];
  }

  protected mapTitle(): string {
    return tr('map.titleDefault');
  }

  /** The shrines the death screen offers, nearest first. */
  protected deathChoices(): Shrine[] {
    return respawnChoices(session().core.state.world.shrines, this.shrines(), this.playerTile());
  }

  /** The respawn shrines in this place. None inside gates. */
  protected shrines(): readonly Shrine[] {
    return [];
  }

  // ---- combat ----

  /** Damage one monster: alert it, flash, shove, slow, heal from Vampiric, and report a kill. */
  protected hitMonster(m: Monster, amount: number, o: HitOptions, stats: DerivedStats): void {
    if (!m.active) return;
    if (isDummy(m)) return this.hitDummy(m, amount, o);
    const s = session();
    const unaware = alert(m.brain);
    if (m.firstHitUnaware === null) m.firstHitUnaware = unaware;
    const dealt = Math.max(1, Math.round(amount * (unaware ? (o.unawareBonus ?? 1) : 1) * (m.def.boss ? 1 + stats.bossDamage : 1) * this.towerFx().dealt));
    const hpBefore = m.hp;
    m.firstDamageAt ??= s.time;
    m.hp -= dealt;
    const from = o.shade ?? this.player;
    m.hit(s.time, from.x, from.y, 2.5 + (o.knockback ?? 0),
      (x, y) => !isSolid(this.grid, Math.floor(x / TILE), Math.floor(y / TILE)));
    if (o.slow) m.slow(s.time + o.slow.ms, o.slow.factor);
    // The First Climber kneels instead of dying: the scene ends that fight itself.
    const spared = m.hp <= 0 && this.spares(m);
    if (m.hp <= 0 && !spared) {
      const lowHp = this.player.hp / stats.maxHp < LOW_HP;
      s.kill(m.def.id, m.firstHitUnaware === true, lowHp, m.def.boss ? s.time - m.firstDamageAt : undefined,
        m.def.boss ? this.hurtAt < m.firstDamageAt! : undefined, { elite: m.elite, shadeId: o.shade?.id });
    }
    // Heal from the HP actually removed, so overkill on a weak monster does not over-heal.
    const steal = o.shade ? 0 : stats.lifesteal + this.towerFx().leech;
    if (steal > 0) this.player.hp = Math.min(stats.maxHp, this.player.hp + Math.round(Math.min(dealt, hpBefore) * steal));
    this.fx.hit(m.x, m.y, o.crit === true);
    this.fx.number(m.x, m.y - 6 * m.size, dealt, o.crit ? 'crit' : 'dealt');
    if (o.crit) this.fx.hitStop(70);
    else if (m.def.boss) this.fx.hitStop(40);
    sfx(o.crit ? 'crit' : 'hit');
    if (m.hp <= 0 && !spared) {
      sfx(m.def.boss ? 'bossDie' : 'monsterDie');
      this.fx.puff(m.x, m.y);
      this.onMonsterDied(m);
    }
  }

  /** A monster at zero HP that is not to die: no kill is reported and nothing drops. */
  protected spares(_m: Monster): boolean { return false; }

  /**
   * The training dummy takes a hit: flash, wobble and a damage number, and it counts for the strike quest.
   * Nothing reaches GameCore's combat rules, so it gives no XP, drops, tags or play counts.
   */
  private hitDummy(m: TrainingDummy, amount: number, o: HitOptions): void {
    const s = session();
    const dealt = Math.max(1, Math.round(amount));
    m.struck(s.time);
    this.fx.hit(m.x, m.y, o.crit === true);
    this.fx.number(m.x, m.y - 6, dealt, o.crit ? 'crit' : 'dealt');
    sfx(o.crit ? 'crit' : 'hit');
    if (activeQuest(s.core.state)) s.quest({ type: 'dummyHit' });
  }

  /** What a weapon attack can hit: the live monsters, and (at home) the training dummy. */
  protected weaponTargets(): Monster[] {
    return this.liveMonsters();
  }

  private nearestTo(p: Point, range: number, exclude: Monster[]): Monster | null {
    let best: Monster | null = null;
    let bestD = range;
    for (const m of this.liveMonsters()) {
      if (exclude.includes(m)) continue;
      const d = dist(m, p);
      if (d <= bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  protected movementFactor():number {return 1;}

  /** The active shades fighting beside the player (gates, the tower and the overworld), or null before create. */
  squad: ShadeSquad | null = null;

  /** Raise the active shades beside the player. Call from create(), after setupArena. */
  protected raiseSquad(): void {
    const s = session();
    this.squad = new ShadeSquad(this, {
      player: () => this.player,
      live: () => this.liveMonsters(),
      hit: (m, amount, o) => this.hitMonster(m, amount, o, session().core.derivedStats()),
      heal: (share) => {
        const max = session().core.derivedStats().maxHp;
        const heal = Math.min(max - this.player.hp, Math.ceil(max * share));
        if (heal > 0) { this.player.hp += heal; this.fx.heal(this.player.x, this.player.y, heal); }
      },
      burst: (x, y, color) => this.fx.burst(x, y, color),
      calm: (x, y) => this.shadesCalm(x, y),
    }, s.core.data.monsters);
    this.squad.sync(s.core.activeShades());
  }

  /** Where shades only follow and never attack, in world pixels. Nowhere by default. */
  protected shadesCalm(_x: number, _y: number): boolean { return false; }

  /** Shades follow the active roster (Set active / Rest), then move and fight. */
  protected updateAllies(delta:number,now:number,_stats:DerivedStats):void {
    if (!this.squad) return;
    this.squad.sync(session().core.activeShades());
    this.squad.update(delta, now);
  }
  /** Ascension Tower floor modifiers; none elsewhere. */
  protected towerFx():ModEffects {return modEffects([]);}
  /** The tower floor and its modifiers for the HUD, or null. */
  protected towerLine():string|null {return null;}
  protected specialAttack(_m:Monster,_dt:number,_now:number,_stats:DerivedStats):boolean {return false;}
  private threat!:Phaser.GameObjects.Graphics;

  protected monsterHit(m:Monster,now:number,stats:DerivedStats,power=1):void {
    const raw = damage(m.def.damage*power*this.towerFx().taken, stats.defense, false);
    const g = blockOutcome(raw, this.player.guardSince, now);
    if (g.blocked && this.player.exposed(now)) {
      session().send({ type: 'Block', parry: g.parry });
      sfx(g.parry ? 'parry' : 'block');
      this.fx.hit(this.player.x + this.player.facing.x * 6, this.player.y + this.player.facing.y * 4, g.parry);
      if (g.parry) {
        stagger(m.brain, STAGGER_MS);
        m.staggerUntil = now + STAGGER_MS;
        this.fx.hitStop(60);
        // Warden: a perfect parry heals.
        const heal = Math.min(stats.maxHp - this.player.hp, Math.ceil(stats.maxHp * stats.calling.parryHeal));
        if (heal > 0) {
          this.player.hp += heal;
          this.fx.number(this.player.x, this.player.y - 10, heal, 'heal');
        }
      }
    }
    // Stone Warden set: guarding takes even less.
    const cut = g.blocked ? Math.ceil(g.taken * (1 - stats.guardReduction)) : g.taken;
    const taken = cut > 0 ? this.player.struck(now, cut) : 0;
    if (taken > 0) {
      this.hurtAt = session().time;
      this.lastHitBy = m.def.name;
      session().send({ type: 'DamageTaken', amount: taken });
      sfx('hurt');
      this.fx.shake();
      this.fx.number(this.player.x, this.player.y - 10, taken, 'taken');
      const leech = this.towerFx().leech;
      if (leech > 0) m.hp = Math.min(m.def.hp, m.hp + Math.round(taken * leech));
    }
  }

  private updateMonsters(delta: number, now: number, stats: DerivedStats): void {
    if (this.uiOpen) {
      for (const m of this.liveMonsters()) m.setVelocity(0, 0);
      return;
    }
    this.threat.clear();
    // While rolling, the player moves away fast, so a strike is judged over the roll's reach too.
    const rollReach = this.player.dodging(now) ? (DODGE_SPEED * PERFECT_DODGE_MS) / 1000 : 0;
    for (const m of this.liveMonsters()) {
      if(this.specialAttack(m,delta,now,stats))continue;
      const d = dist(m, this.player);
      const reach = MONSTER_REACH * m.size;
      const { strikes } = stepBrain(m.brain, d, delta, reach, m.def.boss ? Infinity : MONSTER_AGGRO);
      if (m.brain.state === 'chase') this.physics.moveToObject(m, this.player, MONSTER_SPEED * m.speedFactor(now) * this.towerFx().monsterSpeed);
      else m.setVelocity(0, 0);
      if(m.brain.state==='telegraph'){
        this.threat.fillStyle(0xff4a34,0.19).fillCircle(m.x,m.y,reach+6);
        this.threat.lineStyle(1,0xff946c).strokeCircle(m.x,m.y,reach+6);
      }
      m.showState(now);
      if (strikes && d <= reach + 6 + rollReach) {
        this.monsterHit(m,now,stats);
      }
    }
  }

  // ---- skills ----

  private castSoul(now:number,stats:DerivedStats):void {
    const s=session(), n=s.core.state.equippedSoul;
    if(!n || !s.cooldowns.ready('soul',now))return;
    const p=this.player, c=GEMS[n-1]!, radius=[0,30,105,84,120,134][n]!;
    const targets=this.liveMonsters().filter(m=>dist(p,m)<=radius).sort((a,b)=>dist(a,p)-dist(b,p));
    if(n!==1 && n!==5 && !targets.length){
      s.note(loc('Move closer to an enemy.','请靠近敌人。','敵に近づいてください。'));
      return;
    }
    s.cooldowns.start('soul',now,SOUL_CD);
    s.send({type:'SoulCast'});
    if(n===1 || n===5)p.grantInvuln(now,n===1?4000:2000);
    if(n===1 || n===5){
      const shield=this.add.graphics().setDepth(5);
      shield.lineStyle(1,c,.9).strokeCircle(0,0,16).fillStyle(c,.18).fillCircle(0,0,16);
      const end=now+(n===1?4000:2000);
      const follow=()=>{
        shield.setPosition(p.x,p.y);
        if(session().time>=end){this.events.off('update',follow);shield.destroy();}
      };
      follow();this.events.on('update',follow);
    }
    const affected=n===4?targets.slice(0,3):targets;
    if(n!==1)for(const m of affected){
      this.fx.burst(m.x,m.y,c);
      if(n===4)this.flashShape(g=>g.lineStyle(2,c).lineBetween(p.x,p.y,m.x,m.y));
      this.hitMonster(m,Math.round(stats.attack*[0,0,2,4,3,6][n]!),
        n===2?{slow:{ms:5000,factor:.25}}:{},stats);
    }
    if(n===4){
      const heal=Math.min(stats.maxHp-p.hp,Math.ceil(stats.maxHp*.08*affected.length));
      if(heal>0){p.hp+=heal;this.fx.heal(p.x,p.y,heal);}
    }
    const sigil=this.add.graphics().setPosition(p.x,p.y).setDepth(5);
    sigil.lineStyle(2,c,.85).strokeCircle(0,0,radius).lineStyle(1,c).strokeCircle(0,0,radius*.88);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=a+.12;
      sigil.fillStyle(c,.75).fillTriangle(radius*Math.cos(a),radius*Math.sin(a),
        .79*radius*Math.cos(b),.79*radius*Math.sin(b),.79*radius*Math.cos(a-.12),.79*radius*Math.sin(a-.12));
    }
    sigil.setScale(.15);
    this.tweens.add({targets:sigil,scale:1,alpha:0,duration:520,onComplete:()=>sigil.destroy()});
    this.fx.burst(p.x,p.y,c);
    sfx(n===1?'attune':'skillCircle');
  }

  private castSkill(slot: number, stats: DerivedStats, now: number): void {
    const s = session();
    const id = s.core.state.hotkeys[slot];
    if (!id) {
      s.note(tr('note.hotkeyEmpty', { slot: slot + 1 }));
      return;
    }
    const skill = s.core.state.skills.find((k) => k.id === id);
    if (!skill || !s.cooldowns.ready(id, now)) return;
    // Arcanist: skills hit harder and come back sooner (neutral for other paths).
    const plan = empowerPlan(castPlan(skill, stats.attack, s.core.equippedWeaponKind()), skill.element, stats.calling);
    const fusion=FUSIONS.find(r=>r.name===skill.name && skill.source==='unique');
    const second=fusion?empowerPlan(castPlan({...skill,action:fusion.extra},stats.attack), skill.element, stats.calling):null;
    s.cooldowns.start(id,now,Math.round((second?Math.max(plan.cooldownMs,second.cooldownMs):plan.cooldownMs)*this.towerFx().cooldown));
    let counted=false;
    const used=(hit:number)=>{
      if(hit>0 && !counted){s.send({type:'SkillUsed',skillId:id}); counted=true;}
    };
    this.applyCast(skill,plan,stats,now,used);
    if(second){
      this.fx.burst(this.player.x,this.player.y,ELEMENT_COLOR[skill.element]??0xffffff);
      this.applyCast(skill,second,stats,now,plan.durationMs?()=>{}:used);
    }
  }

  private applyCast(skill:Skill,plan:CastPlan,stats:DerivedStats,now:number,used:(hit:number)=>void):void {
    const id=skill.id;

    const color = ELEMENT_COLOR[skill.element] ?? 0xffffff;
    const f = this.player.facing;
    const px = this.player.x;
    const py = this.player.y;
    const hits = (m: Monster, x: number, y: number, r: number) => Phaser.Math.Distance.Between(m.x, m.y, x, y) <= r + 6 * m.size;

    switch (plan.shape) {
      case 'arc': {
        const cx = px + f.x * plan.reach;
        const cy = py + f.y * plan.reach;
        this.flashShape((g) => g.fillStyle(color, 0.45).fillCircle(cx, cy, plan.radius));
        this.fx.burst(cx, cy, color);
        sfx('skillArc');
        used(this.hitWhere((m) => hits(m, cx, cy, plan.radius), plan, stats));
        break;
      }
      case 'circle':
        this.flashShape((g) => g.lineStyle(3, color, 0.8).strokeCircle(px, py, plan.radius));
        this.fx.burst(px, py, color);
        sfx('skillCircle');
        used(this.hitWhere((m) => hits(m, px, py, plan.radius), plan, stats));
        break;
      case 'line': {
        let ex = px;
        let ey = py;
        for (let step = 4; step <= plan.reach; step += 4) {
          const nx = px + f.x * step;
          const ny = py + f.y * step;
          // Check the feet and a point to each side, above and below, so the dash cannot slip past a corner.
          const blocked = [[0, 4], [-5, 4], [5, 4], [0, 1], [0, 7]].some(([ox, oy]) =>
            isSolid(this.grid, Math.floor((nx + ox!) / TILE), Math.floor((ny + oy!) / TILE)));
          if (blocked) break;
          ex = nx;
          ey = ny;
        }
        this.player.setPosition(ex, ey);
        this.player.grantInvuln(now, 300);
        this.flashShape((g) => g.lineStyle(plan.radius, color, 0.35).lineBetween(px, py, ex, ey));
        this.fx.burst(ex, ey, color);
        sfx('skillLine');
        used(this.hitWhere((m) => distToSegment(m.x, m.y, px, py, ex, ey) <= plan.radius + 6 * m.size, plan, stats));
        break;
      }
      case 'aura':
        this.auras.push({ until: now + plan.durationMs, nextTick: now, plan, skillId: id, counted: false });
        sfx('skillAura');
        this.fx.burst(px, py, color);
        break;
      case 'trap': {
        const x = px + f.x * plan.reach;
        const y = py + f.y * plan.reach;
        const sprite = this.add.image(x, y, 'trap').setDepth(2).setTint(color);
        this.traps.push({ x, y, until: now + plan.durationMs, plan, sprite, skillId: id, counted: false, color });
        sfx('skillTrap');
        break;
      }
      default:
        // The twelve signature weapon moves.
        this.weaponSkills.cast(skill, plan, stats, skill.element === 'none' ? null : color, now);
        break;
    }
  }

  /** Hit every live monster that passes `test`; Chain adds one more nearby monster at half damage. */
  private hitWhere(test: (m: Monster) => boolean, plan: CastPlan, stats: DerivedStats): number {
    const targets = this.liveMonsters().filter(test);
    const opts: HitOptions = {
      knockback: plan.knockback,
      unawareBonus: plan.unawareBonus,
      slow: plan.slowMs > 0 ? { ms: plan.slowMs, factor: 0.5 } : undefined,
    };
    const first = targets[0] ? { x: targets[0].x, y: targets[0].y } : null;
    for (const m of targets) this.hitMonster(m, plan.damage, opts, stats);
    let count = targets.length;
    if (plan.chain && first) {
      const next = this.nearestTo(first, 60, targets);
      if (next) {
        this.hitMonster(next, Math.max(1, Math.round(plan.damage / 2)), opts, stats);
        count++;
      }
    }
    return count;
  }

  /** Level the skill the first time an aura or trap actually hits something. */
  private countOnce(e: Aura | Trap, hit: number): void {
    if (hit <= 0 || e.counted) return;
    e.counted = true;
    session().send({ type: 'SkillUsed', skillId: e.skillId });
  }

  private flashShape(draw: (g: Phaser.GameObjects.Graphics) => void): void {
    const g = this.add.graphics().setDepth(6);
    draw(g);
    this.tweens.add({ targets: g, alpha: 0, duration: 250, onComplete: () => g.destroy() });
  }

  private updateEffects(now: number, stats: DerivedStats): void {
    this.auraRing.clear();
    if (this.uiOpen) return;
    this.auras = this.auras.filter((a) => a.until > now);
    for (const a of this.auras) {
      this.auraRing.lineStyle(1, 0x9ad0ff, 0.7).strokeCircle(this.player.x, this.player.y, a.plan.radius);
      if (now >= a.nextTick) {
        // Never behind the clock: after a panel closes, the aura does not fire a burst of missed ticks.
        a.nextTick = Math.max(a.nextTick + 1000, now);
        this.countOnce(a, this.hitWhere((m) => dist(m, this.player) <= a.plan.radius + 6 * m.size, a.plan, stats));
      }
    }
    for (const t of [...this.traps]) {
      const sprung = this.liveMonsters().some((m) => dist(m, t) <= t.plan.radius + 6 * m.size);
      if (!sprung && t.until > now) continue;
      this.traps.splice(this.traps.indexOf(t), 1);
      t.sprite.destroy();
      if (sprung) {
        this.fx.burst(t.x, t.y, t.color);
        this.flashShape((g) => g.lineStyle(2, 0xffffff, 0.8).strokeCircle(t.x, t.y, t.plan.radius * 2));
        this.countOnce(t, this.hitWhere((m) => dist(m, t) <= t.plan.radius * 2 + 6 * m.size, t.plan, stats));
      }
    }
  }
}
