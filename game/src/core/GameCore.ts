import { DATA, type GameData } from '../data';
import { AFFIX_EFFECTS, type AffixEffect } from '../data/affixes';
import { BALANCE } from '../data/balance';
import type { CatchDef } from '../data/catches';
import { tagGains } from '../data/tagRules';
import type { UniqueContext } from '../data/uniqueSkills';
import { applyTags } from './behaviour';
import type { ActionEvent, TrackedEvent } from './events';
import { generateDungeon, type Dungeon } from './gates/dungeon';
import { rollDailyGates } from './gates/spawner';
import { applyTomeToGear, canBuyTome, combineTomePair, salvageValue } from './items/anvil';
import { makeGear, rollGear, rollGearAffixes } from './items/gear';
import { checkRecipe, consumeMaterials } from './items/smithing';
import { rollCatch } from './loot/catch';
import { rollRarity } from './loot/rarity';
import { pickAffixForRarity, rollTomeRarity } from './loot/tomes';
import { fail, ok, type Notice, type Result } from './notices';
import { canAttemptTrial, grantXp, promote, spendStatPoint } from './progression';
import { Rng } from './rng';
import { generateSkill } from './skills/generator';
import { levelForUses } from './skills/stats';
import { trackUnique } from './skills/unique';
import { emptyInventory, mergeInventory, newGameState, newId, SHRINE_ID } from './state';
import { assertValidData } from './validate';
import {
  rankIndex,
  STATS, type ActivityId, type GameState, type Gear, type GearSlot, type Inventory,
  type Gate, type Skill, type StatId, type TagId, type Tome, type TomeTier,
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
}

/**
 * The one entry point for the game layer. Send ActionEvents to handle(),
 * call commands for UI actions, and show the returned Notices.
 */
export class GameCore {
  readonly data: GameData;
  private s: GameState;
  private rng: Rng;

  constructor(state: GameState, data: GameData = DATA) {
    assertValidData(data);
    this.data = data;
    this.s = state;
    this.rng = new Rng(state.rngState);
  }

  static newGame(seed: number, data: GameData = DATA): GameCore {
    return new GameCore(newGameState(seed, data), data);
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
    notices.push(...this.track(e, ctx));
    this.sync();
    return notices;
  }

  /** Called by the game layer when an in-game day ends. Replaces yesterday's ordinary gates. */
  advanceDay(spawnPointIds: string[]): Notice[] {
    const w = this.s.world;
    w.day += 1;
    const activeId = w.activeGate?.gateId;
    w.gates = w.gates.filter((g) => g.trial || g.id === activeId);
    const used = new Set(w.gates.map((g) => g.spawnPointId));
    const free = [...new Set(spawnPointIds)].filter((id) => !used.has(id));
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

    w.gates.push(...fresh);
    this.sync();
    return fresh.map((gate): Notice => ({ type: 'gateOpened', gate: { ...gate } }));
  }

  dungeonFor(gateId: string): Result<Dungeon> {
    const gate = this.s.world.gates.find((g) => g.id === gateId);
    if (!gate) return fail(`Unknown gate ${gateId}.`);
    return ok(generateDungeon(gate.seed, gate.rank, this.data.monsters));
  }

  /** PER + the activity's mastery level + gear Luck bonuses. */
  luck(activity: ActivityId): number {
    const p = this.s.player;
    const b = this.gearBonuses();
    let luck = p.stats.per + p.masteries[activity].level + b.luck + b.allStats;
    if (activity === 'fishing') luck += b.fishingLuck;
    if (activity === 'mining') luck += b.miningLuck;
    return luck;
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
    return totals;
  }

