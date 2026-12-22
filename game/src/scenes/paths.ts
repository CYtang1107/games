import { lastInput } from '../game/inputMode';
import {PATHS,RECOVERY,type GatePath} from '../core/types';
import {session,playScene} from '../game/runtime';
import {loc} from './awakeningPanel';
import type {PanelKit} from './gearTab';
import {bindings,keyLabel} from '../game/bindings';

/** The key that picks choice `i` (0-2) in brackets: the bound skill 1-3 key. Empty on a pad, which moves a focus instead. */
export const choiceKey=(i:number)=>lastInput()==='pad'?'':`[${keyLabel(bindings()[(['skill1','skill2','skill3'] as const)[i]!][0])}]`;

export function pathName(path:GatePath){
  return {
    haven:loc('Sanctuary','庇护','聖域'),
    storm:loc('Stormcall','雷鸣','雷鳴'),
    wager:loc('High stakes','孤注一掷','大勝負'),
  }[path];
}

export function drawPaths(k:PanelKit,select:(path:GatePath)=>void){
  const {scene,layer,text}=k;
  const core=session().core,gate=core.state.world.activeGate!;
  const next=(gate.floor??1)+1;
  const max=core.derivedStats().maxHp,hp=Math.ceil(playScene()?.player?.hp??0);
  const center=(x:number,y:number,msg:string,color:string,size=9,width=119)=>{
    const line=text(x,y,msg,color,size).setOrigin(.5);
    if(line.width>width)line.setScale(width/line.width,1);
  };
  text(29,24,'B'+next+'    '+loc('Choose a path for this floor','为下一层选择路线','次の階層の道を選択'),'#8ee1ce',10);
  center(240,51,loc('Carried loot • gear / tomes','未带回的战利品 • 装备 / 书','未確保の戦利品 • 装備 / 本')+'    '+gate.loot.gear.length+' / '+gate.loot.tomes.length,'#e0ecfa',9,410);
  const effects=[loc('+4 defense','防御 +4','防御 +4'),loc('+1 chain target','连锁目标 +1','連鎖対象 +1'),
    next===5?loc('Legendary vault','宝库必出传说','宝物庫は伝説確定'):loc('Epic+ vault','宝库史诗以上','宝物庫はエピック以上')];
  PATHS.forEach((path,i)=>{
    const x=103+i*137;
    const col=[0x6bdec1,0x8dbfff,0xffbd63][i]!;
    const ink='#'+col.toString(16);
    const card=scene.add.rectangle(x,137,128,142,0x192b45).setStrokeStyle(1,col)
      .setInteractive({useHandCursor:true}).on('pointerdown',()=>select(path))
      .on('pointerover',()=>card.setFillStyle(0x294464)).on('pointerout',()=>card.setFillStyle(0x192b45));
    layer.add(card);
    center(x,81,(choiceKey(i)+' '+pathName(path)).trim(),ink,10);
    layer.add(scene.add.rectangle(x,113,30,30,0x0c192c).setStrokeStyle(1,col).setAngle(45));
    layer.add(scene.add.image(x,113,['icon_iron_armor','icon_iron_bow','chest_locked'][i]!).setScale(1.5));
    center(x,148,effects[i]!,'#fff1d6');
    const heal=Math.ceil(max*RECOVERY[path]);
    center(x,166,heal?loc('Heal','恢复','回復')+' '+Math.round(RECOVERY[path]*100)+'%':loc('No healing','不恢复生命','回復なし'),heal?'#8ae2cc':'#ff9789');
    const after=Math.min(max,hp+heal);
    layer.add(scene.add.rectangle(x-49,181,98,4,0x0a1428).setOrigin(0));
    layer.add(scene.add.rectangle(x-49,181,98*after/max,4,0x6cdcb2).setOrigin(0));
    layer.add(scene.add.rectangle(x-49,181,98*hp/max,4,0xfa7478).setOrigin(0));
    center(x,196,'HP  '+hp+' → '+after,'#c0d3ed',8);
  });
  center(240,228,loc('Death loses loot. Return through gold to keep it.','死亡将失去战利品。走金色传送门可安全带回。','倒れると戦利品を失う。金の門から帰還して確保。'),'#ffca8b',9,410);
}
