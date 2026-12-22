import { isStock } from '../data/gear';
import { RIFT_LEVEL, RIFT_REWARD } from './rifts';
import { ENDINGS, FINALE_REWARD, finaleOpen, OATH_AFFIXES, OATH_BASE, type Ending } from './finale';
import { initialSlide, isSlider, slide } from './gates/slider';
import { boardSize, flips, initialBoard, solved } from './gates/runeLock';
import { FUSIONS, eligible, encounter, type Encounter } from './awakening';
import { relics } from './relics';
import { JOBS, OFFERS, MAX_PLUS, upgradeCost, salvageGear, bonus, regionPrice } from './adventure';
import { isRegion, region, regionOfSpawn, roadOpen, type RegionId } from '../world/regions';
import { DATA, type GameData } from '../data';
import { setBonuses, setCounts } from '../data/bossSets';
import { bossIdFor, bossLoot, recordKill, trophyId } from './bosses';
import { AFFIX_EFFECTS, type AffixEffect } from '../data/affixes';
import { BALANCE } from '../data/balance';
import type { CatchDef } from '../data/catches';
import type { WeaponKind } from '../data/gear';
import { tagGains } from '../data/tagRules';
import type { UniqueContext } from '../data/uniqueSkills';
import { applyTags } from './behaviour';
import type { ActionEvent, TrackedEvent } from './events';
import { generateDungeon, type Dungeon } from './gates/dungeon';
import { rollDailyGates } from './gates/spawner';
import { equipmentPrice, PRAYER_COST, applyTomeToGear, canBuyTome, combineTomePair, salvageValue } from './items/anvil';
import { makeGear, rollGear, rollGearAffixes } from './items/gear';
import { towerDepth, towerEssence, towerVaultMinimum } from './tower';
import { MAX_FLOOR, applyRun, milestonePay, milestonesDue, recordFor, weekId, weekSeed } from './weekly';

/**
 * How a Weekly Climb ended: the week, the highest floor cleared, the run time, and whether it is a new week best.
 * stale marks a run that ended after the Monday reset: it is not scored, locally or on the board.
 */
export interface ClimbResult { week: string; floor: number; ms: number; improved: boolean; stale?: true }
import { callingBonus, callingCost, callingTier, RANGED_KINDS, recommendCalling, type CallingBonus } from './classes';
import {
  ELITE, bindChance, gainShadeXp, releaseShade, rosterFull, setShadeActive, shadeKillXp, shadeSlots,
} from './companions';
import { checkRecipe, consumeMaterials } from './items/smithing';
import { rollCatch } from './loot/catch';
import { drawWeights, rollFromWeights, rollRarity } from './loot/rarity';
import { pickAffixForRarity, rollTomeRarity } from './loot/tomes';
import { fail, ok, type Notice, type Result } from './notices';
import { canAttemptTrial, grantXp, promote, spendStatPoint } from './progression';
import { Rng } from './rng';
import { generateSkill, recipeName, skillName } from './skills/generator';
import { tallyKey } from './tally';
import { unlockAchievements } from './achievements';
import { codexMilestonesDue, codexPay, newCodex, noteBound, noteKill, noteSets } from './codex';
import { activeQuest, advanceTutorial, endTutorial, newProgress, type QuestProgress, type QuestSignal } from './tutorial';
import { namingProblem, type Naming } from './skills/naming';
import { levelForUses } from './skills/stats';
import { trackUnique } from './skills/unique';
import { emptyInventory, mergeInventory, newGameState, newId, SHRINE_ID } from './state';
import { assertValidData } from './validate';
import {
  CALLINGS, type Calling, PASSIVES, type Passive, FLOOR_COUNT, rarityIndex, rankIndex,
  PATHS, type GatePath, STATS, type ActivityId, type GameState, type Rarity, type Gear, type GearSlot, type Inventory,
  type ActiveGate, type Companion, type Gate, type Skill, type StatId, type TagId, type Tome, type TomeTier,
} from './types';

const copyGear = (g: Gear): Gear => ({ ...g, affixes: g.affixes.map((a) => ({ ...a })) });

export interface DerivedStats {
  maxHp: number;
  attack: number;
  defense: number;
  attackSpeed: number;
  moveSpeed: number;
  critChance: number;
  dodgeCooldownMs: number;
  lifesteal: number;
  slowOnHit: number;
  chainHit: number;
  /** Boss set bonus: extra damage to bosses, as a fraction. */
  bossDamage: number;
  /** Boss set bonus: damage taken while guarding is cut by this fraction. */
  guardReduction: number;
  /** The class path's bonuses (all neutral without a path); the scenes apply the combat ones. */
  calling: CallingBonus;
}

/**
 * The one entry point for the game layer. Send ActionEvents to handle(),
 * call commands for UI actions, and show the returned Notices.
 */
export class GameCore {
  readonly data: GameData;
  private s: GameState;
  private rng: Rng;
  /** Achievement moments noticed since the last check (never saved). */
  private facts = new Set<string>();
  private unlocked: string[] = [];
  /** Progress toward the active first-steps quest (tiles walked, dummy hits); never saved. */
  readonly questProgress: QuestProgress = newProgress();
  /** Monster ids of elites killed in this gate and not yet bound (never saved: the body fades in seconds). */
  private elites: string[] = [];
  private climbResult: ClimbResult | null = null;
  private milestone = 0;
  /** How many achievements a loaded save already proved; they unlocked quietly. */
  readonly recognised: number;

  constructor(state: GameState, data: GameData = DATA, private readonly clock: () => number = Date.now) {
    assertValidData(data);
    this.data = data;
    this.s = state;
    this.rng = new Rng(state.rngState);
    this.recognised = unlockAchievements(state, this.facts, clock()).length;
  }

  static newGame(seed: number, data: GameData = DATA, clock: () => number = Date.now): GameCore {
    return new GameCore(newGameState(seed, data), data, clock);
  }

  get state(): Readonly<GameState> {
    return this.s;
  }

  /** A deep copy of the current state, ready to save. */
  snapshot(): GameState {
    this.sync();
    return structuredClone(this.s);
  }

  handle(e: ActionEvent): Notice[] {
    const refused = this.refuse(e);
    if (refused) return [{ type: 'warning', message: refused }];
    const ctx = this.ctx();
    const notices: Notice[] = [];
    switch (e.type) {
      case 'Kill': notices.push(...this.onKill(e)); break;
      case 'FishCaught': notices.push(...this.onCatch('fishing', this.data.fish)); break;
      case 'OreMined': notices.push(...this.onCatch('mining', this.data.ores)); break;
      case 'SkillUsed': notices.push(...this.onSkillUsed(e.skillId)); break;
      case 'GateEntered': this.s.world.activeGate = { gateId: e.gateId, loot: emptyInventory(), bossKilled: false, pityAtEntry: this.s.loot.pity }; break;
      case 'GateLeft': notices.push(...this.closeGate(true)); break;
      case 'GateCleared': notices.push(...this.onGateCleared()); break;
      case 'GateFailed': notices.push(...this.onGateFailed()); break;
      default: break;
    }
    if (e.type === 'SoulCast') this.facts.add('soul_cast');
    if (e.type === 'FishCaught' && e.waitMs >= 45000) this.facts.add('patient_angler');
    this.countJob(e);
    notices.push(...this.track(e, ctx));
    notices.push(...this.advanceQuest(e.type === 'Kill' ? { type: 'kill' } : e.type === 'Block' ? { type: 'block', parry: e.parry } : null));
    this.sync();
    this.checkAchievements();
    return notices;
  }

