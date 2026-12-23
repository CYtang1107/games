import { setCounts } from '../data/bossSets';
import { BALANCE } from '../data/balance';
import { WEAPON_KINDS, type WeaponKind } from '../data/gear';
import { MONSTERS } from '../data/monsters';
import { SKILL_WEAPON } from '../data/skillParts';
import { FUSIONS } from './awakening';
import { DEPTH_BOSS_IDS, bossName } from './bosses';
import { GEAR_SLOTS, RANKS, rankIndex, type GameState, type Rank } from './types';
import { ASH_SHRINES, COAST_SHRINES } from '../world/shrines';
import { codexComplete } from './codex';
import { finaleWon } from './finale';

export interface AchievementText { en: string; zh: string; ja: string }

export interface AchievementDef {
  id: string;
  /** English, like other names in the game. */
  name: string;
  desc: AchievementText;
  /** A key of ICON_ART, drawn as the texture `icon_<icon>`. */
  icon: string;
  /** Shown as "???" until unlocked. */
  hidden?: boolean;
  /** A boss achievement's boss id: its line names the boss in the player's language. */
  boss?: string;
  /**
   * Proven by the state alone (so an older save can earn it on load).
   * Without one, the achievement is a fact: a moment GameCore notices as it happens.
   */
  test?: (s: Readonly<GameState>) => boolean;
}

const count = (s: Readonly<GameState>, key: string): number => s.tally?.[key] ?? 0;
const killed = (s: Readonly<GameState>, bossId: string): boolean => (s.bossRecord?.[bossId]?.kills ?? 0) > 0;

/** Every rank boss up to the rank cap; raising BALANCE.maxRank adds the rest. */
const BOSS_TITLES: Record<string, string> = {
  slime_king: 'Crownbreaker', stone_warden: "Warden's Fall", lantern_wraith: 'Lights Out',
  bell_colossus: 'The Bell Tolls No More', hive_sovereign: "Swarm's End", eclipse_monarch: 'Daybreak',
  frost_queen: "Winter's End", infernal_blacksmith: 'Quenched', shadow_reaper: 'Reaped', golden_dragon: 'Dragonfall',
};
const reachable = (r: Rank): boolean => rankIndex(r) <= rankIndex(BALANCE.maxRank);
const BOSS_ORDER = [
  ...MONSTERS.filter((m) => m.boss && reachable(m.rank)).map((m) => m.id),
  ...DEPTH_BOSS_IDS.slice(1),
];
const depth = (id: string): number => (DEPTH_BOSS_IDS as readonly string[]).indexOf(id) + 1;

/** A boss achievement's line in `lang`, with the boss called `name` (English in the definition, translated in the view). */
function bossDesc(id: string, lang: keyof AchievementText, name: string): string {
  const floor = depth(id);
  const where = floor > 1 ? ` (B${floor})` : '';
  if (lang === 'zh') return `击败${name}${where}。`;
  if (lang === 'ja') return `${name}${where}を倒す。`;
  return id === 'golden_dragon' ? 'Slay the Ancient Golden Dragon on B5.' : `Defeat the ${name}${where}.`;
}

const bossEntry = (id: string): AchievementDef => {
  const name = bossName(id);
  return {
    id: `boss_${id}`, name: BOSS_TITLES[id] ?? name, icon: `trophy_${id}`, boss: id,
    desc: { en: bossDesc(id, 'en', name), zh: bossDesc(id, 'zh', name), ja: bossDesc(id, 'ja', name) },
    test: (s) => killed(s, id),
  };
};

const rankEntry = (r: Rank): AchievementDef => ({
  id: `rank_${r}`, name: `${r}-Rank Hunter`, icon: 'tome_ascendant',
  desc: { en: `Rise to ${r} rank.`, zh: `晋升至 ${r} 级。`, ja: `${r}ランクに昇格する。` },
  test: (s) => rankIndex(s.player.rank) >= rankIndex(r),
});

