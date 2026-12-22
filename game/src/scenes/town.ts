import { nameText } from '../i18n/names';
import { rarityIndex } from '../core/types';
import { loc } from './awakeningPanel';
import { JOBS, OFFERS, upgradeCost, salvageGear, MAX_PLUS, gearTitle, bonus } from '../core/adventure';
import { sfx } from '../audio/player';
import { t } from '../i18n';
import { materialName, rarityWord } from '../game/noticeText';
import { session } from '../game/runtime';
import type { PanelKit } from './gearTab';
import { gearIcon, materialIcon, RARITY_COLOR } from './itemIcons';

export type TownPanel='merchant'|'board'|'upgrade';
export interface SmithState { sort?:boolean; filter?:number; selected?:string; confirm?:string; sell?:number; batches?:number }
export function drawTown(kit:PanelKit, mode:TownPanel, state:SmithState) {
  const { scene,layer,text,redraw }=kit;
  const s=session(), core=s.core, st=core.state;
  const gold='#ffda87', mint='#79e6d2', muted='#aec2d6';
  const ess=(n:number)=>t('shop.ess',{n});
  const box=(x:number,y:number,w:number,h:number,c=0x1d3047)=>{
    const r=scene.add.rectangle(x,y,w,h,c).setOrigin(0);
    layer.add(r);
    return r;
  };
  const button=(x:number,y:number,w:number,label:string,fn:()=>void,on=true,color=0x205752)=>{
    const r=box(x,y,w,17,on?color:0x30374d);
    text(x+w/2,y+3,label,on?gold:muted).setOrigin(0.5,0);
    if(on) r.setInteractive({useHandCursor:true}).on('pointerdown',fn)
      .on('pointerover',()=>r.setAlpha(0.73)).on('pointerout',()=>r.setAlpha(1));
  };
  function finish(ok:boolean) {
    if(ok){sfx('craft');s.save();}
    state.confirm=undefined;
    redraw();
  }
  if(mode!=='upgrade') text(28,25,t(`v.${mode}`)+'    '+ess(st.loot.essence),mint,10);
  if(mode==='board'){
    text(30,47,t('v.daily'),gold);
    JOBS.forEach((job,i)=>{
      const y=65+i*37, count=core.jobProgress(i), done=count<0;
      box(29,y,422,32);
      box(29,y,3,32,done?0x507681:0xffbe71);
      layer.add(scene.add.image(49,y+16,['icon_iron_sword','icon_copper','icon_carp','gate'][i]!));
      text(67,y+4,t((['v.job0','v.job1','v.job2','v.job3'] as const)[i]!));
      text(202,y+4,(done?job.target:count)+' / '+job.target,mint);
      box(67,y+21,166,3,0x0c1827);
      box(67,y+21,166*(done?1:count/job.target),3,0x62c9b5);
      text(256,y+10,'+'+ess(job.reward),gold);
      button(351,y+7,91,t(done?'v.done':'v.claim'),()=>finish(core.claimJob(i)),count===job.target);
    });
    return;
  }
  if(mode==='merchant'){
    text(29,48,t('v.trade'),gold);
    text(248,48,t('v.supply'),gold);
    // Prices where the player stands: Emberfall's merchant sells cheaper.
    OFFERS.forEach(({id,qty},i)=>{
      const price=core.offerPrice(i);
      const buy=price<0, x=buy?248:28, y=65+(buy?i-6:i)*25;
      const have=st.inventory.materials[id]??0;
      box(x,y,204,23);
      layer.add(scene.add.image(x+12,y+11,materialIcon(id).texture));
      text(x+26,y+1,materialName(id)+' ×'+qty);
      text(x+26,y+12,t('v.own')+' '+have,muted,8);
      button(x+116,y+3,84,t(buy?'shop.buy':'v.sell')+' '+(buy?'':'+')+price,()=>{
        if(buy)finish(core.trade(i));
        else{state.sell=i;state.batches=1;redraw();}
      },buy?st.loot.essence>=-price:have>=qty);
    });
    const index=state.sell;
    if(index===undefined)text(250,176,loc('Select a material to sell','选择要出售的材料','売る素材を選択'),muted);
    else {
      const o=OFFERS[index]!,max=Math.floor((st.inventory.materials[o.id]??0)/o.qty);
      const n=Math.min(max,state.batches??1);
      const set=(v:number)=>{state.batches=Math.min(max,Math.max(1,v));redraw();};
      box(248,168,204,74,0x1d3047);
      text(254,174,materialName(o.id)+' ×'+o.qty*n+'   →   +'+ess(o.price*n),gold);
      button(254,190,28,'−',()=>set(n-1),n>1);
      text(308,194,String(n)+' / '+max,mint).setOrigin(.5,0);
      button(334,190,26,'+',()=>set(n+1),n<max);
      button(364,190,36,'+10',()=>set(n+10),n<max);
      button(404,190,41,loc('Max','最大','最大'),()=>set(max),n<max);
      button(254,215,191,t('v.sell')+'  ×'+o.qty*n+'   /   +'+ess(o.price*n),()=>{
        state.sell=undefined;finish(core.trade(index,n));
      },n>0);
    }
    return;
  }
  const filters=['all','weapon','armor','tool'] as const;
  const index=state.filter??0;
  const bag=st.inventory.gear.filter(g=>!index || g.slot===filters[index]);
  if(state.sort)bag.sort((a,b)=>rarityIndex(b.rarity)-rarityIndex(a.rarity)||(b.plus??0)-(a.plus??0));
  const labels=[loc('All','全部','全て'),loc('Weapons','武器','武器'),loc('Armor','护甲','防具'),loc('Tools','工具','道具')];
  button(30,56,91,labels[index]!+' >',()=>{state.filter=(index+1)%4;state.confirm=undefined;redraw();});
  button(125,56,104,state.sort?loc('Rarity','品质','レア度'):loc('Obtained','获取顺序','入手順'),()=>{
    state.sort=!state.sort;state.confirm=undefined;redraw();
  });
  const g=bag.find(a=>a.id===state.selected)??bag[0];
  if(!g){text(30,70,t('v.empty'),muted);return;}
  const page=Math.floor(bag.indexOf(g)/24);
  const pick=(id:string)=>{state.selected=id;state.confirm=undefined;redraw();};

  bag.slice(page*24,page*24+24).forEach((item,i)=>{
    const x=30+i%6*34,y=76+Math.floor(i/6)*29;
    box(x,y,30,25,item===g?0x476278:0x1a283b).setStrokeStyle(item===g?2:1,RARITY_COLOR[item.rarity])
      .setInteractive({useHandCursor:true}).on('pointerdown',()=>pick(item.id));
    layer.add(scene.add.image(x+14,y+12,gearIcon(item.baseId).texture));
    if(item.locked)text(x+2,y+1,'L',gold,7);
    if(item.plus) text(x+19,y+16,'+'+item.plus,gold,7);
  });
  if(bag.length>24){
    button(30,193,42,'<',()=>pick(bag[page*24-1]!.id),page>0);
    text(110,196,String(page+1)+' / '+Math.ceil(bag.length/24));
    button(184,193,42,'>',()=>pick(bag[(page+1)*24]!.id),bag.length>(page+1)*24);
  }
  const base=core.data.gearBases.find(b=>b.id===g.baseId)!;
  const worn=st.equipped[g.slot]===g.id;
  const cost=upgradeCost(g), max=cost>MAX_PLUS;
  box(241,59,211,153);
  layer.add(scene.add.image(275,92,gearIcon(g.baseId).texture).setScale(3.5));
  const title=text(307,68,nameText(gearTitle(g)),gold);
  if(title.width>140)title.setScale(140/title.width,1);
  text(307,83,rarityWord(g.rarity),'#'+RARITY_COLOR[g.rarity].toString(16));
  const step=g.slot==='weapon'?2:1;
  const n=base.attack+base.defense+bonus(g);
  text(307,98,(g.slot==='tool'?t('v.luck')+' +'+n:t(g.slot==='weapon'?'gear.atk':'gear.def',{n}))+(max?'':' → '+(n+step)),mint);
  for(let i=0;i<10;i++)box(253+i*19,122,16,4,i<(g.plus??0)?0xffd67b:0x465775);
  const spares=core.spareGear().filter(item=>!index || item.slot===filters[index]);
  const total=spares.reduce((n,item)=>n+salvageGear(item),0);
  button(30,215,199,loc('Salvage plain','分解无强化白装','未強化の通常品を分解')+' ×'+spares.length+'  +'+ess(total),
    ()=>{state.confirm='bulk';redraw();},spares.length>0,0x714452);
  button(252,215,189,g.locked?loc('Unlock','解锁','ロック解除'):loc('Lock item','锁定装备','ロック'),()=>finish(core.toggleLock(g.id)));
  if(state.confirm==='bulk'){
    text(347,135,loc('All plain common items','所有未强化无词条白装','未強化・効果なしの通常品'),'#ffb2ac').setOrigin(0.5,0);
    button(252,153,189,t('v.confirm')+' ×'+spares.length+' +'+ess(total),()=>finish(core.dismantleSpares(spares.map(a=>a.id))),true,0x863e4a);
    button(252,181,189,t('v.cancel'),()=>pick(g.id));
  }else if(state.confirm===g.id){
    text(347,135,t('v.warn'),'#ffb2ac').setOrigin(0.5,0);
    button(252,153,189,t('v.confirm')+'  +'+ess(salvageGear(g)),()=>finish(core.dismantle(g.id)),true,0x863e4a);
    button(252,181,189,t('v.cancel'),()=>pick(g.id));
  }else{
    button(252,139,189,max?t('v.max'):t('v.upgrade')+'  /  '+ess(cost),()=>finish(core.enhance(g.id)),!max&&st.loot.essence>=cost);
    button(252,168,189,g.locked?loc('Locked','已锁定','ロック中'):worn?t('v.worn'):t('v.break')+'  +'+ess(salvageGear(g)),()=>{state.confirm=g.id;redraw();},!worn&&!g.locked,0x754050);
  }
}