  /**
   * Feed the first-steps quests a signal from the game layer (walked, roll, dummy hit, a blocked dummy swing),
   * or null to re-check the steps read from the state (draw, equip, gate). Pays Essence; never XP or tags.
   */
  quest(sig: QuestSignal | null): Notice[] {
    const notices = this.advanceQuest(sig);
    this.checkAchievements();
    return notices;
  }

  /** The story intro has played (or was skipped): it does not play again for this save. */
  markIntroSeen(): void {
    this.s.world.introSeen = true;
  }

  /** Settings > Tutorial off: end the quest chain now, with no rewards. */
  endTutorial(): boolean {
    return endTutorial(this.s);
  }

  private advanceQuest(sig: QuestSignal | null): Notice[] {
    const r = advanceTutorial(this.s, this.questProgress, sig);
    if (r.finished) this.facts.add('first_light');
    return r.notices;
  }

  /** Achievements unlocked since the last call, in list order. Also catches changes made without an event (equip, enhance). */
  takeAchievements(): string[] {
    this.checkAchievements();
    return this.unlocked.splice(0);
  }

  /**
   * Codex milestones newly reached, paid straight into Essence (once each), as System log notices.
   * Also notes set pieces now held, so a set counts as found once any piece was owned.
   */
  takeCodexMilestones(): Notice[] {
    const codex = (this.s.codex ??= newCodex());
    noteSets(codex, this.s.inventory.gear);
    const out: Notice[] = [];
    for (const pct of codexMilestonesDue(this.s)) {
      codex.paid.push(pct);
      this.s.loot.essence += codexPay(pct);
      out.push({ type: 'codexMilestone', pct, essence: codexPay(pct) });
    }
    if (out.length) this.checkAchievements();
    return out;
  }

  private checkAchievements(): void {
    if (this.s.codex) noteSets(this.s.codex, this.s.inventory.gear);
    this.unlocked.push(...unlockAchievements(this.s, this.facts, this.clock()));
    this.facts.clear();
  }

  /** Called by the game layer when an in-game day ends. Replaces yesterday's ordinary gates. */
  advanceDay(spawnPointIds: string[]): Notice[] {
    const w = this.s.world;
    w.day += 1;
    return this.openDailyGates(spawnPointIds);
  }

  firstGates(spawnPointIds:string[]):Notice[]{
    const w=this.s.world;
    if(w.day!==1 || w.started || w.activeGate || w.gates.length || !spawnPointIds.length)return [];
    w.started=true;
    return this.openDailyGates(spawnPointIds);
  }

  private openDailyGates(spawnPointIds:string[]):Notice[]{
    const w=this.s.world;
    const activeId = w.activeGate?.gateId;
    w.gates = w.gates.filter((g) => g.trial || g.id === activeId);
    const used = new Set(w.gates.map((g) => g.spawnPointId));
    const unused = [...new Set(spawnPointIds)].filter((id) => !used.has(id));
    // Home rolls first, exactly as before regions; trials open only at home.
    const free = unused.filter((id) => regionOfSpawn(id) === 'home');
    const fresh: Gate[] = [];

    if (canAttemptTrial(this.s.player) && !w.gates.some((g) => g.trial) && free.length > 0) {
      const spawnPointId = this.rng.pick(free);
      free.splice(free.indexOf(spawnPointId), 1);
      fresh.push({
        id: newId(this.s, 'gate'),
        rank: this.s.player.rank,
        seed: this.rng.int(1, 2147483646),
        spawnPointId,
        trial: true,
      });
    }
    fresh.push(...rollDailyGates(this.s.player.rank, free, this.rng, () => newId(this.s, 'gate')));
    // Each other region rolls at its own spawns, from its lowest gate rank up to the player's.
    for (const id of new Set(unused.map(regionOfSpawn))) {
      const min = region(id).minGateRank;
      if (id === 'home' || !min || !roadOpen(this.s.player.rank, id)) continue;
      const spots = unused.filter((sp) => regionOfSpawn(sp) === id);
      fresh.push(...rollDailyGates(this.s.player.rank, spots, this.rng, () => newId(this.s, 'gate'), min));
    }

    w.gates.push(...fresh);
    this.sync();
    return fresh.map((gate): Notice => ({ type: 'gateOpened', gate: { ...gate } }));
  }

  dungeonFor(gateId: string): Result<Dungeon> {
    const gate = this.s.world.gates.find((g) => g.id === gateId);
    if (!gate) return fail(`Unknown gate ${gateId}.`);
    const active = this.s.world.activeGate;
    const floor = active?.gateId === gateId ? active.floor ?? 1 : 1;
    const seed = floor === 1 ? gate.seed : (gate.seed + Math.imul(floor-1,0x9e3779b9)) >>> 0;
    return ok(generateDungeon(seed, gate.rank, this.data.monsters));
  }

  /**
   * PER + luckPerLukPoint x LUK + the activity's mastery level + gear Luck bonuses.
   * With no activity (the Lucky Draw) no mastery counts.
   */
  luck(activity?: ActivityId): number {
    const p = this.s.player;
    const b = this.gearBonuses();
    const mastery = activity ? p.masteries[activity].level : 0;
    let luck = p.stats.per + b.allStats + BALANCE.luckPerLukPoint * this.luk() + mastery + b.luck;
    if (activity === 'fishing') luck += b.fishingLuck + region(this.s.world.region ?? 'home').fishLuck;
    if (activity === 'mining') luck += b.miningLuck;
    if (activity==='mining' || activity==='fishing') luck+=bonus(this.equippedItem('tool'));
    return luck;
  }

  /** Extra Legendary weight from the LUK stat, passed to every rarity roll. */
  legendaryBonus(): number {
    return Math.min(this.luk() * BALANCE.luckLegendaryPerPoint, BALANCE.maxLuckLegendary);
  }

  /** LUK with gear: all-stats affixes raise it like every other stat. */
  private luk(): number {
    return (this.s.player.stats.luk ?? 0) + this.gearBonuses().allStats;
  }

  /** The Lucky Draw's rarity chances in percent for this player. */
  drawOdds(): Record<Rarity, number> {
    return drawWeights(this.luck(), this.legendaryBonus());
  }

  /** Sum of affix effects on equipped gear. */
  gearBonuses(): Record<AffixEffect, number> {
    const totals = Object.fromEntries(AFFIX_EFFECTS.map((e) => [e, 0])) as Record<AffixEffect, number>;
    for (const id of Object.values(this.s.equipped)) {
      const gear = id ? this.s.inventory.gear.find((g) => g.id === id) : undefined;
      if (!gear) continue;
      for (const roll of gear.affixes) {
        const def = this.data.affixes.find((a) => a.id === roll.affixId);
        if (def) totals[def.effect] += def.perTier * roll.tier;
      }
    }
    for (const [effect, v] of Object.entries(this.setTotals().effects)) totals[effect as AffixEffect] += v;
    return totals;
  }

  /** Boss set bonuses from the worn pieces. */
  private setTotals() {
    const worn = Object.values(this.s.equipped).map((id) => this.s.inventory.gear.find((g) => g.id === id)?.baseId);
    return setBonuses(setCounts(worn));
  }

  /** The class path's bonuses at the player's rank. */
  callingBonus(): CallingBonus {
    return callingBonus(this.s.player.calling, this.s.player.rank);
  }

