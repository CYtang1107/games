import { nameText } from '../i18n/names';
import { promptKey } from './quests';
import { eligible, FUSIONS, SOUL_NAMES } from '../core/awakening';
import { getLang } from '../i18n';
import { session } from '../game/runtime';
import { GEMS } from './stone';
import type { PanelKit } from './gearTab';
import { sfx } from '../audio/player';

export const loc=(en:string,zh:string,ja:string)=>({en,zh,ja})[getLang()];
export function awakeningPanel(k:PanelKit, fusion:boolean):void {
  const s=session(), core=s.core, st=core.state;
  const descriptions=[
    loc('Block all damage for 4s','免疫伤害 4 秒','4秒間無敵'),
    loc('Chill nearby foes for 5s','周围敌人减速 5 秒','周囲の敵を5秒減速'),
    loc('Blast nearby foes for 4× ATK','范围爆炸，攻击力 ×4','周囲に攻撃力×4'),
    loc('Drain life from up to 3 foes','吸取最多3个敌人的生命','最大3体から体力吸収'),
    loc('Solar flare • 6× ATK + 2s shield','烈日爆发，攻击力 ×6，护盾 2 秒','攻撃力×6と2秒間の無敵')
  ];
  const names=fusion?FUSIONS.map(r=>r.name):SOUL_NAMES;
  k.text(32,44,fusion?loc('Know both skills to fuse. You keep the originals.','学会两种技能即可融合，保留原技能。','両方のスキルを覚えると合成可能。元のスキルも残ります。'):
    loc(`Defeat each boss to unlock its soul. Press ${promptKey('soul')} to cast.`,`击败首领解锁灵魂，按 ${promptKey('soul')} 释放。`,`ボスを倒して魂を解放。${promptKey('soul')}で発動。`),'#ffdb97');
  names.forEach((name,i)=>{
    const n=i+1,c=GEMS[i]!,col='#'+c.toString(16);
    const recipe=FUSIONS[i]!;
    const selected=fusion?st.skills.some(sk=>sk.name===name):st.equippedSoul===n;
    const ready=fusion?eligible(st.skills,recipe):st.souls?.includes(n);
    const y=60+i*32;
    const bg=k.scene.add.rectangle(240,y+14,416,29,selected?0x223f51:0x182a42).setStrokeStyle(1,selected?c:0x30475e);
    k.layer.add(bg);
    if(fusion){
      const rune=k.scene.add.graphics().setPosition(49,y+14).setAlpha(selected||ready?1:.55);
      rune.lineStyle(1,c).strokeCircle(0,0,11).fillStyle(c,.2).fillCircle(0,0,10);
      for(let j=0;j<n+2;j++){
        const a=j*2*Math.PI/(n+2);
        rune.lineStyle(2,c).lineBetween(0,0,Math.cos(a)*8,Math.sin(a)*8);
        rune.fillStyle(0xfff5cf).fillRect(Math.cos(a)*8-1,Math.sin(a)*8-1,2,2);
      }
      rune.fillRect(-2,-2,4,4);
      k.layer.add(rune);
    }else k.layer.add(k.scene.add.image(49,y+14,'warden'+n).setScale(1.45).setAlpha(selected||ready?1:.4));
    if(!fusion)k.layer.add(k.scene.add.image(49,y+14,'light').setDisplaySize(38,38).setTint(c).setAlpha(ready?.25:.06));
    k.text(68,y+4,(fusion?'':'B'+n+'  ')+nameText(name),col);
    const parts=[recipe.action,recipe.extra];
    const desc=fusion?parts.map(a=>(st.skills.some(sk=>sk.action===a)?'+ ':'- ')+nameText(a)).join('    ')+'    /    '+nameText(recipe.element):descriptions[i]!;
    k.text(68,y+16,desc,'#bcd0de');
    const action=selected?(fusion?loc('Learned','已学会','習得済'):loc('Equipped','已装备','装備中')):
      ready?(fusion?loc('Fuse','融合','合成'):loc('Equip','装备','装備')):loc('Locked','未解锁','未解放');
    k.text(397,y+14,action,selected?col:ready?'#ffdf93':'#8b9ab0').setOrigin(.5);
    if(ready && !selected){
      bg.setInteractive({useHandCursor:true}).on('pointerover',()=>bg.setFillStyle(0x305270))
        .on('pointerout',()=>bg.setFillStyle(0x182a42)).on('pointerdown',()=>{
          if(fusion)s.run(core.fuse(i));else core.equipSoul(n);
          sfx('attune');s.save();k.redraw();
        });
    }
  });
  k.text(32,228,fusion?loc('Assign in Status. + known   - missing','在状态中设置快捷键。+ 已学会   - 未学会','ステータスで設定。+ 習得済   - 未習得'):
    loc(`Shared cooldown 30s  /  ${promptKey('soul')} or its slot casts`,`共享冷却 30 秒，按 ${promptKey('soul')} 或点击其栏位释放`,`共通の再使用時間30秒。${promptKey('soul')}か枠をタップで発動`),'#87d6ca');
}
