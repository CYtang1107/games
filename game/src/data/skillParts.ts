import type { SkillAction, SkillElement, SkillModifier, TagId } from '../core/types';

export interface TagParts {
  actions: SkillAction[];
  elements: SkillElement[];
  modifiers: SkillModifier[];
}

/** Which skill parts each tag can contribute. */
export const SKILL_PARTS: Record<TagId, TagParts> = {
  stealth: { actions: ['Strike', 'Trap'], elements: ['Shadow'], modifiers: ['Quick', 'Piercing'] },
  aggression: { actions: ['Strike', 'Burst'], elements: ['none'], modifiers: ['Chain'] },
  evasion: { actions: ['Dash'], elements: ['none', 'Shadow'], modifiers: ['Quick'] },
  precision: { actions: ['Strike'], elements: ['none', 'Frost'], modifiers: ['Piercing'] },
  endurance: { actions: ['Aura'], elements: ['Stone'], modifiers: ['Lingering'] },
  patience: { actions: ['Trap', 'Aura'], elements: ['Frost'], modifiers: ['Lingering'] },
  water: { actions: ['Burst', 'Aura'], elements: ['Tide', 'Frost'], modifiers: ['Lingering', 'Chain'] },
  earth: { actions: ['Burst', 'Trap'], elements: ['Stone'], modifiers: ['Piercing'] },
  guard: { actions: ['Strike', 'Aura'], elements: ['Stone', 'none'], modifiers: ['Quick', 'Lingering'] },
};

/** Base power and cooldown for each skill action at skill level 1. */
export const ACTION_STATS: Record<SkillAction, { power: number; cooldownMs: number }> = {
  Strike: { power: 20, cooldownMs: 4000 },
  Dash: { power: 10, cooldownMs: 3000 },
  Burst: { power: 30, cooldownMs: 8000 },
  Aura: { power: 8, cooldownMs: 12000 },
  Trap: { power: 25, cooldownMs: 10000 },
};