  /** Rank C or higher with no path yet: the choice panel should open. */
  needsCalling(): boolean {
    return !this.s.player.calling && callingTier(this.s.player.rank) > 0;
  }

  /** The path that fits how the player has played. */
  recommendedCalling(): Calling {
    return recommendCalling(this.s.behaviour.tags, this.s.skills);
  }

  /** Take a class path: free the first time; a change costs CALLING_CHANGE_COST Essence, outside gates. */
  chooseCalling(calling: Calling): Result {
    const p = this.s.player;
    if (!CALLINGS.includes(calling)) return fail('Unknown class path.');
    if (callingTier(p.rank) === 0) return fail('Class paths open at rank C.');
    if (p.calling === calling) return fail('You already walk that path.');
    const cost = callingCost(p.calling);
    if (cost > 0 && this.s.world.activeGate) return fail('Change your path outside a gate.');
    if (this.s.loot.essence < cost) return fail(`Need ${cost} Essence; you have ${this.s.loot.essence}.`);
    this.s.loot.essence -= cost;
    p.calling = calling;
    return ok(undefined);
  }

  // ---- shades (see core/companions.ts) ----

  /** The chance to bind a fallen elite: PER and the Luck crit bonus help. */
  bindChance(): number {
    const per = this.s.player.stats.per + this.gearBonuses().allStats;
    return bindChance(per, this.luk() * BALANCE.critPerLuk);
  }

  rosterFull(): boolean {
    return rosterFull(this.s);
  }

  shadeSlots(): number {
    return shadeSlots(this.s.player.rank);
  }

  /** The shades that fight beside the player, in slot order. */
  activeShades(): Companion[] {
    const list = this.s.companions ?? [];
    return (this.s.activeShades ?? []).map((id) => list.find((c) => c.id === id)).filter((c): c is Companion => !!c);
  }

  /**
   * Try to bind a fallen elite: one roll per elite with the game's Rng. `force` decides the roll
   * (the e2e test). The value is the new shade, or null when it slipped away.
   */
  bindShade(monsterId: string, force?: boolean): Result<Companion | null> {
    const at = this.elites.indexOf(monsterId);
    if (at === -1) return fail('No fallen elite to bind.');
    if (rosterFull(this.s)) return fail('The shade roster is full.');
    this.elites.splice(at, 1);
    const roll = this.rng.chance(this.bindChance());
    this.sync();
    const name = this.monsterName(monsterId);
    if (!(force ?? roll)) return ok(null, [{ type: 'shadeLost', name }]);
    const c: Companion = { id: newId(this.s, 'c'), monsterId, level: 1, xp: 0 };
    (this.s.companions ??= []).push(c);
    noteBound(this.s.codex ??= newCodex(), monsterId);
    this.s.activeShades ??= [];
    this.checkAchievements();
    return ok({ ...c }, [{ type: 'shadeBound', companion: { ...c }, name }]);
  }

  setShadeActive(id: string, on: boolean): Result {
    const refused = setShadeActive(this.s, id, on);
    return refused ? fail(refused) : ok(undefined);
  }

  releaseShade(id: string): Result {
    return releaseShade(this.s, id) ? ok(undefined) : fail('Unknown shade.');
  }

  private monsterName(id: string): string {
    return this.data.monsters.find((m) => m.id === id)?.name ?? id;
  }

  allocateStat(stat: StatId): Result {
    if (!STATS.includes(stat)) return fail(`Unknown stat ${String(stat)}.`);
    return spendStatPoint(this.s.player, stat);
  }

  // A separate seed keeps opening the panel and loading a save from rerolling loot.
  skillOffers(): (Skill|{action:'Passive';name:Passive;level:number})[] {
    const { player, skills } = this.s;
    if (!player.pendingSkills) return [];
    const rng = new Rng(player.level - player.pendingSkills + 1);
    const pool: Skill[] = [];
    for (const action of ['Strike','Dash','Burst','Aura','Trap'] as const) {
      const variants: Skill[] = [];
      for (const element of ['Stone','Frost','Tide','Shadow'] as const) {
        const primary = action === 'Aura' || action === 'Trap' ? 'Lingering'
          : action === 'Strike' ? 'Quick' : action === 'Burst' ? 'Chain' : 'Piercing';
        const modifier = ([primary, 'Quick', 'Chain', 'Piercing'] as const).find(m =>
          !skills.some(sk => recipeName(sk) === skillName({action, element, modifier:m}) && sk.level >= BALANCE.maxSkillLevel));
        if (!modifier) continue;
        const name = skillName({action, element, modifier});
        const owned = skills.find(sk => recipeName(sk) === name);
        if (owned) {
          if (owned.level < BALANCE.maxSkillLevel) {
            const uses = owned.uses + BALANCE.skillUsesPerLevel;
            variants.push({...owned, uses, level: levelForUses(uses)});
          }
        } else variants.push({id:'', source:'generated', action, element, modifier, name, level:1, uses:0});
      }
      const upgrades = variants.filter(v => v.id);
      if (variants.length) pool.push(rng.pick(upgrades.length ? upgrades : variants));
    }
    const offers: Skill[] = [];
    while (pool.length && offers.length < 3) offers.push(pool.splice(rng.int(0,pool.length-1),1)[0]!);
    const level=player.level-player.pendingSkills+1;
    for(let offset=0;offset<PASSIVES.length;offset++){
      const name=PASSIVES[(level-2+offset)%PASSIVES.length]!;
      const rank=player.passives?.[name]??0;
      if(rank<5)return [...offers.slice(0,2),{action:'Passive',name,level:rank+1}];
    }
    return offers;
  }

  chooseSkill(index: number): Result {
    const offer = this.skillOffers()[index];
    if (!offer) return fail('Unknown skill.');
    if(offer.action==='Passive'){
      (this.s.player.passives??={})[offer.name]=offer.level;
      this.s.player.pendingSkills=(this.s.player.pendingSkills??1)-1;
      return ok(undefined);
    }
    const owned = this.s.skills.find(sk => sk.id === offer.id);
    this.s.player.pendingSkills = (this.s.player.pendingSkills ?? 1) - 1;
    if (owned) {
      owned.uses = offer.uses;
      owned.level = offer.level;
      return ok(undefined, [{type:'skillLevelUp', skill:{...owned}}]);
    }
    const {name, action, element, modifier, source} = offer;
    return ok(undefined, [this.addSkill({name, action, element, modifier, source})]);
  }

  /**
   * Give a generated skill the name Claude wrote (once). The skill keeps working the same;
   * only its name, description and why change.
   */
  nameSkill(skillId: string, naming: Naming): Result {
    const skill = this.s.skills.find((s) => s.id === skillId);
    if (!skill) return fail('Unknown skill.');
    if (skill.source !== 'generated' || skill.why !== undefined) return fail('That skill keeps its name.');
    if (namingProblem(naming, this.s.skills, skillId)) return fail('That skill name is not allowed.');
    skill.name = naming.name;
    skill.description = naming.description;
    skill.why = naming.why;
    return ok(undefined, [{ type: 'skillNamed', skill: { ...skill } }]);
  }

  setHotkey(slot: number, skillId: string | null): Result {
    const keys = this.s.hotkeys;
    if (!Number.isInteger(slot) || slot < 0 || slot >= keys.length) {
      return fail(`Hotkey slot must be between 0 and ${keys.length - 1}.`);
    }
    if (skillId !== null && !this.s.skills.some((s) => s.id === skillId)) return fail('Unknown skill.');
    if (skillId !== null) {
      const previous = keys.indexOf(skillId);
      if (previous !== -1) keys[previous] = null;
    }
    keys[slot] = skillId;
    return ok(undefined);
  }