const WEAPON_TEXT: Record<WeaponKind, [string, string, string]> = {
  sword: ['Sword', '剑', '剣'], dagger: ['Dagger', '匕首', '短剣'], axe: ['Axe', '斧', '斧'],
  spear: ['Spear', '长枪', '槍'], hammer: ['Hammer', '锤', 'ハンマー'], bow: ['Bow', '弓', '弓'],
};
const masteryEntry = (kind: WeaponKind): AchievementDef => {
  const [en, zh, ja] = WEAPON_TEXT[kind];
  return {
    id: `mastery_${kind}`, name: `${en} Master`, icon: `iron_${kind}`,
    desc: {
      en: `Reach the third mastery threshold with the ${en.toLowerCase()}.`,
      zh: `${zh}的熟练度达到第三阶段。`,
      ja: `${ja}の熟練度で第三段階に達する。`,
    },
    test: (s) => (s.behaviour.thresholdsHit[kind] ?? 0) >= 3,
  };
};

const wornSetFull = (s: Readonly<GameState>): boolean => {
  const bases = GEAR_SLOTS.map((slot) => {
    const id = s.equipped[slot];
    return id ? s.inventory.gear.find((g) => g.id === id)?.baseId : undefined;
  });
  return Object.values(setCounts(bases)).some((n) => n >= 4);
};

const ach = (id: string, name: string, icon: string, en: string, zh: string, ja: string,
  test?: AchievementDef['test'], hidden?: boolean): AchievementDef =>
  ({ id, name, icon, desc: { en, zh, ja }, ...(test ? { test } : {}), ...(hidden ? { hidden } : {}) });

