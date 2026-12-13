// Draw each composition at its own aspect ratio. All pixel grids are integral
// before the final nearest-neighbour export to the Steam asset dimensions.
const fs=require('node:fs');
const {PNG}=require('pngjs');
const {spawnSync}=require('node:child_process');
const folder='output/playwright/steam-art';
fs.mkdirSync(folder,{recursive:true});

function draw(kind,width,height){
  const only=kind==='logo',wide=width>height,hero=kind==='hero',small=kind==='small';
  const h=only?21:wide?176:260,w=Math.round(h*width/height);
  const art=new PNG({width:w,height:h});
  let seed=1839;
  const rand=n=>Math.floor(((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)*n);
  const px=(x,y,c)=>{
    x=Math.round(x);y=Math.round(y);
    if(x>=0&&y>=0&&x<w&&y<h)art.data.writeUInt32BE(c*256+255,4*(x+w*y));
  };
  const box=(x,y,a,b,c)=>{for(let i=0;i<a;i++)for(let j=0;j<b;j++)px(x+i,y+j,c);};
  const line=(x,y,u,v,c,r=1)=>{
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
    for(let i=0;i<=n;i++)box(x+(u-x)*i/n,y+(v-y)*i/n,r,r,c);
  };
  function fill(points,c){
    const ys=points.map(p=>p[1]);
    for(let y=Math.min(...ys);y<=Math.max(...ys);y++){
      const cuts=[];
      points.forEach(([x1,y1],i)=>{
        const [x2,y2]=points[(i+1)%points.length];
        if((y1<=y && y2>y)||(y2<=y && y1>y))cuts.push(Math.round(x1+(x2-x1)*(y-y1)/(y2-y1)));
      });
      cuts.sort((a,b)=>a-b);
      for(let i=0;i<cuts.length;i+=2)box(cuts[i],y,cuts[i+1]-cuts[i]+1,1,c);
    }
  }
  function blend(a,b,t){
    return [16,8,0].reduce((n,i)=>n+Math.round(((a>>i)&255)*(1-t)+((b>>i)&255)*t)*(1<<i),0);
  }
  const star=(x,y,r,c)=>{line(x-r,y,x+r,y,c);line(x,y-r-1,x,y+r+1,c);if(r>=3)box(x-1,y-1,3,3,c);};
  const cx=Math.floor(w*(hero?.65:wide?.754:.5)),cy=wide?77:149;
  const black=0x0b0b20,light=0xadffe2,teal=0x35dfc6,gold=0xffbc56;
  if(!only){
    const sky=[0x090f28,0x162344,0x35315f,0x834671,0xf27a61,0xffc46b];
    for(let y=0;y<h;y++){
      const v=Math.min(4.99,Math.max(0,(y-cy+84)/24));
      const i=Math.floor(v);
      box(0,y,w,1,blend(sky[i],sky[i+1],Math.floor((v-i)*5)/5));
    }
    for(let i=0;i<w*.56;i++){
      const x=rand(w),y=rand(cy);
      if(i%21===0)star(x,y,1,0xffebae);else px(x,y,0x8797ba);
    }
    for(let i=0;i<90;i++){
      const x=rand(w),y=cy-26+rand(57);
      box(x,y,rand(55),1,blend(0x83587d,0xffb570,(y-cy+26)/58));
    }
    for(let i=0;i<3;i++){
      for(let x=0;x<w;x++){
        const slope=18*Math.sin(x/24+i*4)+9*Math.cos(x/11+i);
        const y=cy+29+i*15+Math.round(slope)-rand(3);
        box(x,y,1,h-y,[0x643356,0x312442,0x161731][i]);
      }
    }
    // Stone towers silhouetted against the valley.
    for(let i=0;i<18;i++){
      const x=rand(w),y=cy-18+rand(62),size=4+rand(10);
      box(x,y,size,70,0x211931);
      box(x-1,y,size+2,2,0x100f29);
      for(let j=0;j<size;j+=3)box(x+j,y-2,2,2,0x16152b);
      for(let j=0;j<5;j++)box(x+2,y+5+7*j,1,3,rand(3)?0xfb9360:0x45264a);
    }
    // Inner light and double ring behind the guardian.
    for(let y=-69;y<=69;y++)for(let x=-69;x<=69;x++){
      const d=Math.hypot(x,y),a=Math.atan2(y,x);
      if(d>68)continue;
      let c=blend(0x0c1b32,0x1fd4c4,Math.pow(d/68,3));
      if(d>65)c=0x101730;
      else if(d>63)c=light;
      else if(d>58)c=Math.cos(24*a)>.88?0xffc777:0x18546b;
      else if(d>57)c=teal;
      else if(d>53 && Math.cos(32*a)>.85)c=light;
      px(cx+x,cy+y,c);
    }
    for(let i=0;i<12;i++){
      const a=Math.PI*i/6,x=cx+Math.round(65*Math.cos(a)),y=cy+Math.round(65*Math.sin(a));
      for(let j=-4;j<=4;j++)box(x-4+Math.abs(j),y+j,9-2*Math.abs(j),1,black);
      star(x,y,2,light);
    }
    // Mirrored stone plates. The eye slits and gold crest stay legible at small size.
    for(const side of [-1,1]){
      const poly=(c,...pts)=>fill(pts.map(([x,y])=>[cx+x*side,cy+y]),c);
      const ray=(c,x,y,u,v,r=1)=>line(cx+x*side,cy+y,cx+u*side,cy+v,c,r);
      poly(black,[0,-28],[25,-30],[30,-10],[46,-21],[61,-8],[78,38],[63,62],[0,62]);
      poly(0x113847,[0,-14],[19,-14],[40,6],[26,38],[0,44]);
      for(let i=0;i<3;i++){
        const y=i*12;
        poly(0x146666,[3,y+9],[27,y],[24,y+8],[3,y+16]);
        ray(teal,5,y+10,23,y+3);
      }
      poly(0x165567,[31,-9],[47,-18],[62,3],[50,19],[35,15]);
      poly(0x25988b,[31,-9],[47,-18],[54,-6],[39,4]);
      poly(0x093042,[39,7],[54,-4],[47,15]);
      ray(light,32,-10,47,-18,2);
      ray(teal,47,-18,57,-5);
      poly(0x16435a,[42,23],[62,10],[76,28],[66,46],[40,51]);
      poly(0x28807d,[43,23],[62,10],[57,26],[41,33]);
      ray(light,44,22,62,10);
      ray(teal,56,28,70,23,2);
      poly(black,[0,-35],[13,-30],[27,-50],[29,-18],[34,-8],[23,10],[0,21]);
      poly(0x16546a,[0,-29],[14,-25],[26,-44],[24,-21],[29,-12],[0,-6]);
      poly(0x229786,[0,-26],[12,-22],[25,-41],[20,-19],[0,-11]);
      poly(teal,[0,-25],[13,-21],[24,-37],[18,-18],[0,-14]);
      ray(light,14,-25,26,-44,2);
      ray(light,0,-29,13,-25);
      poly(0x225566,[2,-3],[27,-10],[19,7],[0,15]);
      poly(0x117770,[5,6],[22,0],[15,7],[3,12]);
      ray(teal,6,9,18,4);
      poly(0xe76334,[4,-9],[23,-16],[19,-7],[6,-3]);
      ray(0xffef83,6,-8,20,-13,2);
      ray(0xfffbd6,7,-7,13,-9);
      poly(black,[0,-49],[12,-23],[0,-9]);
      poly(side>0?0xdd6024:gold,[0,-45],[8,-23],[0,-14]);
      ray(0xffef9c,0,-44,7,-24);
    }
    star(cx,cy-27,3,0xfff7ae);
    // Runic inlays and a reflected rim on the shoulder plates.
    for(const sign of [-1,1]){
      for(let i=0;i<3;i++){
        const x=cx+sign*(44+5*i),y=cy-9+5*i;
        line(x,y,x-sign*4,y+5,i===0?light:teal);
      }
      for(let i=0;i<4;i++){
        const x=cx+sign*(25+2*i),y=cy+14+4*i;
        line(x,y,x+sign*5,y-3,0x16666c);
      }
    }
    box(0,cy+61,w,h-cy-61,black);
    // Stairs converge toward the figure at the gate.
    for(let i=0;cy+49+i*4<h;i++){
      const y=cy+49+i*4,a=15+5*i;
      box(cx-a,y,2*a,5,blend(0x13132a,black,Math.min(1,i/15)));
      box(cx-a,y,2*a,1,blend(i%2?0x854055:0x533054,black,Math.min(1,i/17)));
      box(cx-a,y,4,1,gold);box(cx+a-4,y,4,1,gold);
    }
    for(let x=0;x<w;x++){
      const y=Math.round(cy+67-Math.min(47,Math.abs(x-cx)*.34)+Math.sin(x*.21)*3)-rand(4);
      if(Math.abs(x-cx)>53)box(x,y,1,h-y,black);
      if(Math.abs(x-cx)>26 && Math.abs(x-cx)<54)px(x,cy+60-rand(2),black);
    }
    for(let i=0;i<w*.5;i++){
      const x=rand(w),y=cy+rand(92);
      if(Math.abs(x-cx)>26)box(x,y,1,1+rand(3),rand(2)?0xff8547:0xffce70);
    }
    // Backlit traveller, cloak and scarf.
    const foot=cy+60;
    const cloak=(c,...pts)=>fill(pts.map(([x,y])=>[cx+x,foot+y]),c);
    box(cx-8,foot-11,6,13,black);box(cx+3,foot-11,6,13,black);
    cloak(black,[-15,-4],[-7,-26],[0,-30],[8,-26],[14,-5],[6,-1]);
    cloak(0xb03239,[-14,-5],[-6,-23],[0,-28],[5,-24],[9,-7],[0,-3]);
    cloak(0xf05733,[-14,-5],[-7,-22],[-3,-20],[-8,-8]);
    cloak(0x6d2238,[-7,-5],[0,-22],[7,-8]);
    cloak(gold,[-10,-23],[-8,-35],[-2,-40],[5,-38],[10,-32],[9,-23]);
    cloak(black,[-10,-22],[-7,-33],[-2,-38],[5,-36],[9,-30],[9,-21]);
    cloak(0x42223a,[-5,-37],[5,-35],[6,-30],[1,-29],[-6,-26]);
    cloak(0xf73b2f,[-5,-24],[-20,-31],[-34,-28],[-49,-36],[-42,-26],[-27,-22],[-17,-25],[-8,-19]);
    line(cx-41,foot-30,cx-31,foot-27,0xff9960,2);
    box(cx-9,foot-23,18,4,0xfe6730);box(cx-8,foot-23,16,1,0xffcc5b);
    line(cx+11,foot-13,cx+30,foot-33,0x45dfdd,3);
    line(cx+12,foot-13,cx+32,foot-35,0xe6fff4);
    line(cx+9,foot-18,cx+17,foot-10,gold,2);
    star(cx+31,foot-34,2,0xfffbca);
  }
  if(!hero){
    // Original block lettering with a stepped bronze edge.
    const glyphs=[
      ['...#...','..###..','..###..','.##.##.','.##.##.','#######','##...##','##...##','##...##'],
      ['.######','#######','##.....','##.....','.#####.','.....##','.....##','#######','######.'],
      ['.######','#######','##.....','##.....','##.....','##.....','##.....','#######','.######'],
      ['#######','#######','##.....','##.....','######.','##.....','##.....','#######','#######'],
      ['##...##','###..##','###..##','####.##','##.#.##','##.####','##..###','##..###','##...##'],
      ['#######','#######','..###..','..###..','..###..','..###..','..###..','..###..','..###..']
    ];
    const sc=only?1:Math.floor((wide?w*.53:w*.94)/47);
    const x0=only?5:Math.floor((wide?w*.302:w*.5)-23.5*sc);
    const y0=only?5:wide?Math.floor(h*.49-4.5*sc):Math.floor(42-4.5*sc);
    const mid=x0+Math.floor(23.5*sc);
    if(!only){
      for(let y=-6*sc;y<=15*sc;y++)for(let x=-28*sc;x<=28*sc;x++){
        const falloff=Math.hypot(Math.max(0,Math.abs(x/sc)-15)/13,(y/sc-4.5)/10.4);
        const opacity=.88*Math.max(0,1-falloff**3);
        const j=((y+y0)*w+x+mid)*4;
        if(j>=0 && j<art.data.length)px(mid+x,y+y0,blend(art.data.readUInt32BE(j)>>>8,black,opacity));
      }
      for(const z of [-1,1]){
        const y=y0+(z<0?-3:13)*sc;
        for(const side of [-1,1]){
          const x=mid+side*sc*3;
          line(x,y,mid+side*sc*21,y,0xe69143);
          line(x,y+z,mid+side*sc*13,y+z,0xffdb79);
          for(let i=0;i<3;i++)box(mid+side*sc*(5+i*2),y-1,2,3,0xf8b243);
        }
        star(mid,y,sc+1,0xffd575);
        px(mid,y,0xffffd2);
      }
    }
    for(let pass=0;pass<3;pass++){
      glyphs.forEach((rows,g)=>rows.forEach((row,j)=>[...row].forEach((v,i)=>{
        if(v!=='#')return;
        const x=x0+(8*g+i)*sc,y=y0+j*sc;
        if(!pass)box(x-1,y-1,sc+2,sc+sc+2,black);
        else if(pass===1)box(x,y+sc,sc,sc,0x983727);
        else for(let k=0;k<sc;k++){
          const col=(j===0||(!k&&rows[j-1]?.[i]!== '#'))?0xfff8ce:
            [0xfff7ca,0xffeeaa,0xffe088,0xffda77,0xffcb54,0xffaf40,0xff9c32,0xffb53d,0xffdc69][j];
          box(x,y+k,sc,1,col);
        }
      })));
    }
  }
  const png=new PNG({width,height});
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const offset=4*(Math.floor(y*h/height)*w+Math.floor(x*w/width));
    png.data.writeUInt32BE(art.data.readUInt32BE(offset),4*(y*width+x));
  }
  return PNG.sync.write(png);
}
for(const [kind,width,height] of [
  ['main',1232,706],['header',920,430],['small',462,174],['vertical',748,896],
  ['library',600,900],['hero',3840,1240],['logo',1280,472]
]){
  fs.writeFileSync(folder+'/'+kind+'.png',draw(kind,width,height));
}
fs.copyFileSync(folder+'/header.png',folder+'/library-header.png');
fs.copyFileSync('public/ascent.png',folder+'/shortcut.png');
const app=spawnSync('ffmpeg',['-v','error','-y','-i','public/ascent.png','-vf','scale=184:184:flags=neighbor','-q:v','1',folder+'/community.jpg'],{stdio:'inherit'});
if(app.status!==0)throw Error('FFmpeg required for community icon');
