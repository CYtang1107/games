import type { Notice } from '../core/notices';
import { BALANCE } from '../data/balance';
import { DATA } from '../data';

const ROMAN = ['', 'I', 'II', 'III'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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

/** One System log line for a notice, or null for notices the log skips. */
export function noticeText(n: Notice): string | null {
  switch (n.type) {
    case 'xp': return null;
    case 'levelUp': return `Level up! You are level ${n.level}. +${BALANCE.statPointsPerLevel} stat points.`;
    case 'masteryUp': return `${cap(n.activity)} mastery ${n.level}.`;
    case 'trialAvailable': return `A rank ${n.rank} trial gate is waiting for you.`;
    case 'rankUp': return `Rank up! You are now rank ${n.rank}.`;
    case 'skillUnlocked': return `New skill: ${n.skill.name}.`;
    case 'skillEmpowered': return `${n.skill.name} grew stronger.`;
    case 'skillLevelUp': return `${n.skill.name} reached level ${n.skill.level}.`;
    case 'hint': return n.text;
    case 'gearGained':
      return `Got ${n.gear.name} (${n.gear.rarity}).${n.pending ? ' Leave the gate safely to keep it.' : ''}`;
    case 'tomeGained': return `Got a tome: ${tomeLabel(n.tome)}.`;
    case 'materialGained': return `+${n.qty} ${materialName(n.materialId)}`;
    case 'gateOpened': return `A rank ${n.gate.rank} ${n.gate.trial ? 'trial ' : ''}gate opened.`;
    case 'gateLootLost': return "You fell. The gate's loot is lost.";
    case 'warning': return n.message;
  }
}
