import type { Gear } from '../core/types';
import { rarityIndex } from '../core/types';
import { rarityWord } from '../game/noticeText';
import { sfx } from '../audio/player';
import type { PanelKit } from './gearTab';
import { gearIcon, RARITY_COLOR } from './itemIcons';

export interface Reveal { start: number; sounded: boolean }
export const REVEAL_MS = 2050;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const tau = 2 * Math.PI;

// A single clock survives panel rebuilds. Effects never roll loot or mutate the save.
export function drawReveal(kit: PanelKit, reward: Gear, reveal: Reveal, name: string): void {
  const { scene, layer, text } = kit;
  const tier = rarityIndex(reward.rarity) + 1;
  const tint = RARITY_COLOR[reward.rarity];
  const color = '#' + tint.toString(16);
  const x = 349, y = 121;
  const bg = scene.add.graphics();
  bg.fillStyle(0x0c1026).fillRect(248,60,203,151);
  for (let i = 0; i < 54; i++) {
    bg.fillStyle(0xabc9ff, 0.15 + (i % 4) * 0.09).fillRect(253+i*79%192,65+i*43%140,1,1);
  }
  const halo = scene.add.image(x,y,'light');
  const altar = scene.add.image(134,99,'light');
  const fx = scene.add.graphics();
  const icon = gearIcon(reward.baseId);
  const prize = scene.add.image(x,y,icon.texture,icon.frame);
  layer.add([bg,halo,altar,fx,prize]);
  const title = text(x,172,name,'#fff2cf',11).setOrigin(0.5,0);
  const label = text(x,188,rarityWord(reward.rarity),color,10).setOrigin(0.5,0);
  function star(cx: number, cy: number, n: number, c: number, alpha: number) {
    const a = Math.round(cx), b = Math.round(cy);
    fx.fillStyle(c, alpha).fillRect(a-n,b,2*n+1,1).fillRect(a,b-n,1,2*n+1);
    if (n >= 3) fx.fillRect(a-1,b-1,3,3);
    fx.fillStyle(0xfffbe2,alpha).fillRect(a,b,1,1);
  }

  function paint() {
    const ms = Math.max(0,scene.time.now-reveal.start);
    const gather = clamp(ms / 790);
    const burst = clamp((ms-790)/485);
    const show = clamp((ms-790)/330);
    const light = ms < 540 ? 0x9eefff : tint;
    const intensity = 0.18 + 0.52*gather - 0.31*burst;
    halo.setTint(light).setAlpha(intensity).setDisplaySize(60+90*gather,60+90*gather);
    altar.setTint(light).setAlpha(intensity).setDisplaySize(76,62);
    fx.clear();
    fx.lineStyle(1,light,0.85).strokeRect(247,59,205,153);
    // A mote travels from the pavilion before the orbit contracts.
    if (ms < 520) {
      for (let i=0;i<10;i++) {
        const u = clamp((ms-i*14)/385);
        star(134+(x-134)*u,99+22*u-31*Math.sin(u*Math.PI),i===0 ? 4 : 1,light,1-i/10);
      }
    }
    const angle = ms*0.001;
    const r = 49-43*gather*gather+35*(1-(1-burst)**3);
    for (let i=0;i<24;i++) {
      const a = angle + tau*i/24;
      const b = a+0.16;
      fx.lineStyle(1,light,0.5).lineBetween(x+r*Math.cos(a),y+r*Math.sin(a),x+r*Math.cos(b),y+r*Math.sin(b));
      if (i%6===0) star(x+r*Math.cos(a),y+r*Math.sin(a),2,light,1);
    }
    if (tier >= 4 && burst > 0) {
      for (let i=0;i<8;i++) {
        const a = i*tau/8-angle*0.45;
        fx.lineStyle(1,light,0.45*burst).lineBetween(x+45*Math.cos(a),y+45*Math.sin(a),
          x+45*Math.cos(a+tau*3/8),y+45*Math.sin(a+tau*3/8));
      }
    }
    for (let i=0;i<8+tier*5;i++) {
      const a = i*2.4+angle*(1-burst)*2;
      const radius = (1-gather)*(20+i%5*7)+burst*(36+i%6*3);
      const dx = Math.cos(a)*radius*(1+0.65*burst), dy = Math.sin(a)*radius*0.8;
      star(x+dx,y+dy,i%4===0 ? 3 : 1,light,0.6+0.4*Math.sin(i+angle*5));
    }
    if (ms>=790 && !reveal.sounded) {
      reveal.sounded = true;
      sfx(tier>=3 ? 'lootRare' : 'loot');
    }
    if (burst>0 && burst<1) {
      for (let i=0;i<tier*4+6;i++) {
        const a = i*tau/(tier*4+6);
        const dx = Math.cos(a)*80, dy = Math.sin(a)*49;
        fx.lineStyle(2,light,1-burst).lineBetween(x+dx*burst*0.45,y+dy*burst*0.45,x+dx*burst,y+dy*burst);
      }
    }
    prize.setAlpha(show).setScale(4*(1-(1-show)**3)+0.65*Math.sin(show*Math.PI))
      .setY(y+Math.sin((ms-790)/245)*2).setAngle(-18*(1-show));
    title.setAlpha(show);
    label.setAlpha(show);
    for (let i=0;i<tier;i++) {
      star(x+(i-(tier-1)/2)*13,69,4,tint,clamp((ms-990-i*75)/140));
    }
    fx.fillStyle(light,0.8).fillRect(253,206,193*clamp(ms/REVEAL_MS),1);
  }
  paint();
  scene.events.on('update',paint);
  fx.once('destroy',()=>scene.events.off('update',paint));
}