  jobProgress(i:number):number {
    return this.s.jobs?.day === this.s.world.day ? this.s.jobs.counts[i] ?? 0 : 0;
  }

  private countJob(e:ActionEvent):void {
    const i = JOBS.findIndex(job=>job.event===e.type);
    if (i<0) return;
    const count = this.jobProgress(i);
    if (count<0 || count>=JOBS[i]!.target) return;
    if (this.s.jobs?.day !== this.s.world.day) this.s.jobs={day:this.s.world.day,counts:JOBS.map(()=>0)};
    this.s.jobs.counts[i]=count+1;
  }

  /** Is there a rift to close here today? From level 3 on, and not while the first quests are teaching. */
  riftOpen(region: RegionId = this.s.world.region): boolean {
    if (this.s.player.level < RIFT_LEVEL || activeQuest(this.s) !== null) return false;
    return this.s.rift?.day !== this.s.world.day || !this.s.rift.done.includes(region);
  }

  /** The rift in the player's region was beaten: Essence, a tome and (past home) mythril, once a day per region. */
  closeRift(): Result<{ essence: number }> {
    const region = this.s.world.region;
    if (this.s.world.activeGate || !this.riftOpen(region)) return fail('No rift to close.');
    const { essence, tier, mythril } = RIFT_REWARD[region];
    const day = this.s.world.day;
    this.s.rift = { day, done: [...(this.s.rift?.day === day ? this.s.rift.done : []), region] };
    this.s.loot.essence += essence;
    const notices = [this.gainTome(this.luck('combat'), tier)];
    if (mythril > 0) notices.push(this.gainMaterial('mythril', mythril));
    return ok({ essence }, notices);
  }

  /**
   * The First Climber was beaten and the player chose an ending. The first win pays the Climber's Oath,
   * Essence, mythril and a tier III tome; later wins pay a little, once a game day. Nothing is at risk here.
   */
  winFinale(ms: number, ending: Ending): Result<{ first: boolean; essence: number }> {
    if (this.s.world.activeGate || !finaleOpen(this.s)) return fail('The First Gate is sealed.');
    if (!ENDINGS.includes(ending)) return fail('Unknown ending.');
    const rec = (this.s.finale ??= { wins: 0, bestMs: null, endings: [] });
    const first = rec.wins === 0;
    rec.wins += 1;
    if (Number.isFinite(ms) && ms >= 0) rec.bestMs = Math.min(rec.bestMs ?? Infinity, Math.round(ms));
    if (!rec.endings.includes(ending)) rec.endings.push(ending);
    const day = this.s.world.day;
    if (!first && rec.paidDay === day) return ok({ first, essence: 0 });
    rec.paidDay = day;
    const pay = first ? FINALE_REWARD.first : FINALE_REWARD.later;
    this.s.loot.essence += pay.essence;
    const notices = [this.gainMaterial('mythril', pay.mythril)];
    if (first) {
      const base = this.data.gearBases.find((b) => b.id === OATH_BASE)!;
      const oath = makeGear(newId(this.s, 'g'), base, 'legendary', OATH_AFFIXES.map((a) => ({ ...a })));
      // One of a kind: its own name, and locked so a bulk salvage cannot take it.
      notices.push(this.gainTome(this.luck('combat'), FINALE_REWARD.first.tomeTier), this.gainGear({ ...oath, name: base.name, locked: true }));
    }
    return ok({ first, essence: pay.essence }, notices);
  }

  claimJob(i:number):boolean {
    const job=JOBS[i];
    if (!job || this.s.world.activeGate || this.jobProgress(i)!==job.target) return false;
    this.s.jobs!.counts[i]=-1;
    this.facts.add('quest');
    this.s.loot.essence+=job.reward;
    return true;
  }

  trade(i:number,batches=1):boolean {
    if(!Number.isSafeInteger(batches)||batches<1)return false;
    const offer=OFFERS[i];
    if (!offer || this.s.world.activeGate) return false;
    const id=offer.id,qty=offer.qty*batches,price=this.offerPrice(i)*batches;
    if(!Number.isSafeInteger(qty)||!Number.isSafeInteger(price))return false;
    const bag=this.s.inventory.materials;
    const total=(bag[id] ?? 0)+(price<0 ? qty : -qty);
    if (total<0 || this.s.loot.essence+price<0) return false;
    bag[id]=total;
    this.s.loot.essence+=price;
    return true;
  }

  enhance(id:string):boolean {
    const g=this.s.inventory.gear.find(g=>g.id===id);
    if (!g || this.s.world.activeGate || upgradeCost(g)>MAX_PLUS || this.s.loot.essence<upgradeCost(g)) return false;
    this.s.loot.essence-=upgradeCost(g);
    g.plus=(g.plus ?? 0)+1;
    return true;
  }

  toggleLock(id:string):boolean {
    const g=this.s.inventory.gear.find(item=>item.id===id);
    if(!g || this.s.world.activeGate)return false;
    g.locked=!g.locked;
    return true;
  }

  spareGear() {
    const worn=new Set(Object.values(this.s.equipped));
    return this.s.inventory.gear.filter(g=>g.rarity==='common' && !g.plus &&
      !g.locked && !g.affixes.length && !worn.has(g.id));
  }

  dismantleSpares(ids:string[]):boolean {
    if(this.s.world.activeGate || !ids.length)return false;
    const selected=new Set(ids);
    const items=this.spareGear().filter(g=>selected.has(g.id));
    if(items.length!==ids.length)return false;
    this.s.loot.essence+=items.reduce((sum,g)=>sum+salvageGear(g),0);
    this.s.inventory.gear=this.s.inventory.gear.filter(g=>!selected.has(g.id));
    return true;
  }

  dismantle(id:string):boolean {
    const bag=this.s.inventory.gear;
    const index=bag.findIndex(g=>g.id===id);
    if (index<0 || bag[index]?.locked || this.s.world.activeGate || Object.values(this.s.equipped).includes(id)) return false;
    this.s.loot.essence+=salvageGear(bag[index]!);
    bag.splice(index,1);
    return true;
  }

  equippedItem(slot:GearSlot):Gear|undefined {
    const id=this.s.equipped[slot];
    return id ? this.s.inventory.gear.find(g=>g.id===id) : undefined;
  }

  equip(gearId: string): Result {
    const gear = this.s.inventory.gear.find((g) => g.id === gearId);
    if (!gear) return fail('That gear is not in your inventory.');
    this.s.equipped[gear.slot] = gear.id;
    return ok(undefined);
  }

  unequip(slot: GearSlot): Result {
    if (!this.s.equipped[slot]) return fail('Nothing is equipped there.');
    this.s.equipped[slot] = null;
    return ok(undefined);
  }

  /** How the equipped weapon attacks, or null for bare hands. */
  equippedWeaponKind(): WeaponKind | null {
    return this.equippedBase('weapon')?.weapon ?? null;
  }

  /** Uses one arrow for a bow shot. */
  spendArrow(): Result {
    const m = this.s.inventory.materials;
    if (!((m.arrow ?? 0) > 0)) return fail('No arrows: make some at the anvil.');
    m.arrow = (m.arrow ?? 0) - 1;
    return ok(undefined);
  }

