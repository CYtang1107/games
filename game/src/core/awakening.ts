import type { Skill, SkillAction, SkillElement, SkillModifier } from './types';
import { Rng } from './rng';

export const SOUL_NAMES = ['Jade Aegis','Winter Crown','Forge Heart','Reaper Echo','Dragon Sun'];
export const SOUL_CD = 30000;
export type Encounter = 'spring' | 'altar' | 'vein';
export function encounter(seed:number):Encounter {
  return new Rng(seed ^ 0x51b34).pick(['spring','altar','vein'] as const);
}

interface Fusion {
  name:string;
  action:SkillAction;
  extra:SkillAction;
  element:SkillElement;
  modifier:SkillModifier;
}

// The second effect fires from the end position of the first one.
export const FUSIONS: Fusion[] = [
  {name:'Glacial Step',action:'Dash',extra:'Burst',element:'Frost',modifier:'Quick'},
  {name:'Tidal Blade',action:'Strike',extra:'Burst',element:'Tide',modifier:'Chain'},
  {name:'Wraith Rush',action:'Dash',extra:'Strike',element:'Shadow',modifier:'Piercing'},
  {name:'Quake Ward',action:'Aura',extra:'Burst',element:'Stone',modifier:'Quick'},
  {name:'Ice Snare',action:'Trap',extra:'Strike',element:'Frost',modifier:'Piercing'},
];
export function eligible(skills:readonly Skill[],recipe:Fusion):boolean {
  return [recipe.action,recipe.extra].every(a=>skills.some(sk=>sk.action===a))
    && !skills.some(sk=>sk.name===recipe.name);
}
