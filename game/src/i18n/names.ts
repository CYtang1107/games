import { getLang, hasKey, t, type Lang } from './index';
import type { MsgKey } from './en';

/**
 * Names from the game data (gear, materials, enchantments, souls, skills) in the player's language.
 * Saves, ids and the rules keep the English name; only text on the screen goes through here.
 */
type Pair = readonly [zh: string, ja: string];

const WHOLE: Record<string, Pair> = {
  // Materials
  'Copper Ore': ['铜矿石', '銅鉱石'], 'Iron Ore': ['铁矿石', '鉄鉱石'], 'Silver Ore': ['银矿石', '銀鉱石'], 'Mythril Ore': ['秘银矿石', 'ミスリル鉱石'],
  Minnow: ['小鱼', '小魚'], Carp: ['鲤鱼', 'コイ'], Trout: ['鳟鱼', 'マス'], 'Silver Carp': ['银鲤', 'ハクレン'], Moonfish: ['月鱼', '月魚'], 'Abyssal Eel': ['深渊鳗', '深淵ウナギ'],
  Arrow: ['箭', '矢'],
  // Boss trophies
  "King's Gel": ['王之凝胶', '王のジェル'], 'Warden Core': ['守卫核心', '守護者の核'], 'Wraith Wick': ['怨灵灯芯', 'レイスの灯芯'], 'Bell Shard': ['巨钟碎片', '鐘の欠片'],
  'Hive Crown': ['蜂巢王冠', 'ハイヴの冠'], 'Eclipse Eye': ['日蚀之眼', '日蝕の眼'], 'Frost Tiara': ['冰霜冠冕', '氷のティアラ'], 'Forge Ember': ['熔炉余烬', '炉の残り火'],
  'Reaper Shard': ['死神碎片', '死神の欠片'], 'Dragon Scale': ['龙之鳞片', '竜の鱗'],
  // Gear with its own name
  'Silver Fishing Rod': ['银钓竿', '銀の釣り竿'],
  'Jade Thunderbow': ['翡翠雷弓', '翡翠の雷弓'], Winterfall: ['凛冬降临', '冬の訪れ'], 'Inferno Blade': ['炼狱之刃', '煉獄の刃'], 'Shadow Mantle': ['暗影披风', '影の外套'], Bloodfang: ['血牙', '血牙'],
  "Climber's Oath": ['攀登者之誓', '登攀者の誓い'],
  // The final boss (core/finale.ts)
  'The First Climber': ['最初的攀登者', '最初の登攀者'],
  // Enchantments
  Keen: ['锋锐', '鋭利'], Swift: ['迅击', '迅速'], Sturdy: ['坚固', '頑丈'], Vigor: ['活力', '活力'], Frostbite: ['霜噬', '凍傷'], Lucky: ['幸运', '幸運'],
  Haste: ['疾行', '疾風'], Vampiric: ['吸血', '吸血'], Angler: ['渔师', '釣り師'], Prospector: ['探矿', '探鉱'], Tempest: ['风暴', '嵐'], Ascendant: ['飞升', '昇華'],
  // Boss souls and fusions
  'Jade Aegis': ['翡翠圣盾', '翡翠の盾'], 'Winter Crown': ['寒冬王冠', '冬の冠'], 'Forge Heart': ['熔炉之心', '炉の心臓'], 'Reaper Echo': ['死神回响', '死神の残響'], 'Dragon Sun': ['龙阳', '竜の太陽'],
  'Glacial Step': ['冰川步', '氷河渡り'], 'Tidal Blade': ['潮汐之刃', '潮の刃'], 'Wraith Rush': ['怨灵突袭', '怨霊突進'], 'Quake Ward': ['震地结界', '地震の結界'], 'Ice Snare': ['寒冰罗网', '氷縛りの罠'],
  // Unique skills
  'Patient Angler': ['耐心渔者', '忍耐の釣り人'], Untouched: ['毫发无伤', '無傷'], 'Deep Vein': ['深层矿脉', '深き鉱脈'], 'Tempered Hand': ['千锤之手', '鍛えた手'], 'Unbroken Chain': ['不断连击', '途切れぬ連撃'],
};

/** Boss sets: the first half of each piece's name. */
const SETS: Record<string, Pair> = {
  'Royal Gel': ['皇家凝胶', '王家のジェル'], 'Warden Stone': ['守卫岩', '守護石'], Lantern: ['灯笼', 'ランタン'], Bellforged: ['钟铸', '鐘鋳'], Hiveguard: ['蜂卫', 'ハイヴ'],
  Eclipse: ['日蚀', '日蝕'], Frostbound: ['霜缚', '霜縛'], Forgefire: ['锻火', '鍛冶火'], Reaper: ['死神', '死神'], Dragonscale: ['龙鳞', '竜鱗'],
};
const METALS: Record<string, Pair> = { Copper: ['铜', '銅'], Iron: ['铁', '鉄'], Mythril: ['秘银', 'ミスリル'] };
const PIECES: Record<string, Pair> = {
  Sword: ['剑', '剣'], Dagger: ['匕首', '短剣'], Axe: ['斧', '斧'], Spear: ['长矛', '槍'], Hammer: ['战锤', '槌'], Bow: ['弓', '弓'],
  Armor: ['护甲', '鎧'], Pickaxe: ['镐', 'ツルハシ'], Helm: ['头盔', '兜'], Mail: ['铠甲', '鎧'], Charm: ['护符', 'お守り'],
};