  /** Walk to another region. The road east opens at rank C, the road to the coast at A; the way back is always open. */
  travel(to: RegionId): Result {
    const w = this.s.world;
    if (!isRegion(to)) return fail('Unknown region.');
    if (w.activeGate) return fail('Travel outside a gate.');
    if (!roadOpen(this.s.player.rank, to)) return fail(to === 'coast' ? 'The road to the coast is sealed. Reach rank A.' : 'The road east is sealed. Reach rank C.');
    w.region = to;
    if (!w.visited.includes(to)) w.visited.push(to);
    this.checkAchievements();
    return ok(undefined);
  }

  /** An offer's price where the player stands (Emberfall's merchant sells cheaper). */
  offerPrice(i: number): number {
    const offer = OFFERS[i];
    return offer ? regionPrice(offer.price, region(this.s.world.region).priceFactor) : 0;
  }

  /** Attune to a shrine, so the player can respawn beside it. */
  attuneShrine(shrineId: string): Result {
    if (!SHRINE_ID.test(shrineId)) return fail('That is not a shrine.');
    if (this.s.world.shrines.includes(shrineId)) return fail('You are already attuned to that shrine.');
    this.s.world.shrines.push(shrineId);
    return ok(undefined);
  }

  /** Makes a recipe's gear (returned) or its material stack (returns null). */
  craft(recipeId: string): Result<Gear | null> {
    const recipe = this.data.recipes.find((r) => r.id === recipeId);
    if (!recipe) return fail(`Unknown recipe ${recipeId}.`);
    const check = checkRecipe(recipe, this.s.inventory.materials, this.s.player.masteries.smithing.level);
    if (!check.ok) return fail(check.reason);

    consumeMaterials(this.s.inventory.materials, recipe);
    let gear: Gear | null = null;
    let made: Notice;
    if (recipe.output) {
      const { material, qty } = recipe.output;
      const m = this.s.inventory.materials;
      m[material] = (m[material] ?? 0) + qty;
      made = { type: 'materialGained', materialId: material, qty, pending: false };
    } else {
      const base = this.data.gearBases.find((b) => b.id === recipe.gearBaseId)!;
      const rarity = rollRarity(this.rng, this.luck('smithing'), this.legendaryBonus());
      gear = makeGear(newId(this.s, 'g'), base, rarity, rollGearAffixes(base, rarity, this.data.affixes, this.rng));
      this.s.inventory.gear.push(gear);
      made = { type: 'gearGained', gear: copyGear(gear), pending: false };
    }

    const notices: Notice[] = [
      made,
      ...grantXp(this.s.player, 'smithing', recipe.xp),
      ...this.track({ type: 'Crafted', recipeId }, this.ctx()),
    ];
    this.sync();
    return ok(gear, notices);
  }

  applyTome(gearId: string, tomeId: string): Result {
    const inv = this.s.inventory;
    const gear = inv.gear.find((g) => g.id === gearId);
    if (!gear) return fail('That gear is not in your inventory.');
    const tome = inv.tomes.find((t) => t.id === tomeId);
    if (!tome) return fail('That tome is not in your inventory.');

    const r = applyTomeToGear(gear, tome, this.data.affixes);
    if (!r.ok) return r;
    inv.tomes = inv.tomes.filter((t) => t.id !== tomeId);
    const notices = this.track({ type: 'TomeApplied' }, this.ctx());
    this.sync();
    return ok(undefined, notices);
  }

  combineTomes(tomeIdA: string, tomeIdB: string): Result<Tome> {
    const inv = this.s.inventory;
    const a = inv.tomes.find((t) => t.id === tomeIdA);
    const b = inv.tomes.find((t) => t.id === tomeIdB);
    if (!a || !b) return fail('That tome is not in your inventory.');

    const r = combineTomePair(a, b);
    if (!r.ok) return fail(r.reason);
    inv.tomes = inv.tomes.filter((t) => t.id !== a.id && t.id !== b.id);
    const tome: Tome = { id: newId(this.s, 't'), ...r.value };
    inv.tomes.push(tome);
    const notices = this.track({ type: 'TomesCombined' }, this.ctx());
    this.sync();
    return ok(tome, notices);
  }

  salvageTome(tomeId: string): Result<number> {
    const inv = this.s.inventory;
    const tome = inv.tomes.find((t) => t.id === tomeId);
    if (!tome) return fail('That tome is not in your inventory.');
    const value = salvageValue(tome);
    inv.tomes = inv.tomes.filter((t) => t.id !== tomeId);
    this.s.loot.essence += value;
    return ok(value);
  }

  /** Floor one retains the original gate seed for old saves. */
  equipSoul(floor:number):boolean {
    if (!this.s.souls?.includes(floor)) return false;
    this.s.equippedSoul=floor;
    return true;
  }

  fuse(index:number):Result {
    const recipe=FUSIONS[index];
    if(!recipe || !eligible(this.s.skills,recipe))return fail('Unknown skill.');
    const {name,action,element,modifier}=recipe;
    const notice=this.addSkill({name,action,element,modifier,source:'unique'});
    return ok(undefined,[notice]);
  }

  runeBoard():number {
    const active=this.s.world.activeGate;
    if(!active)return 0;
    if(active.runes!==undefined)return active.runes;
    const gate=this.s.world.gates.find(g=>g.id===active.gateId);
    return initialBoard(gate?.seed??0,active.floor??1);
  }

  slideBoard():string {
    const active=this.s.world.activeGate;
    if(!active || !isSlider(active))return '';
    if(active.slider!==undefined)return active.slider;
    const gate=this.s.world.gates.find(g=>g.id===active.gateId);
    return initialSlide(gate?.seed??0);
  }

  resetRunes():void {
    const active=this.s.world.activeGate;
    if(!active || solved(active))return;
    if(isSlider(active))delete active.slider;
    else if(active.floor===4){
      // Keep a legacy rune lock on its original ruleset even after Reset.
      const gate=this.s.world.gates.find(g=>g.id===active.gateId);
      active.runes=initialBoard(gate?.seed??0,4);
      active.runeWide=true;
    }else{delete active.runes;delete active.runeWide;}
  }

  turnRune(cell:number):Result<boolean> {
    const active=this.s.world.activeGate;
    if(!active || solved(active) || !Number.isInteger(cell) || cell<0 || cell>=boardSize(active)**2)return fail('Chest unavailable.');
    const f=active.floor??1;
    if(isSlider(active)){
      const before=this.slideBoard(),after=slide(before,cell);
      if(after===before)return fail('Chest unavailable.');
      active.slider=after;
    }else{
      const size=boardSize(active);
      active.runes=this.runeBoard()^flips(f,cell,size);
      if(size===4)active.runeWide=true;
    }
    if(!solved(active))return ok(false);
    this.facts.add(isSlider(active)?'slider':'runes');
    const rewards=[this.gainMaterial('silver',f+2),this.gainTome(this.luck('combat'),f>=3?2:1)];
    this.sync();
    return ok(true,rewards);
  }

