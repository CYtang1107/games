import type { SkillAction, SkillElement, SkillModifier, TagId } from '../core/types';
import type { WeaponKind } from './gear';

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
  sword: { actions: ['Dash Strike', 'Blade Storm'], elements: ['none', 'Frost'], modifiers: ['Quick', 'Chain'] },
  dagger: { actions: ['Shadow Step', 'Fan of Knives'], elements: ['Shadow', 'none'], modifiers: ['Quick', 'Piercing'] },
  axe: { actions: ['Whirlwind', 'Cleaver Throw'], elements: ['Stone', 'none'], modifiers: ['Chain', 'Lingering'] },
  spear: { actions: ['Lance', 'Impale'], elements: ['none', 'Frost'], modifiers: ['Piercing'] },
  hammer: { actions: ['Quake', 'Meteor Leap'], elements: ['Stone'], modifiers: ['Lingering', 'Chain'] },
  bow: { actions: ['Volley', 'Rain of Arrows'], elements: ['Tide', 'none'], modifiers: ['Piercing', 'Quick'] },
};

/** The weapon kind each signature move belongs to. Cast with that weapon equipped, it hits 30% harder. */
export const SKILL_WEAPON: Partial<Record<SkillAction, WeaponKind>> = {
  'Dash Strike': 'sword', 'Blade Storm': 'sword',
  'Shadow Step': 'dagger', 'Fan of Knives': 'dagger',
  Whirlwind: 'axe', 'Cleaver Throw': 'axe',
  Lance: 'spear', Impale: 'spear',
  Quake: 'hammer', 'Meteor Leap': 'hammer',
  Volley: 'bow', 'Rain of Arrows': 'bow',
};

/** Base power and cooldown for each skill action at skill level 1. */
export const ACTION_STATS: Record<SkillAction, { power: number; cooldownMs: number }> = {
  Strike: { power: 20, cooldownMs: 4000 },
  Dash: { power: 10, cooldownMs: 3000 },
  Burst: { power: 30, cooldownMs: 8000 },
  Aura: { power: 8, cooldownMs: 12000 },
  Trap: { power: 25, cooldownMs: 10000 },
  'Dash Strike': { power: 24, cooldownMs: 5000 },
  'Blade Storm': { power: 22, cooldownMs: 7000 },
  'Shadow Step': { power: 18, cooldownMs: 6000 },
  'Fan of Knives': { power: 14, cooldownMs: 7000 },
  Whirlwind: { power: 10, cooldownMs: 10000 },
  'Cleaver Throw': { power: 22, cooldownMs: 6000 },
  Lance: { power: 28, cooldownMs: 6000 },
  Impale: { power: 30, cooldownMs: 7000 },
  Quake: { power: 24, cooldownMs: 9000 },
  'Meteor Leap': { power: 34, cooldownMs: 9000 },
  Volley: { power: 14, cooldownMs: 6000 },
  'Rain of Arrows': { power: 9, cooldownMs: 10000 },
};
