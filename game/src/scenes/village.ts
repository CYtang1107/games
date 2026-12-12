// Each canopy stays inside its collision tile, including along the forest boundary.
const fir = [
  '.......kk.......',
  '......khlk......',
  '.....khlmmk.....',
  '....khllmmdk....',
  '...kllmmdmdkk...',
  '....kdhllmdk....',
  '...khlhlmmmdk...',
  '..kllmmlmddmdk..',
  '...kddhlmmdkk...',
  '..khlhllmlmmdk..',
  '.khlmlmmmdmdddk.',
  '.kmmmdmdddkdddk.',
  '..kkdkkbbckkkk..',
  '......kback.....',
  '.....skbackss...',
  '....ssskkksss...',
];
const grove = [
  '.....kkkkk......',
  '...kkhhllmkk....',
  '..khhhllmlmlk...',
  '..klllmmlhhllk..',
  '.khllmddllmmlmk.',
  'khlmlmhlllmmdmk.',
  'kllmmlhllmmddmdk',
  'kmmdmmmlmdmllmdk',
  '.kddlmmddllmmdk.',
  '.kmmdmmmmdmdddk.',
  '..kkdddkdddkkk..',
  '....kkbcbakk....',
  '......kback.....',
  '.....skbackss...',
  '....skabccbkss..',
  '.....sskkksss...',
];

export function paintVillage(ctx: CanvasRenderingContext2D, key: string, x: number): void {
  const box = (dx: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + dx, y, w, h);
  };
  if (['pine', 'oak', 'autumn', 'bush'].includes(key)) {
    const tones = key === 'autumn' ? ['#ffe388','#f39a42','#cb5041','#86344a']
      : key === 'pine' ? ['#a4e697','#59bf83','#27836b','#185357']
      : ['#e0eb84','#99d263','#4eaa59','#257055'];
    const [h,l,m,d] = tones;
    const colors: Record<string,string> = { h:h!, l:l!, m:m!, d:d!, k:'#213846', b:'#844937', a:'#eea15b', c:'#502e35', s:'#357f5d' };
    box(0,0,16,16,'#59af7c');
    const shrub = key === 'bush';
    const rows = key === 'pine' ? fir : grove;
    rows.forEach((row,y) => [...row].forEach((p,i) => {
      if (p !== '.' && (!shrub || y < 12)) box(i,y + (shrub ? 4 : 0),1,1,colors[p]!);
    }));
    if (shrub) for (const [i,y] of [[4,9],[10,7],[9,12]] as const) {
      box(i,y,2,2,'#b33248');
      box(i,y,1,1,'#ffb477');
    }
  }
  if (key === 'roof') {
    box(0,0,16,16,'#492a3b');
    for (let y=0; y<12; y+=4) for (let i=0;i<16;i++) {
      const t = (i+y)%8;
      box(i,y,1,3,t === 0 ? '#80394a' : t < 3 ? '#ed7951' : '#bd4940');
      if (t > 0) box(i,y,1,1,'#ffac68');
    }
    box(0,12,16,1,'#f49955');
    box(0,14,16,1,'#874348');
    box(6,12,4,4,'#562d39');
    box(7,13,2,2,'#ffcb6b');
  }
  if (key === 'house_face') {
    box(0,0,16,16,'#492b36');
    box(0,1,16,2,'#bd6942');
    box(2,4,12,9,'#efb673');
    box(3,4,10,8,'#754039');
    box(4,5,8,6,'#ff9948');
    box(4,5,8,3,'#ffe794');
    box(7,5,2,6,'#8b4936');
    box(4,8,8,1,'#8b4936');
    box(1,12,14,1,'#ffcf85');
    box(0,14,16,1,'#954d3d');
  }
}
