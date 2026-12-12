import { isSlider } from '../core/gates/slider';
import { drawSlider } from './sliderPanel';
import { boardSize,flips,solved,solver } from '../core/gates/runeLock';
import { session } from '../game/runtime';
import { sfx } from '../audio/player';
import { GEMS } from './stone';
import { loc } from './awakeningPanel';
import type { PanelKit } from './gearTab';

export function drawRuneLock(k:PanelKit,hint:boolean,setHint:(v:boolean)=>void):void {
  const s=session(), gate=s.core.state.world.activeGate!;
  if(isSlider(gate))return drawSlider(k,hint,setHint);
  const f=gate.floor??1, mask=s.core.runeBoard(), won=solved(gate);
  const size=boardSize(gate),step=size===4?41:54;
  const hintRow=hint?Math.floor(solver(f,size).next[mask]!/size):-1;
  const xAt=(i:number)=>Math.round(126+(i%size-(size-1)/2)*step);
  const yAt=(i:number)=>Math.round(140+(Math.floor(i/size)-(size-1)/2)*step);
  const half=Math.floor(step/2)-4;
  const c=GEMS[f-1]!, ink='#'+c.toString(16);
  const title=loc('Rune chest','符文宝箱','ルーン宝箱');
  const names=[
    loc('Jade Path','翡翠之路','翡翠の道'),loc('Frost Stars','冰霜星辰','氷の星'),
    loc('Forge Cross','熔炉十字','炉の十字'),loc('Shadow Lines','暗影连线','影の線'),
    loc('Solar Crown','太阳王冠','太陽の冠')
  ];
  const rule=[
    loc('Left and right neighbours','左右相邻的宝石','左右の隣の石'),
    loc('Diagonal neighbours','斜角相邻的宝石','斜め隣の石'),
    loc('Up, down, left and right','上下左右相邻的宝石','上下左右の石'),
    size===4?loc('Its whole row and column','整行和整列','同じ行と列の石すべて'):loc('Both full diagonals','两条对角线上的所有宝石','斜めの列すべて'),
    loc('All surrounding gems','周围所有宝石','周囲の石すべて')
  ][f-1]!;
  k.text(30,25,'B'+f+'   /   '+title+'   /   '+names[f-1],ink);
  const g=k.scene.add.graphics();
  k.layer.add(g);
  g.fillStyle(0x091225).fillRect(39,53,174,174);
  g.lineStyle(1,0x476078).strokeRect(39,53,174,174);
  for(const x of [39,213])for(const y of [53,227])g.fillStyle(c).fillRect(x-2,y-2,5,5);
  const preview=k.scene.add.graphics();
  const highlight=(index:number)=>{
    preview.clear();
    if(won || index<0)return;
    const pattern=flips(f,index,size);
    for(let n=0;n<size*size;n++)if(pattern&(1<<n)){
      const x=xAt(n),y=yAt(n);
      preview.lineStyle(1,0xffdc88).strokeRect(x-half-1,y-half-1,2*half+2,2*half+2);
      if(n===index)preview.lineStyle(2,0xffdc88).strokeRect(x-half+2,y-half+2,2*half-4,2*half-4);
    }
  };
  for(let n=0;n<size*size;n++){
    const x=xAt(n),y=yAt(n),lit=!!(mask&(1<<n));
    g.fillStyle(lit?0x264557:0x192841).fillRect(x-half,y-half,2*half,2*half);
    g.lineStyle(1,lit?c:0x445773).strokeRect(x-half+1,y-half+1,2*half-2,2*half-2);
    if(lit)k.layer.add(k.scene.add.image(x,y,'light').setTint(c).setDisplaySize(step-4,step-4).setAlpha(.4));
    const edge=lit?c:0x4d6181;
    g.fillStyle(edge).fillTriangle(x,y-15,x+12,y,x,y+15);
    g.fillStyle(lit?0xdffffc:0x627493).fillTriangle(x,y-15,x-12,y,x,y+15);
    g.fillStyle(lit?0xffffff:0x142139).fillTriangle(x,y-10,x-7,y,x+7,y)
      .fillTriangle(x,y+10,x-7,y,x+7,y);
    if(!won)k.layer.add(k.scene.add.zone(x,y,step-3,step-3).setInteractive({useHandCursor:true})
      .on('pointerover',()=>highlight(n)).on('pointerout',()=>highlight(-1))
      .on('pointerdown',()=>{
        const r=s.run(s.core.turnRune(n));
        if(!r.ok)return;
        s.save();sfx(r.value?'lootRare':'click');
        setHint(false);
      }));
  }
  k.layer.add(preview);
  if(!won && hint){
    const y=yAt(hintRow*size);
    g.lineStyle(2,0xffd68a).strokeRect(41,y-half-2,170,2*half+4);
    g.fillStyle(0xffd68a).fillTriangle(29,y-6,29,y+6,38,y);
  }
  const center=(y:number,msg:string,color:string,size=9)=>{
    const txt=k.text(330,y,msg,color,size).setOrigin(.5);
    if(txt.width>212)txt.setScale(212/txt.width,1);
  };
  k.layer.add(k.scene.add.image(330,79,won?'chest_open':'chest_locked').setScale(2.8));
  center(111,won?loc('Seal broken!','封印解除！','封印解除！'):loc('Light all '+size*size+' gems','点亮全部 '+size*size+' 颗宝石',size*size+'個の石を灯そう'),ink,12);
  if(won){
    center(138,loc('Added to dungeon loot','已放入地牢战利品','ダンジョン戦利品に追加'),'#e3eeff');
    center(187,loc('Exit safely to keep your loot.','安全离开才能保留战利品。','生還して戦利品を持ち帰ろう。'),'#aed2e6');
  }else{
    center(132,loc('Each tap flips that gem plus','点击可切换该宝石和','押した石と次の石が反転'),'#bdd0e4');
    center(146,rule,'#f2f6ff');
    if(hint)center(185,loc('Try a gem in the marked row','试试标记行中的一颗宝石','囲まれた行の石を試そう'),'#ffda96');
    for(const reset of [false,true]){
      const x=reset?382:278;
      const b=k.scene.add.rectangle(x,209,94,23,0x253c56).setStrokeStyle(1,reset?0x6286a4:c)
        .setInteractive({useHandCursor:true}).on('pointerdown',()=>{
          if(reset){s.core.resetRunes();s.save();}
          sfx('click');setHint(!reset && !hint);
        });
      k.layer.add(b);
      k.text(x,209,reset?loc('Reset','重置','リセット'):hint?loc('Hide hint','隐藏提示','ヒントを隠す'):loc('Row hint','行提示','行のヒント'),reset?'#e8f2ff':ink).setOrigin(.5);
    }
  }
  center(166,loc('Silver','白银','銀')+' ×'+(f+2)+'   +   '+loc('Tome','附魔书','魔導書')+(f>=3?' II':' I'),'#ffd888');
}