/** A generated skill is "modifier element action", e.g. "Lingering Tide Aura". */
const MODIFIERS: Record<string, Pair> = { Chain: ['连锁', '連鎖'], Lingering: ['萦绕', '残響'], Piercing: ['穿透', '貫通'], Quick: ['迅捷', '迅速'] };
const ELEMENTS: Record<string, Pair> = { Frost: ['冰霜', '氷'], Stone: ['岩石', '岩'], Tide: ['潮汐', '潮'], Shadow: ['暗影', '影'] };
const ACTIONS: Record<string, Pair> = {
  Strike: ['打击', '一撃'], Dash: ['冲刺', '疾走'], Burst: ['爆发', '炸裂'], Aura: ['光环', 'オーラ'], Trap: ['陷阱', '罠'],
  'Dash Strike': ['突进斩', '突進斬り'], 'Blade Storm': ['剑刃风暴', '剣嵐'], 'Shadow Step': ['影步', '影渡り'], 'Fan of Knives': ['飞刀扇', '扇刃'],
  Whirlwind: ['旋风斩', '旋風'], 'Cleaver Throw': ['飞斧', '斧投げ'], Lance: ['长枪突刺', '槍突き'], Impale: ['贯穿', '串刺し'],
  Quake: ['地震', '地震'], 'Meteor Leap': ['陨星跃击', '隕石落とし'], Volley: ['齐射', '斉射'], 'Rain of Arrows': ['箭雨', '矢の雨'],
};

/** Longest first, so "Dash Strike" is not read as a "Strike" with an unknown word before it. */
const ACTION_NAMES = Object.keys(ACTIONS).sort((a, b) => b.length - a.length);

interface SkillWords { modifier: Pair | null; element: Pair | null; action: Pair }

function skillWords(name: string): SkillWords | null {
  const action = ACTION_NAMES.find((a) => name === a || name.endsWith(` ${a}`));
  if (!action) return null;
  const rest = name.slice(0, -action.length).trim().split(' ').filter(Boolean);
  const modifier = MODIFIERS[rest[0] ?? ''] ?? null;
  if (modifier) rest.shift();
  const element = ELEMENTS[rest[0] ?? ''] ?? null;
  if (element) rest.shift();
  return rest.length === 0 ? { modifier, element, action: ACTIONS[action]! } : null;
}

/** A data name in `lang`. A name it does not know (one the player or Claude gave a skill) comes back unchanged. */
export function nameText(name: string, lang: Lang = getLang()): string {
  if (lang === 'en') return name;
  const i = lang === 'zh' ? 0 : 1;
  const whole = WHOLE[name] ?? SETS[name] ?? ACTIONS[name] ?? ELEMENTS[name];
  if (whole) return whole[i];
  // "Copper Sword +3", "Keen II", "Arrow ×20"
  const tail = /^(.+?)(\s+(?:[+×]\d+|I{1,3}))$/.exec(name);
  if (tail) return nameText(tail[1]!, lang) + tail[2]!;
  const at = name.indexOf(' ');
  const rarity = `rarity.${name.slice(0, at).toLowerCase()}`;
  if (at > 0 && hasKey(rarity)) return t(rarity as MsgKey, {}, lang) + (lang === 'ja' ? ' ' : '') + nameText(name.slice(at + 1), lang);
  const cut = name.lastIndexOf(' ');
  const made = METALS[name.slice(0, cut)] ?? SETS[name.slice(0, cut)];
  const piece = PIECES[name.slice(cut + 1)];
  if (made && piece) return made[i] + (lang === 'ja' ? 'の' : '') + piece[i];
  const skill = skillWords(name);
  if (!skill) return name;
  if (lang === 'zh') return (skill.modifier?.[0] ?? '') + (skill.element?.[0] ?? '') + skill.action[0];
  return (skill.modifier ? skill.modifier[1] + '・' : '') + (skill.element ? skill.element[1] + 'の' : '') + skill.action[1];
}

/** Two or three characters for a hotbar slot in Chinese or Japanese (the skill's action), or null to use the English initials. */
export function shortName(name: string, lang: Lang = getLang()): string | null {
  const shown = nameText(name, lang);
  if (shown === name) return null;
  const word = skillWords(name)?.action[lang === 'zh' ? 0 : 1] ?? shown;
  return [...word].slice(0, /^[ァ-ー]/.test(word) ? 3 : 2).join('');
}