  explore(hp:number):Result<{event:Encounter;hp:number}> {
    const gate=this.s.world.activeGate;
    if(!gate || gate.eventUsed || !Number.isFinite(hp) || hp<=0)return fail('Encounter unavailable.');
    const dungeon=this.dungeonFor(gate.gateId);
    if(!dungeon.ok)return fail(dungeon.reason);
    const event=encounter(dungeon.value.seed);
    const max=this.derivedStats().maxHp;
    const notices:Notice[]=[];
    if(event==='spring'){
      if(hp>=max)return fail('Already at full health.');
      hp=Math.min(hp+Math.ceil(max*.5),max);
    } else if(event==='altar'){
      const cost=Math.ceil(max*.2);
      if(hp<=cost)return fail('Not enough health.');
      hp-=cost;
      notices.push(this.gainTome(this.luck('combat'),2));
    } else {
      notices.push(this.gainMaterial('silver',2+(gate.floor??1)));
    }
    gate.eventUsed=true;
    this.sync();
    return ok({event,hp},notices);
  }

  /** Opens a fresh Ascension Tower run at floor 1 and enters it. */
  enterTower(): Result<string> {
    if (this.s.world.activeGate) return fail('Already inside a gate.');
    return ok(this.openTower(this.rng.int(1, 2147483646)));
  }

  /**
   * Opens this week's Weekly Climb: a tower run seeded by the ISO week, so every player gets the same
   * floors and modifiers. A record from an earlier week is cleared here.
   */
  enterWeekly(nowMs: number = this.clock()): Result<string> {
    if (this.s.world.activeGate) return fail('Already inside a gate.');
    const week = weekId(nowMs);
    this.s.weekly = recordFor(this.s.weekly, week);
    const id = this.openTower(weekSeed(week), week);
    this.s.world.activeGate!.climbMs = 0;
    return ok(id);
  }

  private openTower(seed: number, week?: string): string {
    const gate: Gate = { id: newId(this.s, 'gate'), rank: this.s.player.rank, seed, spawnPointId: 'tower', trial: false, tower: true, ...(week ? { weekly: week } : {}) };
    this.s.world.gates.push(gate);
    this.handle({ type: 'GateEntered', gateId: gate.id });
    this.s.towerBest = Math.max(this.s.towerBest ?? 0, 1);
    return gate.id;
  }

  /** The tower gate the player is in, if any. */
  towerRun(): ActiveGate | null {
    const active = this.s.world.activeGate;
    return active && this.s.world.gates.some((g) => g.id === active.gateId && g.tower) ? active : null;
  }

  /** The Weekly Climb the player is in, with its week, if any. */
  weeklyRun(): { week: string; run: ActiveGate } | null {
    const run = this.towerRun();
    const week = run && this.s.world.gates.find((g) => g.id === run.gateId)?.weekly;
    return run && week ? { week, run } : null;
  }

  /** Play time passing in a Weekly Climb (the scene calls this only while the game runs, so pauses do not count). */
  tickClimb(ms: number): void {
    const w = this.weeklyRun();
    if (w && Number.isFinite(ms) && ms > 0) w.run.climbMs = (w.run.climbMs ?? 0) + ms;
  }

  /** How the last Weekly Climb ended, once: the floor cleared, the time, and whether it beat the week's best. */
  takeClimbResult(): ClimbResult | null {
    const r = this.climbResult;
    this.climbResult = null;
    return r;
  }

  /** Milestone Essence paid by the last floor cleared, once (0 when none). */
  takeMilestone(): number {
    const n = this.milestone;
    this.milestone = 0;
    return n;
  }

  /** A tower floor is cleared: the vault opens and the run's Essence pool grows. */
  clearTowerFloor(): Result<number> {
    const run = this.towerRun();
    if (!run || run.cleared) return fail('No tower floor to clear.');
    const gain = towerEssence(run.floor ?? 1);
    run.cleared = true;
    run.bossKilled = true;
    run.essence = (run.essence ?? 0) + gain;
    const weekly = this.weeklyRun();
    // A run from a week that is over pays no milestone, and never touches the new week's record.
    if (weekly && weekly.week === weekId(this.clock())) {
      // Milestones go straight to Essence (a fall does not lose them), once a week.
      const rec = (this.s.weekly = recordFor(this.s.weekly, weekly.week));
      for (const m of milestonesDue(rec.paid, run.floor ?? 1)) {
        rec.paid.push(m);
        this.s.loot.essence += milestonePay(m);
        this.milestone += milestonePay(m);
      }
    }
    this.sync();
    return ok(gain);
  }

  /**
   * Go down one floor. A gate descent may take a path (haven, storm or wager);
   * tower runs have their own floor modifiers, so they never take a path.
   */
  descend(path?:GatePath): Result {
    if(path!==undefined && !PATHS.includes(path))return fail('No descent available.');
    const active = this.s.world.activeGate;
    const tower = this.towerRun() !== null;
    if (tower && path !== undefined) return fail('No descent available.');
    if (!active?.bossKilled || (!tower && (active.floor ?? 1) >= FLOOR_COUNT)) return fail('No descent available.');
    active.floor = (active.floor ?? 1) + 1;
    if (tower) this.s.towerBest = Math.max(this.s.towerBest ?? 0, active.floor);
    delete active.cleared;
    active.bossKilled = false;
    active.path=path;
    active.opened = [];
    delete active.eventUsed;
    delete active.runes;
    delete active.runeWide;
    delete active.slider;
    return ok(undefined);
  }

  openChest(kind: 'cache' | 'vault'): Result {
    const active = this.s.world.activeGate;
    if (!active || active.opened?.includes(kind)) return fail('Chest unavailable.');
    if (kind === 'vault' && !active.bossKilled) return fail('The gate boss is still alive.');
    const floor = active.floor ?? 1;
    const luck = this.luck('combat') + 5 * floor;
    const notices: Notice[] = [];
    if (kind === 'vault') {
      const base = this.rng.pick(this.data.gearBases.filter(b => b.slot !== 'tool' && isStock(b)));
      const rolled = rollRarity(this.rng, luck, this.legendaryBonus());
      const minimum = this.towerRun() ? towerVaultMinimum(floor) : active.path==='wager' ? (floor===FLOOR_COUNT?'legendary':'epic')
        : floor === FLOOR_COUNT ? 'epic' : floor >= 3 ? 'rare' : 'uncommon';
      const rarity = rarityIndex(rolled) < rarityIndex(minimum) ? minimum : rolled;
      notices.push(this.gainGear(makeGear(newId(this.s,'g'),base,rarity,rollGearAffixes(base,rarity,this.data.affixes,this.rng))));
    } else {
      notices.push(this.gainMaterial(this.rng.pick(['copper','iron','silver']),this.rng.int(2,4)+floor));
      if (this.rng.chance(0.5)) notices.push(this.gainTome(luck,1));
    }
    (active.opened ??= []).push(kind);
    this.sync();
    return ok(undefined,notices);
  }

  buyEquipment(baseId: string): Result<Gear> {
    const base = this.data.gearBases.find((b) => b.id === baseId);
    if (!base || !isStock(base)) return fail('That gear is not in your inventory.');
    const cost = equipmentPrice(base.tier);
    if (this.s.loot.essence < cost) return fail(`Need ${cost} Essence; you have ${this.s.loot.essence}.`);
    this.s.loot.essence -= cost;
    const gear = makeGear(newId(this.s, 'g'), base, 'common', []);
    this.s.inventory.gear.push(gear);
    return ok(gear, [{ type: 'gearGained', gear: copyGear(gear), pending: false }]);
  }