  allocateStat(stat: StatId): Result {
    if (!STATS.includes(stat)) return fail(`Unknown stat ${String(stat)}.`);
    return spendStatPoint(this.s.player, stat);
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

  equip(gearId: string): Result {
    const gear = this.s.inventory.gear.find((g) => g.id === gearId);
    if (!gear) return fail('That gear is not in your inventory.');
    this.s.equipped[gear.slot] = gear.id;
    return ok(undefined);
  }

  /** Attune to a shrine, so the player can respawn beside it. */
  attuneShrine(shrineId: string): Result {
    if (!SHRINE_ID.test(shrineId)) return fail('That is not a shrine.');
    if (this.s.world.shrines.includes(shrineId)) return fail('You are already attuned to that shrine.');
    this.s.world.shrines.push(shrineId);
    return ok(undefined);
  }

  craft(recipeId: string): Result<Gear> {
    const recipe = this.data.recipes.find((r) => r.id === recipeId);
    if (!recipe) return fail(`Unknown recipe ${recipeId}.`);
    const check = checkRecipe(recipe, this.s.inventory.materials, this.s.player.masteries.smithing.level);
    if (!check.ok) return fail(check.reason);

    consumeMaterials(this.s.inventory.materials, recipe);
    const base = this.data.gearBases.find((b) => b.id === recipe.gearBaseId)!;
    const rarity = rollRarity(this.rng, this.luck('smithing'));
    const gear = makeGear(newId(this.s, 'g'), base, rarity, rollGearAffixes(base, rarity, this.data.affixes, this.rng));
    this.s.inventory.gear.push(gear);

    const notices: Notice[] = [
      { type: 'gearGained', gear: copyGear(gear), pending: false },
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
    const p = this.s.player.stats;
    const b = this.gearBonuses();
    const equippedBase = (slot: GearSlot) => {
      const id = this.s.equipped[slot];
      const gear = id ? this.s.inventory.gear.find((g) => g.id === id) : undefined;
      return gear ? this.data.gearBases.find((x) => x.id === gear.baseId) : undefined;
    };
    const str = p.str + b.allStats;
    const agi = p.agi + b.allStats;
    const vit = p.vit + b.allStats;
    const per = p.per + b.allStats;
    return {
      maxHp: 100 + vit * 10 + b.maxHp,
      attack: 10 + str * 2 + (equippedBase('weapon')?.attack ?? 0),
      defense: (equippedBase('armor')?.defense ?? 0) + b.defense,
      attackSpeed: 1 + b.attackSpeed,
      moveSpeed: 1 + agi * 0.01 + b.moveSpeed,
      critChance: 0.05 + per * 0.005 + b.critChance,
      dodgeCooldownMs: Math.max(400, 1000 - agi * 10),
      lifesteal: b.lifesteal,
      slowOnHit: b.slowOnHit,
      chainHit: b.chainHit,
    };
  }

  // ---- internals ----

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
    const skill = this.s.skills.find((s) => s.name === out.name)!;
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
    const notices = grantXp(this.s.player, 'combat', m.xp);
    const active = this.s.world.activeGate;
    if (active && m.boss) {
      const gate = this.s.world.gates.find((g) => g.id === active.gateId);
      if (gate && gate.rank === m.rank) active.bossKilled = true;
    }
    const luck = this.luck('combat');
    if (m.boss || this.rng.chance(BALANCE.gearDropChance)) {
      const gear = rollGear(newId(this.s, 'g'), this.data.gearBases, rankIndex(m.rank) + 1, luck, this.data.affixes, this.rng);
      notices.push(this.gainGear(gear));
    }
    if (m.boss || this.rng.chance(BALANCE.tomeChance.kill)) {
      const tier: TomeTier = m.boss && this.rng.chance(BALANCE.bossTomeTier2Chance) ? 2 : 1;
      notices.push(this.gainTome(luck, tier));
    }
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
    this.s.world.activeGate = null;
    this.s.world.gates = this.s.world.gates.filter((g) => g.id !== active.gateId);
    if (!keepLoot) return [{ type: 'gateLootLost' }];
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
    const rarity = rollTomeRarity(this.s.loot, luck, this.rng);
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
