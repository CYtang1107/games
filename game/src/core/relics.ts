export const relics = [
  ['iron_bow','Jade Thunderbow'],
  ['iron_hammer','Winterfall'],
  ['iron_sword','Inferno Blade'],
  ['iron_armor','Shadow Mantle'],
  ['iron_dagger','Bloodfang'],
] as const;

// One combo step per successful strike, even if it catches several targets.
export class Combo {
  private last=-Infinity;
  private count=0;
  connect(now:number) {
    this.count=now-this.last>1500 ? 1 : this.count%3+1;
    this.last=now;
    return this.count;
  }
}
