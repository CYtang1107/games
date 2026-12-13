import { SAVE_KEYS,type SaveStore } from '../core/save';
import { DAY_CLOCK_KEY,GATE_RUN_KEY } from '../game/session';

export const HEROES=[1,2,3] as const;
export type HeroSlot=typeof HEROES[number];
export const SLOT_KEY='ascent.activeHero';
export const LOCAL_SAVED_AT_KEY='ascent.savedAt';
const privateKeys=new Set<string>([...Object.values(SAVE_KEYS),DAY_CLOCK_KEY,GATE_RUN_KEY,LOCAL_SAVED_AT_KEY]);

export function selectedHero(raw:SaveStore):HeroSlot {
  return HEROES.find(id=>String(id)===raw.getItem(SLOT_KEY))??1;
}

// Slot 1 keeps the exact original keys. Save pointers stay logical so the
// alternating-slot recovery code is identical across all three profiles.
export function heroStore(raw:SaveStore,id:HeroSlot):SaveStore {
  if(id===1)return raw;
  const key=(k:string)=>privateKeys.has(k)?'hero'+id+'.'+k:k;
  return {
    getItem:k=>raw.getItem(key(k)),
    setItem:(k,v)=>raw.setItem(key(k),v),
  };
}