/** The full list, in the order the Achievements tab shows it. */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // Combat
  ach('first_blood', 'First Blood', 'copper_sword', 'Defeat your first monster.', '击败第一只怪物。', '初めてモンスターを倒す。', (s) => count(s, 'kills') >= 1),
  ach('centurion', 'Centurion', 'copper_axe', 'Defeat 100 monsters.', '击败 100 只怪物。', 'モンスターを100体倒す。', (s) => count(s, 'kills') >= 100),
  ach('steel_answer', 'Steel Answer', 'tome_sturdy', 'Land a perfect parry.', '完成一次完美格挡。', 'パーフェクトパリィを決める。', (s) => count(s, 'parries') >= 1),
  ach('untouchable', 'Untouchable', 'tome_swift', 'Defeat a boss without taking any damage.', '不受任何伤害击败首领。', 'ノーダメージでボスを倒す。'),
  // Bosses and the depths
  ...BOSS_ORDER.map(bossEntry),
  ach('depths_b5', 'Bottom of the Gate', 'mythril', 'Reach B5, the deepest floor of a gate.', '抵达传送门最深处 B5。', 'ゲートの最深部B5に到達する。',
    (s) => (s.world.activeGate?.floor ?? 1) >= 5 || !!s.souls?.includes(5) || killed(s, 'golden_dragon')),
  ...([[10, 'Spire Climber', 'silver'], [25, 'Cloud Walker', 'mythril'], [50, 'Top of the World', 'tome_ascendant']] as const).map(([n, name, icon]) =>
    ach(`tower_${n}`, name, icon, `Reach floor ${n} of the Ascension Tower.`, `抵达登天之塔第 ${n} 层。`, `昇天の塔の${n}階に到達する。`,
      (s) => (s.towerBest ?? 0) >= n)),
  ach('ten_winters', 'Ten Winters', 'climbers_oath', 'Relieve the First Climber.', '接替最初的攀登者。', '最初の登攀者の任を解く。', (s) => finaleWon(s)),
  ach('weekly_climber', 'Weekly Climber', 'tome_haste', 'Clear floor 10 in a Weekly Climb.', '在每周攀登中通过第 10 层。', 'ウィークリークライムで10階を突破する。',
    (s) => (s.weekly?.best ?? 0) >= 10 || (s.weekly?.paid.includes(10) ?? false)),
  // Rank
  ...RANKS.slice(1).filter(reachable).map(rankEntry),
  // Class paths: rise to B rank on a path (see core/classes.ts).
  ach('path_warden', 'Bulwark', 'stone_warden_armor', 'Reach B rank on the Warden path.', '以守卫者之道晋升至 B 级。', 'ウォーデンの道でBランクに達する。',
    (s) => s.player.calling === 'warden' && rankIndex(s.player.rank) >= rankIndex('B')),
  ach('path_hunter', 'Far Sight', 'iron_bow', 'Reach B rank on the Hunter path.', '以猎手之道晋升至 B 级。', 'ハンターの道でBランクに達する。',
    (s) => s.player.calling === 'hunter' && rankIndex(s.player.rank) >= rankIndex('B')),
  ach('path_arcanist', 'Spellwright', 'tome_tempest', 'Reach B rank on the Arcanist path.', '以秘法师之道晋升至 B 级。', 'アルカニストの道でBランクに達する。',
    (s) => s.player.calling === 'arcanist' && rankIndex(s.player.rank) >= rankIndex('B')),
  // Shades: elites bound into companions (see core/companions.ts).
  ach('arise', 'Arise', 'shadow_reaper_helm', 'Bind your first shade.', '缚下第一个影仆。', '初めて影を縛る。',
    (s) => (s.companions?.length ?? 0) >= 1),
  ach('legion', 'Legion', 'shadow_reaper_armor', 'Have 8 shades at once.', '同时拥有 8 个影仆。', '影を同時に8体従える。',
    (s) => (s.companions?.length ?? 0) >= 8),
  ach('kinship', 'Kinship', 'shadow_reaper_weapon', 'Raise a shade to level 10.', '将一个影仆提升至 10 级。', '影をレベル10まで育てる。',
    (s) => (s.companions ?? []).some((c) => c.level >= 10)),
  // Regions
  ach('wayfarer', 'Wayfarer', 'tome_swift', 'Reach the Ashen Highlands.', '抵达灰烬高地。', '灰の高地にたどり着く。',
    (s) => s.world.visited?.includes('ash') ?? false),
  ach('emberbound', 'Emberbound', 'infernal_blacksmith_charm', 'Attune all three Highland shrines.', '与高地的三座神龛全部共鸣。', '高地の祠3つすべてと共鳴する。',
    (s) => ASH_SHRINES.every((sh) => s.world.shrines.includes(sh.id))),
  ach('tidewalker', 'Tidewalker', 'frost_queen_charm', 'Reach the Sunken Coast.', '抵达沉没海岸。', '沈んだ海岸にたどり着く。',
    (s) => s.world.visited?.includes('coast') ?? false),
  ach('lighthouse_keeper', 'Lighthouse Keeper', 'golden_dragon_helm', 'Attune all three coast shrines.', '与海岸的三座神龛全部共鸣。', '海岸の祠3つすべてと共鳴する。',
    (s) => COAST_SHRINES.every((sh) => s.world.shrines.includes(sh.id))),
  // The Hunter's Codex (see core/codex.ts)
  ach('archivist', 'Archivist', 'tome_prospector', "Find every entry in the Hunter's Codex.", '找到猎人图鉴中的所有条目。', '狩人の図鑑の全項目を発見する。', codexComplete),
  // Skills
  ach('first_skill', 'Awakened', 'tome_tempest', 'Gain your first skill.', '获得第一个技能。', '初めてスキルを得る。', (s) => s.skills.length >= 1),
  ach('signature', 'Signature Move', 'iron_dagger', 'Learn a weapon signature skill.', '习得一个武器招牌技能。', '武器のシグネチャースキルを習得する。',
    (s) => s.skills.some((k) => SKILL_WEAPON[k.action] !== undefined)),
  ach('fusion', 'Fusion', 'tome_frostbite', 'Fuse two skills into one.', '将两个技能融合为一。', '二つのスキルを合成する。',
    (s) => s.skills.some((k) => FUSIONS.some((f) => f.name === k.name))),
  ach('soul_cast', 'Soul Resonance', 'shadow_reaper_charm', 'Cast a boss soul.', '释放一次首领灵魂。', 'ボスの魂を発動する。'),
  // Gear
  ach('legendary', 'Legend in Hand', 'golden_dragon_weapon', 'Own a Legendary item.', '拥有一件传说装备。', 'レジェンダリー装備を手に入れる。',
    (s) => s.inventory.gear.some((g) => g.rarity === 'legendary')),
  ach('full_set', 'Full Regalia', 'stone_warden_armor', 'Wear all four pieces of one boss set.', '穿戴同一首领套装的全部四件。', '同じボスセットの4部位をすべて装備する。', wornSetFull),
  // Crafting, fishing, mining
  ach('first_craft', 'Apprentice Smith', 'copper_armor', 'Craft your first item at the anvil.', '在铁砧打造第一件物品。', '金床で初めてアイテムを作る。', (s) => count(s, 'crafts') >= 1),
  ach('first_fish', 'Hooked', 'carp', 'Catch your first fish.', '钓到第一条鱼。', '初めて魚を釣る。', (s) => count(s, 'fish') >= 1),
  ach('first_ore', 'Strike the Vein', 'iron_pickaxe', 'Mine your first ore.', '开采第一块矿石。', '初めて鉱石を掘る。', (s) => count(s, 'ore') >= 1),
  // Lucky Draw, quests, puzzles, Luck
  ach('draw_legendary', "Fortune's Favourite", 'golden_dragon_charm', 'Draw a Legendary at the Lucky Draw.', '在幸运抽奖中抽到传说装备。', 'ラッキードローでレジェンダリーを引く。'),
  // The first-steps quests (see core/tutorial.ts): a moment, so a migrated save does not earn it for free.
  ach('first_light', 'First Light', 'tome_vigor', 'Finish the first-steps quests.', '完成新手任务。', '最初のクエストをすべて達成する。'),
  ach('quest', 'Odd Jobs', 'copper', 'Claim a reward from the quest board.', '领取任务板的奖励。', 'クエストボードの報酬を受け取る。'),
  ach('runes', 'Runebreaker', 'tome_prospector', 'Open a rune lock.', '解开一道符文锁。', 'ルーンロックを解く。'),
  ach('slider', 'Tile by Tile', 'tome_haste', 'Solve a slider puzzle.', '完成一道滑块谜题。', 'スライドパズルを解く。'),
  ach('lucky_star', 'Lucky Star', 'tome_lucky', 'Put 10 points into Luck.', '在幸运上投入 10 点。', '運に10ポイント振る。', (s) => (s.player.stats.luk ?? 0) >= 10),
  // Weapon masteries
  ...WEAPON_KINDS.map(masteryEntry),
  // Secrets
  ach('close_shave', 'Close Shave', 'tome_vampiric', 'Defeat a boss while at low HP.', '在低生命值时击败首领。', 'HPが少ない状態でボスを倒す。', undefined, true),
  ach('bare_knuckles', 'Bare Knuckles', 'tome_vigor', 'Defeat a boss with no weapon equipped.', '不装备武器击败首领。', '武器なしでボスを倒す。', undefined, true),
  ach('hoarder', "Dragon's Hoard", 'silver', 'Hold 10,000 Essence at once.', '同时持有 10,000 精华。', 'エッセンスを10,000所持する。', (s) => s.loot.essence >= 10000, true),
  ach('both_roads', 'Both Roads', 'eclipse_monarch_charm', 'See both endings of the First Gate.', '见证第一道传送门的两种结局。', '最初のゲートの二つの結末を見る。', (s) => (s.finale?.endings.length ?? 0) >= 2, true),
  ach('patient_angler', 'Still Waters', 'moonfish', 'Wait 45 seconds for a bite, and land the fish.', '等待 45 秒才咬钩，并把鱼钓上来。', '45秒待って食いついた魚を釣り上げる。', undefined, true),
];

