import { isStock } from '../data/gear';
import { nameText } from '../i18n/names';
import { drawReveal, type Reveal } from './drawReveal';
import { loc } from './awakeningPanel';
import { rarityIndex, RARITIES, type Gear } from '../core/types';
import { equipmentPrice, PRAYER_COST } from '../core/items/anvil';
import { freeSlots } from '../core/items/gear';
import { BALANCE } from '../data/balance';
import { sfx } from '../audio/player';
import { affixEffectText, gearTypeWord, rarityWord, tomeLabel } from '../game/noticeText';
import { session } from '../game/runtime';
import { t } from '../i18n';
import type { PanelKit } from './gearTab';
import { gearIcon, tomeIcon, RARITY_COLOR, type Icon } from './itemIcons';

export type MarketTab = 'equipment' | 'shop' | 'prayer';
export interface MarketState { index: number; reward?: Gear; batch?:string[]; reveal?: Reveal }
const gold = '#ffcf81';
const mint = '#7fe5ce';
const pale = '#c0d4e7';

export function drawMarket(kit: PanelKit, tab: MarketTab, state: MarketState): void {
  const { scene, layer, text, redraw } = kit;
  const s = session();
  const { data, state: world } = s.core;
  if (state.reward) state.reward=world.inventory.gear.find(g=>g.id===state.reward?.id);
  const prayer = tab === 'prayer';
  const books = tab === 'shop';
  const g = scene.add.graphics();
  layer.add(g);
  const box = (x: number, y: number, w: number, h: number, c: number) => g.fillStyle(c).fillRect(x,y,w,h);
  const center = (x: number, y: number, label: string, color = pale, size = 9) =>
    text(x,y,label,color,size).setOrigin(0.5,0);
  const image = (x: number, y: number, icon: Icon, scale: number) => {
    const img = scene.add.image(x,y,icon.texture,icon.frame).setScale(scale);
    if (icon.tint !== undefined) img.setTint(icon.tint);
    layer.add(img);
  };
  function action(x: number, y: number, label: string, cb: () => void, ready = true) {
    const bg = scene.add.rectangle(x,y,172,18,ready ? 0x22605d : 0x30354a)
      .setStrokeStyle(1,ready ? 0x7fe5ce : 0x8e7680).setInteractive({useHandCursor:true});
    layer.add(bg);
    center(x,y-5,label,ready ? '#fff4cc' : '#ffbcaa');
    bg.on('pointerover', () => bg.setFillStyle(ready ? 0x327a71 : 0x4a4052))
      .on('pointerout', () => bg.setFillStyle(ready ? 0x22605d : 0x30354a))
      .on('pointerdown', cb);
  }

  // Counter and inspection panel.
  box(28,59,213,153,0x614038);
  box(30,61,209,149,0x281f30);
  box(247,59,205,153,0x496175);
  box(248,60,203,151,0x192941);
  box(252,64,195,48,0x233952);
  for (const x of [247,449]) for (const y of [59,209]) box(x,y,3,3,0xffd28b);
  if (!prayer) {
    for (let i=0;i<13;i++) {
      const x = 30 + i*16;
      box(x,61,16,10,i%2 ? 0xffcf8a : 0xc15146);
      box(x+1,71,14,3,i%2 ? 0xd89967 : 0x943747);
      box(x+3,74,10,1,i%2 ? 0xbb714e : 0x783143);
    }
    // Mythril and boss set pieces come only from the anvil; they come after the shop stock, so indices match.
    const stock = books ? data.affixes : data.gearBases.filter(isStock);
    const rows = Math.ceil(stock.length / 4);
    const step = rows === 3 ? 38 : 29;
    stock.forEach((item,i) => {
      const x = 59 + (i%4)*50, y = 89 + Math.floor(i/4)*step + (books ? 4 : 0);
      const selected = i === state.index;
      const edge = 'rarity' in item ? RARITY_COLOR[item.rarity] : item.tier === 1 ? 0xc78057 : 0xa4bed6;
      box(x-25,y+11,50,4,0x87543e);
      box(x-25,y+11,50,1,0xf5b86f);
      const cell = scene.add.rectangle(x,y,44,22,selected ? 0x465460 : 0x392d3a)
        .setStrokeStyle(selected ? 2 : 1,selected ? 0xffda87 : edge).setInteractive({useHandCursor:true});
      layer.add(cell);
      image(x,y,books ? tomeIcon(item.id) : gearIcon(item.id),1);
      if (books) center(x,y+16,nameText(item.name),'#f2debd',8);
      if ('tier' in item) text(x+13,y+1,String(equipmentPrice(item.tier)),gold,8);
      cell.on('pointerover',()=>cell.setFillStyle(0x51627a))
        .on('pointerout',()=>cell.setFillStyle(selected ? 0x465460 : 0x392d3a))
        .on('pointerdown',()=>{state.index=i; sfx('click'); redraw();});
    });
    center(134,198,t(books ? 'shop.books' : 'shop.stock'),gold);
  } else {
    box(29,60,211,151,0x24213e);
    for (let i=0;i<45;i++) box(32+i*37%201,63+i*17%68,1,1,0xb29ccb);
    g.fillStyle(0x675181).fillCircle(134,99,26);
    g.fillStyle(0xffdb89).fillCircle(134,99,22);
    g.fillStyle(0x24213e).fillCircle(134,99,20);
    image(134,99,{texture:'shrine'},2);
    image(134,99,{texture:'shrine_rune',tint:0x82fffb},2);
    for (const x of [98,164]) {
      box(x,111,5,11,0xffd292);
      box(x+1,105,3,5,0xff923f);
      box(x+2,104,1,5,0xfff5bb);
    }
    box(78,122,112,3,0xb88369);
    box(70,125,128,3,0x754b56);
    center(134,62,t('shop.altar'),gold,10);
    center(134,131,loc('Base odds','基础概率','基本確率'),mint);
    // The player's own chances: Luck and the LUK stat raise them.
    const odds = s.core.drawOdds();
    RARITIES.forEach((item,i)=>{
      const weight = odds[item].toFixed(1);
      const x = 39+(i%2)*101, y = 146+Math.floor(i/2)*13;
      text(x,y,rarityWord(item),'#'+RARITY_COLOR[item].toString(16));
      text(x+88,y,weight+'%',gold).setOrigin(1,0);
    });
    if (state.reveal && state.reward) {
      const base = data.gearBases.find(b=>b.id===state.reward!.baseId)!;
      box(48,186,172,18,0x39304c);
      center(134,190,t('shop.pray')+'  ...',pale);
      drawReveal(kit,state.reward,state.reveal,nameText(base.name));
      return;
    }
    if(state.batch){
      layer.add(scene.add.rectangle(134,122,206,121,0x231f38));
      center(134,69,loc('Ten draws • Select gear','十连抽 • 点击查看装备','10連 • 装備を選択'),gold);
      state.batch.forEach((id,i)=>{
        const item=world.inventory.gear.find(a=>a.id===id);
        const x=56+i%5*39,y=105+Math.floor(i/5)*39;
        const slot=scene.add.rectangle(x,y,35,35,0x152036).setStrokeStyle(state.reward?.id===id?3:1,item?RARITY_COLOR[item.rarity]:0x586273);
        layer.add(slot);
        if(!item)return;
        image(x,y,gearIcon(item.baseId),1.65);
        slot.setInteractive({useHandCursor:true}).on('pointerdown',()=>{state.reward=item;redraw();});
      });
      center(134,166,loc('All items added to bag','装备已全部放入背包','全てバッグに追加'),mint);
    }
    const cost10=PRAYER_COST*(world.loot.prayed?10:9);
    action(134,225,loc('Draw ×10','十连抽','10連')+'  /  '+t('shop.ess',{n:cost10}),()=>{
      if(state.reveal || world.loot.essence<cost10)return;
      const r=s.run(s.core.prayTen());
      if(!r.ok)return;
      state.batch=r.value.map(a=>a.id);
      state.reward=r.value.reduce((a,b)=>rarityIndex(a.rarity)>=rarityIndex(b.rarity)?a:b);
      state.reveal={start:scene.time.now,sounded:false};
      sfx('enchant');s.save();redraw();
    },world.loot.essence>=cost10);
    const cost = world.loot.prayed ? PRAYER_COST : 0;
    action(134,195,t(state.reward ? 'shop.again' : 'shop.pray')+'  /  '+(cost ? t('shop.ess',{n:cost}) : t('shop.free')),()=>{
      if (state.reveal) return;
      const result = s.run(s.core.pray());
      if (result.ok) { state.batch=undefined; state.reward = result.value; state.reveal = { start:scene.time.now, sounded:false }; sfx('enchant'); s.save(); }
      redraw();
    },world.loot.essence>=cost);
    if (!state.reward) {
      ['iron_axe','iron_armor','iron_sword'].forEach((id,i)=>image(303+i*47,83,gearIcon(id),2));
      center(350,100,t('shop.offer'),gold,9);
      center(350,123,t('shop.free'),mint).setVisible(!world.loot.prayed);
      center(350,141,t('shop.again')+'  /  '+t('shop.ess',{n:PRAYER_COST}));
      center(350,185,t('shop.hint'));
      return;
    }
  }
  const reward = prayer ? state.reward : undefined;
  const book = books ? data.affixes[state.index] : undefined;
  const base = reward ? data.gearBases.find(b=>b.id===reward.baseId)! : data.gearBases[state.index]!;
  const rarity = book?.rarity ?? reward?.rarity ?? 'common';
  const cost = book ? BALANCE.essenceTomeCost : equipmentPrice(base.tier);
  if (reward) {
    const light = RARITY_COLOR[reward.rarity];
    g.lineStyle(1,light).strokeRect(247,59,205,153);
    layer.add(scene.add.image(279,88,'light').setTint(light).setAlpha(0.42).setDisplaySize(56,48));
  }
  const large = !reward;
  if (large) {
    box(252,64,195,78,0x233952);
    g.fillStyle(0x14273f).fillCircle(295,103,37);
    if (!book) g.lineStyle(1,0xaa8058).strokeCircle(295,103,36);
  }
  image(large ? 295 : 279,large ? 103 : 88,book ? tomeIcon(book.id) : gearIcon(base.id),large ? 5 : 3);
  const tx = large ? 337 : 305;
  const title = text(tx,large ? 73 : 70,nameText(book ? book.name+' I' : base.name),gold,10);
  if (title.width > 445-tx) title.setScale((445-tx)/title.width,1);
  text(tx,large ? 89 : 84,rarityWord(rarity),'#'+RARITY_COLOR[rarity].toString(16));
  text(tx,large ? 103 : 98,book ? book.slots.map(slot=>t(`slot.${slot}`)).join('/') :
    gearTypeWord(base.id)+'  /  '+t('shop.tier',{n:base.tier}),pale);
  if (book) {
    text(tx,120,affixEffectText(book.id,1),mint,9);
    center(350,147,t('gear.tomeHint'));
  } else {
    const stat = base.attack ? t('gear.atk',{n:base.attack}) : base.defense ? t('gear.def',{n:base.defense}) : '';
    if (reward) center(350,116,[stat,t('shop.slots',{n:freeSlots(reward)})].filter(Boolean).join('    '),mint);
    else {
      text(tx,117,stat,mint,10);
      text(tx,130,t('shop.slots',{n:1}),pale,8);
    }
    center(350,large ? 147 : 129,t(`shop.${base.weapon ?? (base.slot === 'armor' ? 'armor' : 'tool')}`));
    reward?.affixes.forEach((a,i)=>center(350,141+i*10,affixEffectText(a.affixId,a.tier),gold,8));
  }
  if (reward) {
    center(350,172,t('shop.won'),mint);
    const equipped = world.equipped[reward.slot] === reward.id;
    action(350,195,t(equipped ? 'shop.on' : 'shop.equip'),()=>{
      if (!equipped) { s.run(s.core.equip(reward.id)); s.save(); redraw(); }
    });
  } else {
    center(350,160,t('shop.hint'),'#a8bbcb',8);
    action(350,189,t('shop.buy')+'  /  '+t('shop.ess',{n:cost}),()=>{
      if (book) {
        const r = s.run(s.core.buyTome(book.id));
        if (r.ok) { s.note(t('note.bought',{tome:tomeLabel(r.value)})); sfx('enchant'); s.save(); }
      } else if (s.run(s.core.buyEquipment(base.id)).ok) { sfx('craft'); s.save(); }
      redraw();
    },world.loot.essence>=cost);
  }
}
