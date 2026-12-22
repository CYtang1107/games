import Phaser from 'phaser';
import { Angling } from '../game/angling';
import { landscape,river } from './river';
import { loc } from './awakeningPanel';
import { session,playScene } from '../game/runtime';
import { touch } from '../game/touch';
import { isNight,dayFraction } from '../game/daylight';
import { sfx } from '../audio/player';
import { materialName } from '../game/noticeText';
import { bindings, keysFor } from '../game/bindings';
import { PadEdges, type PadButton } from '../game/padMap';
import { readPad } from './pad';
import { lastInput } from '../game/inputMode';
import { promptKey } from './quests';
import { KeyTaps } from './keyTaps';

export class FishingScene extends Phaser.Scene {
  private sim!:Angling;
  private canvas!:Phaser.Textures.CanvasTexture;
  private bg!:HTMLCanvasElement;
  private night=false;
  private silver=false;
  /** The attack keys cast and reel (Space by default). */
  private rod:Phaser.Input.Keyboard.Key[]=[];
  private taps!:KeyTaps;
  /** Pad: A casts and reels, B leaves. */
  private readonly padEdges=new PadEdges();
  private held=false;
  private pressed=false;
  private prompt!:Phaser.GameObjects.Text;
  private detail!:Phaser.GameObjects.Text;
  private exit!:Phaser.GameObjects.Text;
  private meter!:Phaser.GameObjects.Graphics;
  private catchText='';
  private landed!:Phaser.GameObjects.Container;
  private leaving=false;
  constructor(){super('fishing');}