  prayTen():Result<Gear[]> {
    const cost=PRAYER_COST*(this.s.loot.prayed?10:9);
    if(this.s.loot.essence<cost)return fail(`Need ${cost} Essence; you have ${this.s.loot.essence}.`);
    const rewards:Gear[]=[];
    const notices:Notice[]=[];
    for(let i=0;i<10;i++){
      const r=this.pray();
      if(!r.ok)return r;
      rewards.push(r.value);
      notices.push(...r.notices);
    }
    return ok(rewards,notices);
  }

  pray(): Result<Gear> {
    const cost = this.s.loot.prayed ? PRAYER_COST : 0;
    if (this.s.loot.essence < cost) return fail(`Need ${cost} Essence; you have ${this.s.loot.essence}.`);
    const base = this.rng.pick(this.data.gearBases.filter((b) => b.slot !== 'tool' && isStock(b)));
    const loot=this.s.loot;
    const roll=rollFromWeights(this.rng, this.drawOdds());
    const rarity=(loot.legendMisses??0)>=49?'legendary':
      (loot.epicMisses??0)>=9 && roll!=='legendary'?'epic':roll;
    loot.epicMisses=rarity==='legendary'||rarity==='epic'?0:(loot.epicMisses??0)+1;
    loot.legendMisses=rarity==='legendary'?0:(loot.legendMisses??0)+1;
    if(rarity==='legendary')this.facts.add('draw_legendary');
    const rolls = rollGearAffixes(base, rarity, this.data.affixes, this.rng);
    const gear = makeGear(newId(this.s, 'g'), base, rarity, rolls);
    this.s.loot.essence -= cost;
    this.s.loot.prayed = true;
    this.s.inventory.gear.push(gear);
    this.sync();
    return ok(gear, [{ type: 'gearGained', gear: copyGear(gear), pending: false }]);
  }

  buyTome(affixId: string): Result<Tome> {
    const check = canBuyTome(this.s.loot.essence, affixId, this.data.affixes);
    if (!check.ok) return fail(check.reason);
    this.s.loot.essence -= BALANCE.essenceTomeCost;
    const tome: Tome = { id: newId(this.s, 't'), affixId, tier: 1 };
    this.s.inventory.tomes.push(tome);
    return ok(tome);
  }

  /** Combat numbers for the game layer: base stats plus equipped gear. */
  derivedStats(): DerivedStats {
    const path=this.s.world.activeGate?.path;
    const passive=this.s.player.passives;
    const p = this.s.player.stats;
    const b = this.gearBonuses();
    const equippedBase = (slot: GearSlot) => this.equippedBase(slot);
    const str = p.str + b.allStats;
    const agi = p.agi + b.allStats;
    const vit = p.vit + b.allStats;
    const per = p.per + b.allStats;
    const luk = this.luk();
    const sets = this.setTotals();
    const cb = this.callingBonus();
    const kind = equippedBase('weapon')?.weapon;
    const attack = 10 + bonus(this.equippedItem('weapon')) + str * 2 + (equippedBase('weapon')?.attack ?? 0);
    return {
      maxHp: 100 + vit * (10 + cb.hpPerVit) + b.maxHp + 15*(passive?.vitality??0) + 5*bonus(this.equippedItem('charm')),
      // Hunter: bows and daggers hit harder.
      attack: kind && RANGED_KINDS.includes(kind) ? Math.round(attack * (1 + cb.rangedPower)) : attack,
      defense: (path==='haven'?4:0) + bonus(this.equippedItem('armor')) + (equippedBase('armor')?.defense ?? 0) + b.defense + 2*(passive?.guard??0)
        + bonus(this.equippedItem('helm')) + (equippedBase('helm')?.defense ?? 0),
      attackSpeed: 1 + b.attackSpeed,
      moveSpeed: 1 + agi * 0.01 + b.moveSpeed + .04*(passive?.stride??0),
      critChance: 0.05 + per * 0.005 + luk * BALANCE.critPerLuk + b.critChance,
      dodgeCooldownMs: Math.round(Math.max(400, 1000 - agi * 10) * cb.rollCooldown),
      lifesteal: b.lifesteal,
      slowOnHit: b.slowOnHit,
      chainHit: b.chainHit+(path==='storm'?1:0),
      bossDamage: sets.bossDamage,
      guardReduction: Math.min(0.9, sets.guardReduction + cb.guardBlock),
      calling: cb,
    };
  }

  // ---- internals ----

  private equippedBase(slot: GearSlot) {
    const id = this.s.equipped[slot];
    const gear = id ? this.s.inventory.gear.find((g) => g.id === id) : undefined;
    return gear ? this.data.gearBases.find((x) => x.id === gear.baseId) : undefined;
  }

  private sync(): void {
    this.s.rngState = this.rng.state;
  }

  private ctx(): UniqueContext {
    return { inGate: this.s.world.activeGate !== null };
  }

  private refuse(e: ActionEvent): string | null {
    const w = this.s.world;
    if (e.type === 'GateEntered') {
      if (w.activeGate) return 'Already inside a gate.';
      if (!w.gates.some((g) => g.id === e.gateId)) return `Unknown gate ${e.gateId}.`;
    }
    if (e.type === 'GateCleared' && w.activeGate && !w.activeGate.bossKilled) return 'The gate boss is still alive.';
    if ((e.type === 'GateLeft' || e.type === 'GateCleared' || e.type === 'GateFailed') && !w.activeGate) {
      return 'Not inside a gate.';
    }
    if (e.type === 'Kill' && !this.data.monsters.some((m) => m.id === e.monsterId)) return `Unknown monster ${e.monsterId}.`;
    if (e.type === 'SkillUsed' && !this.s.skills.some((s) => s.id === e.skillId)) return `Unknown skill ${e.skillId}.`;
    return null;
  }

  /** Behaviour tags and unique-skill triggers for any event, including internal ones. */
  private track(e: TrackedEvent, ctx: UniqueContext): Notice[] {
    const notices: Notice[] = [];
    const key = tallyKey(e);
    if (key) {
      const tally = (this.s.tally ??= {});
      tally[key] = (tally[key] ?? 0) + 1;
    }
    for (const tag of applyTags(this.s.behaviour, tagGains(e))) notices.push(this.growSkill(tag));
    const { unlocked, hints } = trackUnique(this.s.unique, this.data.uniqueSkills, e, ctx);
    notices.push(...hints);
    for (const def of unlocked) {
      notices.push(this.addSkill({
        name: def.name, source: 'unique', action: def.action, element: def.element, modifier: def.modifier,
      }));
    }
    return notices;
  }

  private growSkill(tag: TagId): Notice {
    const out = generateSkill(tag, this.s.behaviour.tags, this.s.skills, this.data.skillParts, this.rng);
    if (out.kind === 'new') return this.addSkill({ name: out.name, source: 'generated', ...out.recipe });
    const skill = this.s.skills.find((s) => recipeName(s) === out.name)!;
    skill.uses += BALANCE.skillUsesPerLevel;
    skill.level = levelForUses(skill.uses);
    return { type: 'skillEmpowered', skill: { ...skill } };
  }

  private addSkill(parts: Omit<Skill, 'id' | 'uses' | 'level'>): Notice {
    const skill: Skill = { id: newId(this.s, 's'), uses: 0, level: 1, ...parts };
    this.s.skills.push(skill);
    const free = this.s.hotkeys.indexOf(null);
    if (free !== -1) this.s.hotkeys[free] = skill.id;
    return { type: 'skillUnlocked', skill: { ...skill } };
  }

