import { slide, slideHint, TARGET } from '../core/gates/slider';
import { session } from '../game/runtime';
import { sfx } from '../audio/player';
import { loc } from './awakeningPanel';
import { reducedMotion } from './fx';
import type { PanelKit } from './gearTab';

export function drawSlider(k:PanelKit,hint:boolean,setHint:(v:boolean)=>void):void {
  const s=session(),board=s.core.slideBoard(),gap=board.indexOf('0');
  const won=board===TARGET, suggested=hint?slideHint(board):-1;
  const x=(n:number)=>72+n%3*54, y=(n:number)=>86+Math.floor(n/3)*54;
  let moving=false;
  const frame=k.scene.add.graphics();
  k.layer.add(frame);
  k.text(30,25,'B4   /   '+loc('Shadow Vault   /   Sliding tiles','暗影宝库   /   滑块谜题','影の宝庫   /   スライドパズル'),'#e1baff');
  frame.fillStyle(0x080b1e).fillRect(39,53,174,174).lineStyle(1,0x9b73ba).strokeRect(39,53,174,174);
  for(const a of [39,213])for(const b of [53,227])frame.fillStyle(0xffd489).fillRect(a-2,b-2,5,5);
  frame.lineStyle(1,0x483857).strokeRect(x(gap)-23,y(gap)-23,46,46);
  for(let i=0;i<9;i++){
    if(i===gap)continue;
    const correct=board[i]===TARGET[i],legal=slide(board,i)!==board;
    const color=i===suggested?0xffd36e:correct?0x76ead3:0xc691f0;
    const tile=k.scene.add.container(x(i),y(i));
    const art=k.scene.add.graphics();
    art.fillStyle(0x251834).fillRect(-24,-24,48,49);
    art.fillStyle(correct?0x19494e:0x44325e).fillRect(-23,-23,46,43);
    art.lineStyle(1,color).strokeRect(-23,-23,46,46);
    art.fillStyle(color,.45).fillRect(-22,-22,44,2);
    for(const dx of [-18,16])for(const dy of [-18,15])art.fillStyle(color,.7).fillRect(dx,dy,2,2);
    const digit=k.scene.add.text(0,-2,board[i]!,{...k.style(18),color:correct?'#afffeb':'#fff1cd',fontStyle:'bold'}).setOrigin(.5);
    tile.add([art,digit]);k.layer.add(tile);
    if(won || !legal)continue;
    const dx=(x(gap)-x(i))/54,dy=(y(gap)-y(i))/54;
    art.fillStyle(color).fillTriangle(dx*20,dy*20,dx*15+dy*4,dy*15+dx*4,dx*15-dy*4,dy*15-dx*4);
    if(suggested===i)art.lineStyle(2,color).strokeRect(-21,-21,42,42);
    const zone=k.scene.add.zone(0,0,51,51).setInteractive({useHandCursor:true});
    tile.add(zone);
    zone.on('pointerover',()=>digit.setColor('#ffd379')).on('pointerout',()=>digit.setColor(correct?'#afffeb':'#fff1cd'));
    zone.on('pointerdown',()=>{
      if(moving)return;
      moving=true;
      sfx('click');
      const result=s.core.turnRune(i);
      if(!result.ok){setHint(false);return;}
      s.save();
      const finish=()=>{
        s.run(result);
        if(result.value)sfx('lootRare');
        if(frame.active)setHint(false);
      };
      if(reducedMotion())finish();
      else k.scene.tweens.add({targets:tile,x:x(gap),y:y(gap),duration:125,ease:'Quad.easeOut',onComplete:finish});
    });
  }
  const line=(cy:number,msg:string,color='#cbd5e9',size=9)=>{
    const t=k.text(330,cy,msg,color,size).setOrigin(.5);
    if(t.width>216)t.setScale(216/t.width,1);
  };
  k.layer.add(k.scene.add.image(330,70,won?'chest_open':'chest_locked').setScale(2.4));
  line(96,won?loc('Vault unlocked!','宝库已开启！','宝庫を開けた！'):loc('Arrange tiles 1–8','按 1–8 排列','1〜8を順番に並べよう'),'#e4baff',12);
  if(won){
    line(126,loc('Added to dungeon loot','已放入地牢战利品','ダンジョン戦利品に追加'));
    line(190,loc('Exit safely to keep your loot.','安全离开才能保留战利品。','生還して戦利品を持ち帰ろう。'));
  }else{
    line(115,loc('Tap a tile beside the gap to slide it.','点击空格旁的方块进行滑动。','空白の隣のタイルを押して移動。'));
    line(129,loc('Leave the bottom right empty.','右下角留空。','右下を空けよう。'));
    line(146,loc('Teal tiles are in place.','青色方块已归位。','青緑のタイルは正しい位置。'),'#84e4cd');
    if(hint)line(183,loc('Slide tile ','移动方块 ','移動する数字 ')+board[suggested],'#ffd379');
    for(const reset of [false,true]){
      const cx=reset?382:278;
      const b=k.scene.add.rectangle(cx,209,94,23,0x2b2549).setStrokeStyle(1,0xb793d5)
        .setInteractive({useHandCursor:true}).on('pointerdown',()=>{
          if(moving)return;
          if(reset){s.core.resetRunes();s.save();}
          sfx('click');setHint(!reset&&!hint);
        });
      k.layer.add(b);
      k.text(cx,209,reset?loc('Reset','重置','リセット'):hint?loc('Hide hint','隐藏提示','ヒントを隠す'):loc('Hint','提示','ヒント'),'#f5dfff').setOrigin(.5);
    }
  }
  line(165,loc('Silver ×6   +   Tome II','白银 ×6   +   附魔书 II','銀 ×6   +   魔導書 II'),'#ffdc91');
}
