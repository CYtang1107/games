import { rarityIndex, type Gear } from './types';

export const JOBS = [
  { event:'Kill', target:5, reward:4 },
  { event:'OreMined', target:3, reward:3 },
  { event:'FishCaught', target:2, reward:3 },
  { event:'GateCleared', target:1, reward:8 },
] as const;
export const OFFERS = [
  { id:'copper', qty:3, price:1 },
  { id:'iron', qty:2, price:2 },
  { id:'silver', qty:1, price:2 },
  { id:'minnow', qty:2, price:1 },
  { id:'carp', qty:1, price:1 },
  { id:'trout', qty:1, price:2 },
  { id:'arrow', qty:20, price:-2 },
  { id:'copper', qty:5, price:-3 },
  { id:'iron', qty:3, price:-5 },
  { id:'silver', qty:1, price:-4 },
] as const;
/** A merchant price in a region: buys (negative) cost `factor` of the list price, rounded down but never free. */
export const regionPrice = (price:number, factor:number) => price<0 ? -Math.max(1, Math.floor(-price*factor+1e-9)) : price;
export const MAX_PLUS = 10;
export const upgradeCost = (g:Gear) => (g.plus ?? 0)+1;
export const salvageGear = (g:Gear) => [1,2,4,7,12][rarityIndex(g.rarity)]! + (g.plus ?? 0);
export const bonus = (g?:Gear) => (g?.plus ?? 0)*(g?.slot==='weapon'?2:1);
export const gearTitle = (g:Gear) => g.name+(g.plus ? ' +'+g.plus : '');