  private onKill(e: Extract<ActionEvent, { type: 'Kill' }>): Notice[] {
    const m = this.data.monsters.find((x) => x.id === e.monsterId)!;
    const elite = e.elite === true && !m.boss;
    const xp = elite ? m.xp * ELITE.xp : m.xp;
    const notices = grantXp(this.s.player, 'combat', xp);
    noteKill(this.s.codex ??= newCodex(), m.id);
    const active = this.s.world.activeGate;
    if (elite && active) {
      this.elites.push(m.id);
      if (this.elites.length > 8) this.elites.shift();
    }
    const shade = e.shadeId ? this.s.companions?.find((c) => c.id === e.shadeId) : undefined;
    if (shade && gainShadeXp(shade, shadeKillXp(xp)) > 0) {
      notices.push({ type: 'shadeLevelUp', companion: { ...shade }, name: this.monsterName(shade.monsterId) });
    }
    let bossId: string | null = null;
    let first = false;
    let trophyRng: Rng | null = null;
    if (active && m.boss) {
      const gate = this.s.world.gates.find((g) => g.id === active.gateId);
      if (gate && gate.rank === m.rank && !active.bossKilled) {
        // Relics belong to the five gate guardians; tower floors do not hand them out.
        const relic=gate.tower ? undefined : relics[(active.floor??1)-1];
        const base=this.data.gearBases.find(b=>b.id===relic?.[0]);
        // Replace a lost relic on a later clear. Pending loot still follows gate rules.
        if(relic && base && !this.s.inventory.gear.some(g=>g.name===relic[1])){
          const rolls=rollGearAffixes(base,'legendary',this.data.affixes,this.rng);
          const item=makeGear(newId(this.s,'g'),base,'legendary',rolls);
          notices.push(this.gainGear({...item,name:relic[1],locked:true}));
        }
        active.bossKilled = true;
        const floor = gate.tower ? towerDepth(active.floor ?? 1) : active.floor ?? 1;
        const souls = this.s.souls ??= [];
        if (!souls.includes(floor)) souls.push(floor);
        this.s.equippedSoul ??= floor;
        bossId = bossIdFor(m.id, floor);
        first = recordKill(this.s.bossRecord ??= {}, bossId, e.fightMs ?? null);
        if (e.hitless) this.facts.add('untouchable');
        if (e.lowHp) this.facts.add('close_shave');
        if (!this.equippedWeaponKind()) this.facts.add('bare_knuckles');
        // Its own stream, drawn before any Luck-based roll, so Luck never changes the trophy.
        trophyRng = new Rng(this.rng.int(1, 2147483646));
      }
    }
    const luck = this.luck('combat');
    if (m.boss || this.rng.chance(BALANCE.gearDropChance * (elite ? ELITE.gearDrop : 1))) {
      let gear = rollGear(newId(this.s, 'g'), this.data.gearBases, rankIndex(m.rank) + 1, luck, this.data.affixes, this.rng, this.legendaryBonus());
      if (first && rarityIndex(gear.rarity) < rarityIndex('rare')) {
        // A first kill always pays out: at least Rare, on the same base.
        const base = this.data.gearBases.find((b) => b.id === gear.baseId)!;
        gear = makeGear(gear.id, base, 'rare', rollGearAffixes(base, 'rare', this.data.affixes, this.rng));
      }
      notices.push(this.gainGear(gear));
    }
    if (m.boss || this.rng.chance(BALANCE.tomeChance.kill)) {
      const tier: TomeTier = m.boss && this.rng.chance(BALANCE.bossTomeTier2Chance) ? 2 : 1;
      notices.push(this.gainTome(luck, tier));
    }
    if (bossId && trophyRng && bossLoot(first, trophyRng).trophy) notices.push(this.gainMaterial(trophyId(bossId), 1));
    return notices;
  }

  private onCatch(activity: 'fishing' | 'mining', table: CatchDef[]): Notice[] {
    const luck = this.luck(activity);
    const caught = rollCatch(table, this.s.player.masteries[activity].level, luck, this.rng);
    const notices = grantXp(this.s.player, activity, caught.xp);
    notices.push(this.gainMaterial(caught.id, 1));
    if (this.rng.chance(BALANCE.tomeChance[activity])) notices.push(this.gainTome(luck, 1));
    return notices;
  }

  private onSkillUsed(skillId: string): Notice[] {
    const skill = this.s.skills.find((s) => s.id === skillId)!;
    skill.uses += 1;
    const level = levelForUses(skill.uses);
    if (level === skill.level) return [];
    skill.level = level;
    return [{ type: 'skillLevelUp', skill: { ...skill } }];
  }

  private onGateCleared(): Notice[] {
    const gate = this.s.world.gates.find((g) => g.id === this.s.world.activeGate!.gateId);
    const notices = this.closeGate(true);
    if (gate?.trial && gate.rank === this.s.player.rank) notices.push(...promote(this.s.player));
    return notices;
  }

  private onGateFailed(): Notice[] {
    const active = this.s.world.activeGate!;
    const lostTomes = active.loot.tomes.length;
    if (lostTomes > 0) this.s.loot.pity = Math.min(BALANCE.pityLimit - 1, active.pityAtEntry + lostTomes);
    return this.closeGate(false);
  }

  private closeGate(keepLoot: boolean): Notice[] {
    const active = this.s.world.activeGate!;
    const week = this.s.world.gates.find((g) => g.id === active.gateId)?.weekly;
    if (week) {
      // The score is the highest floor cleared; a fall keeps it, only the run's loot is lost.
      const floor = Math.min(MAX_FLOOR, active.cleared ? active.floor ?? 1 : (active.floor ?? 1) - 1);
      const ms = Math.round(active.climbMs ?? 0);
      if (week !== weekId(this.clock())) {
        // Begun before the Monday reset: scoring it would overwrite the new week's record.
        this.climbResult = { week, floor, ms, improved: false, stale: true };
      } else {
        const { record, improved } = applyRun(this.s.weekly, week, floor, ms);
        this.s.weekly = record;
        this.climbResult = { week, floor, ms, improved };
      }
    }
    this.s.world.activeGate = null;
    this.elites = [];
    this.s.world.gates = this.s.world.gates.filter((g) => g.id !== active.gateId);
    if (!keepLoot) return [{ type: 'gateLootLost' }];
    if (active.essence) this.s.loot.essence += active.essence;
    mergeInventory(this.s.inventory, active.loot);
    return [];
  }

  /** Inside a gate, loot is held separately until the gate is cleared or left. */
  private target(): Inventory {
    return this.s.world.activeGate?.loot ?? this.s.inventory;
  }

  private pending(): boolean {
    return this.s.world.activeGate !== null;
  }

  private gainGear(gear: Gear): Notice {
    this.target().gear.push(gear);
    return { type: 'gearGained', gear: copyGear(gear), pending: this.pending() };
  }

  private gainTome(luck: number, tier: TomeTier): Notice {
    const rarity = rollTomeRarity(this.s.loot, luck, this.rng, this.legendaryBonus());
    const affix = pickAffixForRarity(this.data.affixes, rarity, this.rng);
    const tome: Tome = { id: newId(this.s, 't'), affixId: affix.id, tier };
    this.target().tomes.push(tome);
    return { type: 'tomeGained', tome: { ...tome }, pending: this.pending() };
  }

  private gainMaterial(materialId: string, qty: number): Notice {
    const inv = this.target();
    inv.materials[materialId] = (inv.materials[materialId] ?? 0) + qty;
    return { type: 'materialGained', materialId, qty, pending: this.pending() };
  }
}
