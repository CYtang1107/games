import type { TagParts } from '../../data/skillParts';
import type { Rng } from '../rng';
import { TAGS, type Skill, type SkillAction, type SkillElement, type SkillModifier, type TagId } from '../types';

export interface SkillRecipe {
  action: SkillAction;
  element: SkillElement;
  modifier: SkillModifier;
}

/**
 * For 'empower', the caller adds BALANCE.skillUsesPerLevel uses to the owned skill
 * with that name and recomputes its level.
 */
export type GenerateOutcome =
  | { kind: 'new'; name: string; recipe: SkillRecipe }
  | { kind: 'empower'; name: string };

export function rankTags(tags: Record<TagId, number>): TagId[] {
  return [...TAGS].sort((a, b) => tags[b] - tags[a] || TAGS.indexOf(a) - TAGS.indexOf(b));
}

export function skillName(r: { action: SkillAction; element: SkillElement; modifier: SkillModifier | null }): string {
  return [r.modifier, r.element === 'none' ? null : r.element, r.action].filter(Boolean).join(' ');
}

/**
 * The built-in name of a generated skill's recipe, which stays its identity even after Claude renames it.
 * Null for unique skills: their recipes never count as owned generated ones.
 */
export function recipeName(s: Skill): string | null {
  return s.source === 'generated' ? skillName(s) : null;
}

/** Every combination: action from `source`, element from the strongest other tag, modifier from the next. */
export function candidateSkills(
  source: TagId,
  tags: Record<TagId, number>,
  parts: Record<TagId, TagParts>,
): SkillRecipe[] {
  const [second, third] = rankTags(tags).filter((t) => t !== source) as [TagId, TagId];
  const out: SkillRecipe[] = [];
  for (const action of parts[source].actions) {
    for (const element of parts[second].elements) {
      for (const modifier of parts[third].modifiers) out.push({ action, element, modifier });
    }
  }
  return out;
}

export function generateSkill(
  source: TagId,
  tags: Record<TagId, number>,
  owned: readonly Skill[],
  parts: Record<TagId, TagParts>,
  rng: Rng,
): GenerateOutcome {
  const candidates = candidateSkills(source, tags, parts);
  const ownedNames = new Set(owned.map(recipeName));
  const fresh = candidates.filter((c) => !ownedNames.has(skillName(c)));
  if (fresh.length > 0) {
    const recipe = rng.pick(fresh);
    return { kind: 'new', name: skillName(recipe), recipe };
  }
  return { kind: 'empower', name: skillName(candidates[0]!) };
}
