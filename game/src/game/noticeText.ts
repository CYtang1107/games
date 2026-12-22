import type { Notice } from '../core/notices';
import { BALANCE } from '../data/balance';
import { DATA, materialName as dataMaterialName } from '../data';
import { BOSS_SETS, type SetEffect } from '../data/bossSets';
import { hasKey, monsterName, t, type MsgKey } from '../i18n';
import { nameText } from '../i18n/names';
import { translateRefusal } from '../i18n/refusals';

const ROMAN = ['', 'I', 'II', 'III'];

/** A material's name in the current language. */
export const materialName = (id: string): string => nameText(dataMaterialName(id));

/** "Keen II" for a tome or an affix roll. */
export function tomeLabel(t: { affixId: string; tier: number }): string {
  return `${affixName(t.affixId)} ${ROMAN[t.tier] ?? t.tier}`;
}

export function affixName(id: string): string {
  return nameText(DATA.affixes.find((a) => a.id === id)?.name ?? id);
}

/** Effects stored as fractions, shown as percentages. */
const PERCENT_EFFECTS = new Set(['critChance', 'attackSpeed', 'slowOnHit', 'moveSpeed', 'lifesteal']);

/** What an affix does at a tier, in the current language: "crit +6%". */
export function affixEffectText(affixId: string, tier: number): string {
  const def = DATA.affixes.find((a) => a.id === affixId);
  if (!def) return '';
  const raw = def.perTier * tier;
  const v = PERCENT_EFFECTS.has(def.effect) ? Math.round(raw * 100) : Math.round(raw * 100) / 100;
  return t(`fx.${def.effect}` as MsgKey, { v });
}

/** Where a material comes from, in the current language. */
export function materialSource(id: string): string {
  if (DATA.ores.some((o) => o.id === id)) return t('mat.fromMining');
  if (DATA.fish.some((f) => f.id === id)) return t('mat.fromFishing');
  if (DATA.supplies.some((x) => x.id === id)) return t('mat.fromAnvil');
  if (DATA.trophies.some((x) => x.id === id)) return t('mat.fromBoss');
  return '';
}

/** A set bonus in the current language: "heals 8% of damage". */
function setEffectText(e: SetEffect): string {
  if (e.effect === 'bossDamage') return '';
  if (e.effect === 'guardReduction') return t('set.guard', { v: Math.round(e.amount * 100) });
  const v = PERCENT_EFFECTS.has(e.effect) ? Math.round(e.amount * 100) : e.amount;
  return t(`fx.${e.effect}` as MsgKey, { v });
}

/** Tooltip lines for a boss set piece: the set and pieces worn, then each bonus, lit when it applies. */
export function setLines(baseId: string, worn: Record<string, number>): { text: string; on: boolean }[] {
  const base = DATA.gearBases.find((b) => b.id === baseId);
  const set = base?.set ? BOSS_SETS.find((s) => s.id === base.set) : undefined;
  if (!set) return [];
  const n = worn[set.id] ?? 0;
  return [
    { text: t('set.title', { name: nameText(set.name), n }), on: n > 0 },
    { text: t('set.two'), on: n >= 2 },
    { text: t('set.four', { bonus: setEffectText(set.four) }), on: n >= 4 },
  ];
}

/** A weapon kind ("sword") or gear slot ("armor") in the current language. */
export function gearTypeWord(baseId: string): string {
  const base = DATA.gearBases.find((b) => b.id === baseId);
  if (!base) return '';
  return base.weapon ? t(`weapon.${base.weapon}` as MsgKey) : t(`slot.${base.slot}` as MsgKey);
}

/** A rarity word in the current language. */
export const rarityWord = (rarity: string): string => (hasKey(`rarity.${rarity}`) ? t(`rarity.${rarity}` as MsgKey) : rarity);

/** An activity name ("Fishing") in the current language. */
export const activityName = (activity: string): string => (hasKey(`act.${activity}`) ? t(`act.${activity}` as MsgKey) : activity);

/** One System log line for a notice, or null for notices the log skips. */
export function noticeText(n: Notice): string | null {
  switch (n.type) {
    case 'xp': return null;
    case 'levelUp': return t('n.levelUp', { level: n.level, points: BALANCE.statPointsPerLevel });
    case 'masteryUp': return t('n.mastery', { activity: activityName(n.activity), level: n.level });
    case 'trialAvailable': return t('n.trial', { rank: n.rank });
    case 'rankUp': return t('n.rankUp', { rank: n.rank });
    case 'skillUnlocked': return t('n.skillNew', { name: nameText(n.skill.name) });
    case 'skillEmpowered': return t('n.skillEmpowered', { name: nameText(n.skill.name) });
    case 'skillLevelUp': return t('n.skillLevel', { name: nameText(n.skill.name), level: n.skill.level });
    case 'skillNamed': return t('n.skillNamed', { name: nameText(n.skill.name) });
    case 'hint': {
      // Hints are written in English by the rules data; find which one this is and show it translated.
      const i = DATA.uniqueSkills.find((u) => u.id === n.uniqueId)?.hints.indexOf(n.text) ?? -1;
      const key = `hint.${n.uniqueId}.${i}`;
      return i >= 0 && hasKey(key) ? t(key) : n.text;
    }
    case 'gearGained':
      return t(n.pending ? 'n.gearPending' : 'n.gear', { name: nameText(n.gear.name), rarity: rarityWord(n.gear.rarity) });
    case 'tomeGained': return t('n.tome', { tome: tomeLabel(n.tome) });
    case 'materialGained': return t('n.material', { qty: n.qty, name: materialName(n.materialId) });
    case 'gateOpened': return t(n.gate.trial ? 'n.trialGate' : 'n.gate', { rank: n.gate.rank });
    case 'gateLootLost': return t('n.lootLost');
    case 'shadeBound': return t('n.shadeBound', { name: monsterName(n.companion.monsterId, n.name) });
    case 'shadeLost': return t('n.shadeLost');
    case 'codexMilestone': return t('n.codexMilestone', { pct: n.pct, e: n.essence });
    case 'shadeLevelUp': return t('n.shadeLevel', { name: monsterName(n.companion.monsterId, n.name), level: n.companion.level });
    case 'questDone': {
      const name = hasKey(`qn.${n.quest}`) ? t(`qn.${n.quest}` as MsgKey) : n.quest;
      return n.reward > 0 ? t('n.quest', { name, n: n.reward }) : t('n.questFree', { name });
    }
    case 'warning': return translateRefusal(n.message);
  }
}
