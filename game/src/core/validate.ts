import type { GameData } from '../data';
import { BALANCE } from '../data/balance';
import { RANKS, TAGS, rankIndex } from './types';

export function validateData(d: GameData): string[] {
  const errors: string[] = [];

  const checkUnique = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`duplicate ${kind} id ${id}`);
      seen.add(id);
    }
  };
  checkUnique('affix', d.affixes.map((a) => a.id));
  checkUnique('gear base', d.gearBases.map((g) => g.id));
  checkUnique('recipe', d.recipes.map((r) => r.id));
  checkUnique('catch', [...d.fish, ...d.ores].map((c) => c.id));
  checkUnique('monster', d.monsters.map((m) => m.id));
  checkUnique('unique skill', d.uniqueSkills.map((u) => u.id));

  const materials = new Set([...d.fish, ...d.ores].map((c) => c.id));
  const bases = new Set(d.gearBases.map((g) => g.id));
  for (const r of d.recipes) {
    if (!bases.has(r.gearBaseId)) errors.push(`recipe ${r.id}: unknown gear base ${r.gearBaseId}`);
    for (const m of Object.keys(r.materials)) {
      if (!materials.has(m)) errors.push(`recipe ${r.id}: unknown material ${m}`);
    }
  }

  if (d.fish.length === 0) errors.push('no fish defined');
  if (d.ores.length === 0) errors.push('no ores defined');
  if (d.affixes.length === 0) errors.push('no affixes defined');

  for (const a of d.affixes) {
    if (a.perTier <= 0) errors.push(`affix ${a.id}: perTier must be positive`);
    if (a.slots.length === 0) errors.push(`affix ${a.id}: no gear slots`);
  }

  for (const rank of RANKS) {
    if (rankIndex(rank) > rankIndex(BALANCE.maxRank)) break;
    if (!d.monsters.some((m) => m.rank === rank && m.boss)) errors.push(`rank ${rank} has no boss`);
    if (!d.monsters.some((m) => m.rank === rank && !m.boss)) errors.push(`rank ${rank} has no normal monsters`);
  }

  for (const tag of TAGS) {
    const p = d.skillParts[tag];
    if (!p || p.actions.length === 0 || p.elements.length === 0 || p.modifiers.length === 0) {
      errors.push(`tag ${tag}: skill parts must list at least one action, element and modifier`);
    }
  }

  return errors;
}

export function assertValidData(d: GameData): void {
  const errors = validateData(d);
  if (errors.length > 0) throw new Error(`Game data is invalid:\n${errors.join('\n')}`);
}
