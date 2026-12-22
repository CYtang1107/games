import { goal,medals } from '../game/journey';
import type { GameState } from '../core/types';
import type { PanelKit } from './gearTab';
import { loc } from './awakeningPanel';
import { GEMS } from './stone';
import { relics } from '../core/relics';
import { bindings, keyLabel, type Action } from '../game/bindings';

export function objective(id:ReturnType<typeof goal>){
  // The keys as bound now (Settings > Keys), not the defaults.
  const key=(a:Action)=>keyLabel(bindings()[a][0]);
  const [sys,use,hit,roll]=[key('system'),key('interact'),key('attack'),key('roll')];
  switch(id){
    case 'draw':return loc(`${use} at Lucky Draw • free gear`,`到祈愿台按 ${use} 免费抽装备`,`祈願台で ${use} • 無料装備`);
    case 'equip':return loc(`${sys} > Gear • equip a weapon`,`${sys} > 装备 • 穿戴武器`,`${sys} > 装備 • 武器を装備`);
    case 'armor':return loc(`${sys} > Gear • equip armor`,`${sys} > 装备 • 穿戴护甲`,`${sys} > 装備 • 防具を装備`);
    case 'combat':return loc(`${hit} to strike • ${roll} to roll`,`${hit} 攻击 • ${roll} 翻滚`,`${hit} 攻撃 • ${roll} 回避`);
    case 'east':return loc('Take the road east to the Ashen Highlands','沿东边的路前往灰烬高地','東の道から灰の高地へ向かおう');
    case 'coast':return loc('Take the road to the Sunken Coast','沿道路前往沉没海岸','道を進んで沈んだ海岸へ向かおう');
    case 'west':return loc('Rank trial at home • take the road west','晋级试炼在家园 • 沿西边的路回去','昇格試練は故郷で • 西の道を戻ろう');
    case 'finale':return loc('The First Gate is open • north field','第一道传送门已开启 • 北边原野','最初のゲートが開いた • 北の野原');
    case 'finaleHome':return loc('The First Gate is open at home • go back west','家园的第一道传送门已开启 • 往西回去','故郷で最初のゲートが開いた • 西へ戻ろう');
    case 'trial':return loc('Enter the gold rank trial','进入金色晋级试炼','金色の昇格試練に挑もう');
    case 'gate':return loc(`${use} at a gate • hunt guardians`,`到传送门按 ${use} 挑战守护者`,`ゲートで ${use} • 守護者に挑もう`);
    case 'guardian':return loc('Explore • find the guardian','探索地牢 • 寻找守护者','探索して守護者を探そう');
    case 'vault':return loc('Vault open • west of exit','宝库已开启 • 出口西侧','宝物庫解放 • 出口の西');
    case 'choice':return loc('Gold banks loot • purple risks it','金门带走战利品 • 紫门冒险深入','金で帰還 • 紫で戦利品を賭ける');
    case 'bank':return loc('Take the gold portal home','走金色传送门回家','金のゲートで帰還');
    case 'rest':return loc('New gates at dawn • fish or forge','天亮刷新传送门 • 钓鱼或锻造','夜明けまで釣り・鍛冶');
  }
}

export function journal(k:PanelKit,st:Readonly<GameState>){
  const {text,scene,layer}=k;
  const labels=[loc('Hunt','狩猎','討伐'),loc('Parry','弹反','受け流し'),loc('Mine','采矿','採掘'),loc('Fish','钓鱼','釣り'),loc('Forge','锻造','鍛冶'),loc('Skills','技能','スキル'),loc('Souls','灵魂','魂')];
  const list=medals(st);
  const earned=list.filter(([n,max])=>n>=max).length;
  text(222,50,loc('Milestones','里程碑','実績')+'    '+earned+' / '+list.length,'#ffda87',10);
  list.forEach(([n,max],i)=>{
    const y=69+i*14,done=n>=max;
    const color=done?0xffcc75:0x68cabe;
    text(222,y,labels[i]!,done?'#ffda87':'#d9eaf2');
    layer.add(scene.add.rectangle(289,y+5,83,4,0x31435e).setOrigin(0,.5));
    if(n)layer.add(scene.add.rectangle(289,y+5,83*Math.min(n/max,1),4,color).setOrigin(0,.5));
    text(384,y,done?'★ '+max:Math.min(max,n)+' / '+max,done?'#ffda87':'#aeccdf');
  });
  const gate=st.world.activeGate;
  text(222,176,loc('Guardian souls','守护者之魂','守護者の魂'),'#ffda87');
  relics.forEach(([,name],i)=>{
    const x=237+i*41,won=st.souls?.includes(i+1);
    layer.add(scene.add.rectangle(x,204,25,23,0x16263d).setStrokeStyle(1,won?GEMS[i]!:0x41536a));
    if(won)layer.add(scene.add.image(x,204,'warden'+(i+1)));
    else text(x,204,'B'+(i+1),'#8299b2',8).setOrigin(.5);
    if(st.inventory.gear.some(g=>g.name===name))layer.add(scene.add.rectangle(x+11,194,5,5,0xffda87).setAngle(45));
  });
  text(222,224,gate?loc('At risk • gear / tomes','风险中 • 装备 / 书','未確保 • 装備 / 本')+'  '+gate.loot.gear.length+' / '+gate.loot.tomes.length:
    loc('Gold mark = relic owned','金色标记 = 持有专属装备','金の印 = 遺物所持'),'#9ac6cc',8);
}