export function achievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

/**
 * Records every achievement that is newly true, with its unlock time (epoch ms).
 * `facts` holds the ids of moments noticed as they happened. Returns the new ids, in list order.
 */
export function unlockAchievements(s: GameState, facts: ReadonlySet<string>, now: number): string[] {
  const got = (s.achievements ??= {});
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (got[a.id] !== undefined) continue;
    if (a.test ? a.test(s) : facts.has(a.id)) {
      got[a.id] = now;
      fresh.push(a.id);
    }
  }
  return fresh;
}


export interface AchievementView { id: string; name: string; desc: string; icon: string; at: number | null }

const SECRET: AchievementText = { en: 'Hidden achievement', zh: '隐藏成就', ja: '隠し実績' };

/** Names in the player's language (the i18n layer's `localNames`); without one, the English names. */
export interface LocalNames {
  achievement(id: string, en: string): string;
  monster(id: string, en: string): string;
}
const ENGLISH: LocalNames = { achievement: (_id, en) => en, monster: (_id, en) => en };

/** Every achievement as the list shows it: a hidden one stays "???" until it is unlocked. */
export function achievementView(s: Readonly<GameState>, lang: keyof AchievementText, names: LocalNames = ENGLISH): AchievementView[] {
  return ACHIEVEMENTS.map((a) => {
    const at = s.achievements?.[a.id] ?? null;
    if (a.hidden && at === null) return { id: a.id, name: '???', desc: SECRET[lang], icon: 'unknown', at };
    const desc = a.boss ? bossDesc(a.boss, lang, names.monster(a.boss, bossName(a.boss))) : a.desc[lang];
    return { id: a.id, name: names.achievement(a.id, a.name), desc, icon: a.icon, at };
  });
}
