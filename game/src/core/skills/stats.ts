import { BALANCE } from '../../data/balance';
import { ACTION_STATS } from '../../data/skillParts';
import type { Skill } from '../types';

export function skillStats(s: Skill): { power: number; cooldownMs: number } {
  const base = ACTION_STATS[s.action];
  const power = Math.round(base.power * (1 + 0.1 * (s.level - 1)));
  let cooldown = base.cooldownMs * Math.max(0.5, 1 - 0.03 * (s.level - 1));
  if (s.modifier === 'Quick') cooldown *= 0.75;
  return { power, cooldownMs: Math.round(cooldown) };
}

export function levelForUses(uses: number): number {
  return Math.min(BALANCE.maxSkillLevel, 1 + Math.floor(uses / BALANCE.skillUsesPerLevel));
}