  create():void {
    const s=session(), core=s.core;
    this.scene.bringToTop();
    this.held=this.pressed=this.leaving=false;
    this.silver=core.equippedItem('tool')?.baseId==='silver_rod';
    this.sim=new Angling(this.silver,Math.random,core.state.player.passives?.angler??0);
    this.night=isNight(dayFraction(s.nextDayInMs));
    this.bg=landscape(this.night);
    this.canvas=this.textures.createCanvas('riverView',480,270)!;
    this.add.image(0,0,'riverView').setOrigin(0);
    this.events.once('shutdown',()=>this.textures.remove('riverView'));
    const text=(x:number,y:number,msg:string,size=10)=>this.add.text(x,y,msg,{
      fontFamily:'Consolas, monospace',fontSize:size+'px',color:'#fff5de',resolution:2
    }).setOrigin(.5);
    this.add.rectangle(0,0,480,23,0x101e32,.9).setOrigin(0);
    const shore=core.state.world.region==='coast';
    text(10,11,(shore?loc('SEASHORE','海岸','海辺'):loc('RIVERBANK','河畔','川辺'))+'   /   '+loc('Fishing','钓鱼','釣り')+' Lv '+core.state.player.masteries.fishing.level,9).setOrigin(0,.5);
    text(240,11,this.silver?loc('Silver rod','银钓竿','銀の竿'):loc('Bamboo rod','竹钓竿','竹の竿'),9).setColor('#8fe6d9');
    this.exit=text(469,11,'',10).setOrigin(1,.5).setColor('#ffdb98');
    this.add.rectangle(219,244,290,42,0x101e32,.93).setStrokeStyle(1,0x799fa5);
    this.prompt=text(219,236,'',11);
    this.detail=text(219,253,'',9).setColor('#ade4ee');
    this.meter=this.add.graphics();
    this.landed=this.add.container(219,125).setVisible(false);
    this.taps=new KeyTaps(this);
    this.rod=keysFor(bindings(),'attack').map(k=>this.taps.watch(this.input.keyboard!.addKey(k)));
    this.input.keyboard!.addKey('ESC').on('down',()=>this.leave());
    this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{
      if(p.y<32 && p.x>382){this.leave();return;}
      this.pressed=this.held=true;
    });
    const release=()=>{this.held=false;};
    this.input.on('pointerup',release).on('pointerupoutside',release).on('gameout',release);
    this.game.events.on('blur',release);
    this.events.once('shutdown',()=>this.game.events.off('blur',release));
  }

  private leave(){
    if(this.leaving)return;
    this.leaving=true;
    touch.interactHeld=touch.attackHeld=touch.guardHeld=false;
    touch.moveX=touch.moveY=0;
    const world=playScene();
    if(world){world.uiOpen=false;world.pauseForChoice(false);}
    this.scene.setVisible(true,'ui');
    this.scene.resume('ui');
    this.scene.stop();
  }

  private land(){
    const s=session();
    const notices=s.send({type:'FishCaught',waitMs:this.sim.waitMs});
    const catchItem=notices.find(n=>n.type==='materialGained');
    if(!catchItem)return;
    const fish=s.core.data.fish.find(f=>f.id===catchItem.materialId)!;
    this.catchText=materialName(fish.id)+'   +'+fish.xp+' XP';
    this.landed.removeAll(true);
    const g=this.add.graphics();
    const colors=['#d1ebec','#f1ac53','#e2818e','#b8caff','#ffd568','#b998f7'];
    const hue=parseInt(colors[s.core.data.fish.indexOf(fish)]!.slice(1),16);
    g.fillStyle(0x112339,.92).fillRoundedRect(-61,-39,122,78,7);
    g.lineStyle(1,hue).strokeRoundedRect(-61,-39,122,78,7);
    const eel=fish.id==='abyssal_eel';
    g.fillStyle(hue).fillTriangle(-20,0,-41,-15,-41,15).fillTriangle(-15,-5,-10,-22,11,-10);
    g.fillEllipse(1,0,eel?84:62,eel?12:30);
    g.fillStyle(0xfff5c9,.7).fillEllipse(4,6,43,eel?3:12);
    g.fillStyle(0x203650).fillCircle(20,-3,4).fillTriangle(0,1,-11,12,-10,1);
    g.fillStyle(0xffffff).fillRect(19,-5,2,2);
    this.landed.add(g).setVisible(true);
    s.save();sfx('catch');
  }

  update(time:number,delta:number){
    if(this.leaving)return;
    const a=this.sim, before=a.stage;
    const pad=readPad(this), padJust=this.padEdges.update(pad?.held??new Set<PadButton>());
    if(padJust.has('B')){this.leave();return;}
    const key=this.rod.some(k=>this.taps.take(k))||padJust.has('A');
    const press=key||this.pressed;
    this.pressed=false;
    if(before==='caught' && session().core.state.player.pendingSkills && (a.ms>2300 || (press && a.ms>550))){
      this.leave();return;
    }
    const stage=a.tick(delta,press,this.held||this.rod.some(k=>k.isDown)||!!pad?.held.has('A'));
    if(stage!==before){
      this.landed.setVisible(false);
      if(stage==='flight')sfx('fishCast');
      if(stage==='bite')sfx('bite');
      if(stage==='fight')sfx('attune');
      if(stage==='lost'){session().send({type:'BiteMissed'});sfx('escape');}
      if(stage==='caught')this.land();
    }
    river(this.canvas.context,this.bg,time/1000,this.night,a,this.silver);
    this.canvas.refresh();
    const g=this.meter.clear();
    const bar=(fraction:number,color:number)=>{
      g.fillStyle(0x111e31,.9).fillRect(120,209,198,10);
      g.fillStyle(color).fillRect(122,211,Math.round(194*Phaser.Math.Clamp(fraction,0,1)),6);
    };
    let msg='',detail='',ink='#ffdc94';
    // The player's own attack key, or the pad's buttons once the pad was used.
    const onPad=lastInput()==='pad', k=promptKey('attack');
    this.exit.setText((onPad?'B':'Esc')+'  '+loc('Leave','离开','戻る'));
    const cast=onPad?loc('Hold A to cast','按住 A 抛竿','A長押しでキャスト')
      :loc(`Hold ${k} or hold on screen to cast`,`按住 ${k} 或长按屏幕抛竿`,`${k}または長押しでキャスト`);
    switch(stage){
      case 'ready':msg=loc('Cast your line','准备抛竿','キャスト');detail=cast;break;
      case 'casting':msg=loc('Release to cast','松开抛竿','離してキャスト');detail=(6+Math.round(a.power*10))+' m';bar(a.power,0x6be6c3);break;
      case 'flight':case 'waiting':
        msg=loc('Watch the float','观察浮漂','ウキに注目')+'   '+a.distance+' m';
        detail=loc('Wait for the dip before pressing','浮漂下沉后再按','沈むまで待とう');break;
      case 'bite':
        msg=loc('BITE!  Hook now!','上钩！快提竿！','ヒット！今すぐ引こう！');ink='#ff8976';
        detail=onPad?loc('Press A','按 A','Aを押す'):loc(`Press ${k} or tap`,`按 ${k} 或点击`,`${k}またはタップ`);bar(1-a.ms/1450,0xff8566);break;
      case 'fight':
        msg=(a.tension>.7?loc('Release!','松开！','離して！'):loc('Hold to reel','按住收线','長押しで巻く'))+'   '+a.distance.toFixed(1)+' m';
        detail=loc('Tension','张力','張力')+' '+Math.floor(100*a.tension)+'%   /   '+loc('Release to ease the line','松开降低张力','離して緩める');
        ink=a.tension>.7?'#ff886e':'#82eac9';bar(a.tension,a.tension>.7?0xff674b:0x67dfbd);break;
      case 'lost':
        msg={early:loc('Too soon','提竿过早','早すぎた'),late:loc('Missed the bite','错过咬钩','遅すぎた'),snap:loc('Line snapped','鱼线断了','糸が切れた'),away:loc('Fish escaped','鱼跑了','逃げられた')}[a.reason];detail=cast;break;
      case 'caught':msg=this.catchText;detail=session().core.state.player.pendingSkills?loc('Level up!','升级了！','レベルアップ！'):cast;
    }
    this.prompt.setText(msg).setColor(ink);this.detail.setText(detail);
  }
}
