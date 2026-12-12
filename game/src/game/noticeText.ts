import type { Notice } from '../core/notices';
import { BALANCE } from '../data/balance';
import { DATA } from '../data';
import { hasKey, t, type MsgKey } from '../i18n';
import { translateRefusal } from '../i18n/refusals';

const ROMAN = ['', 'I', 'II', 'III'];

export function materialName(id: string): string {
  return [...DATA.fish, ...DATA.ores].find((c) => c.id === id)?.name ?? id;
}

/** "Keen II" for a tome or an affix roll. */
export function tomeLabel(t: { affixId: string; tier: number }): string {
  return `${affixName(t.affixId)} ${ROMAN[t.tier] ?? t.tier}`;
}

export function affixName(id: string): string {
  return DATA.affixes.find((a) => a.id === id)?.name ?? id;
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
    case 'skillUnlocked': return t('n.skillNew', { name: n.skill.name });
    case 'skillEmpowered': return t('n.skillEmpowered', { name: n.skill.name });
    case 'skillLevelUp': return t('n.skillLevel', { name: n.skill.name, level: n.skill.level });
    case 'hint': {
      // Hints are written in English by the rules data; find which one this is and show it translated.
      const i = DATA.uniqueSkills.find((u) => u.id === n.uniqueId)?.hints.indexOf(n.text) ?? -1;
      const key = `hint.${n.uniqueId}.${i}`;
      return i >= 0 && hasKey(key) ? t(key) : n.text;
    }
    case 'gearGained':
      return t(n.pending ? 'n.gearPending' : 'n.gear', { name: n.gear.name, rarity: rarityWord(n.gear.rarity) });
    case 'tomeGained': return t('n.tome', { tome: tomeLabel(n.tome) });
    case 'materialGained': return t('n.material', { qty: n.qty, name: materialName(n.materialId) });
    case 'gateOpened': return t(n.gate.trial ? 'n.trialGate' : 'n.gate', { rank: n.gate.rank });
    case 'gateLootLost': return t('n.lootLost');
    case 'warning': return translateRefusal(n.message);
  }
}
