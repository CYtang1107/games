// Capture only the game canvas. A temporary Vite profile provides the same debug
// scene access as our playtests. The release build contains no recording hooks.
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const root='output/playwright/trailer';
mkdirSync(root,{recursive:true});

const server=await createServer({server:{host:'127.0.0.1',port:5237},logLevel:'error',plugins:[{name:'sound-cues',enforce:'pre',transform(code,id){
    if(id.replaceAll('\\','/').endsWith('/audio/player.ts'))return code.replace('function sfx(id: SfxId): void {','function sfx(id: SfxId): void { globalThis.cues?.push(id);');
  }}]});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({channel:'msedge'});
  const page=await browser.newPage({viewport:{width:960,height:540},locale:'en-US'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.addInitScript(()=>{
    // Seed visual variation and combat rolls for repeatable takes.
    let seed=12345;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(()=>window.ascentGame?.scene.getScene('title')?.phase==='ready');
  await page.evaluate(async()=>{
    const game=window.ascentGame;
    const {session}=await import('/src/game/runtime.ts');
    game.loop.sleep();
    game.scene.getScene('title').args.seed=678;
    window.cues=[];
    const base=Date.now();
    let tick=0;
    Date.now=()=>base+Math.floor(tick*1000/60);
    window.session=session;
    window.scene=key=>game.scene.getScene(key);
    window.advance=()=>{
      for(let i=0;i<2;i++){
        tick++;
        game.loop.frame++;
        game.loop.time+=1000/60;
        game.step(game.loop.time,1000/60);
      }
    };
  });

  const action=fn=>page.evaluate(fn);
  const down=k=>page.keyboard.down(k), up=k=>page.keyboard.up(k);
  const frames=async(n,record=false)=>{
    for(let i=0;i<n;i++){
      const data=await page.evaluate(record=>{
        window.advance();
        const cues=window.cues.splice(0);
        return record?{png:window.ascentGame.canvas.toDataURL().split(',')[1],cues}:null;
      },record);
      if(record)for(const id of data.cues)sounds.push({clip,frame,id});
      if(record)writeFileSync(root+'/'+clip+'-'+String(frame++).padStart(3,'0')+'.png',Buffer.from(data.png,'base64'));
    }
  };
  let clip,frame;
  const counts={},sounds=[];
  const record=n=>frames(n,true);
  const take=async(name,fn)=>{
    clip=name;frame=0;await fn();counts[name]=frame;
    console.log(name,frame);
  };
  const tap=async(k,n=3,show=true)=>{await down(k);await frames(n,show);await up(k);await frames(1,show);};
  await take('title',()=>record(75));
  await tap('Enter',3,false);
  await frames(20);
  await action(()=>{
    const s=session(),c=s.core;
    const ui=scene('ui');
    ui.guideOn=false;ui.keysHidden=true;
    c.state.loot.essence=80;
    for(const id of ['iron_sword','iron_armor'])c.equip(c.buyEquipment(id).value.id);
    ui.log=[];
  });
  await take('home',async()=>{
    await record(12);await tap('d',22);await tap('w',13);await record(26);
  });
  await action(()=>{
    const w=scene('world');
    for(let y=1;y<w.map.height-1;y++){
      const x=w.map.tiles[y].findIndex((k,i)=>k==='water'&&w.map.tiles[y][i-1]==='grass');
      if(x>0){w.player.setPosition(x*16-8,y*16+8);w.player.facing.set(1,0);return;}
    }
  });
  await frames(12);
  await tap('e',3,false);
  await frames(15);
  await take('cast',async()=>{await tap('Space',21);await record(43);});
  assert.equal(await action(()=>scene('fishing').sim.stage),'waiting');
  for(let i=0;i<180&&await action(()=>scene('fishing').sim.stage==='waiting');i++)await frames(1);
  await take('fish',async()=>{
    await record(6);await down('Space');await record(20);await up('Space');await record(9);
    await down('Space');await record(23);await up('Space');await record(2);
  });
  await tap('Escape',3,false);
  await frames(10);
  await action(()=>{
    const s=session();
    scene('world').enterGate(s.core.state.world.gates[0].id,false);
  });
  await frames(30);
  await action(()=>{
    const d=scene('dungeon');
    scene('ui').log=[];
    d.player.setPosition(d.boss.x,d.boss.y+43);
    d.player.facing.set(0,-1);
  });
  await take('intro',()=>record(60));
  await action(()=>{const d=scene('dungeon');d.boss.hp=Math.floor(d.boss.def.hp*.24);});
  await take('duel',async()=>{
    await record(20);
    await down('a');await record(2);await tap('Shift',6);await up('a');await record(14);
    let last=-30;
    const held=new Set();
    for(let i=0;i<190;i++){
      const target=await action(()=>{
        const {boss,player}=scene('dungeon');
        return boss?[boss.x-player.x,boss.y-player.y]:null;
      });
      if(!target)break;
      const [x,y]=target;
      const range=Math.hypot(x,y);
      const move=[];
      if(range>13){
        if(Math.abs(x)>7)move.push(x<0?'a':'d');
        if(Math.abs(y)>7)move.push(y<0?'w':'s');
      }
      for(const key of held)if(!move.includes(key)){await up(key);held.delete(key);}
      for(const key of move)if(!held.has(key)){await down(key);held.add(key);}
      if(range<28 && i-last>=19){await down('Space');last=i;}
      if(i-last===2)await up('Space');
      await record(1);
    }
    for(const key of held)await up(key);
    await up('Space');
  });
  console.log('battle',await action(()=>[scene('dungeon').boss?.hp,scene('ui').panel]));
  assert.equal(await action(()=>!!scene('dungeon').boss),false);
  await take('skills',async()=>{
    await record(33);await page.mouse.move(188,398);await record(32);
    await page.mouse.down();await record(2);await page.mouse.up();await record(8);
  });
  for(let i=0;i<5 && await action(()=>scene('ui').panel==='choice');i++){
    await frames(16);await page.mouse.click(188,398);await frames(6);
  }
  assert.equal(await action(()=>scene('ui').panel),'none');
  await take('vault',async()=>{
    await tap('a',17);await record(6);
    await action(()=>{
      const d=scene('dungeon'),v=d.chests.find(c=>c.kind==='vault');
      d.player.setPosition(v.x*16+8,v.y*16+15);
    });
  });
  await frames(22);
  await take('open',async()=>{await record(10);await tap('e');await record(36);});
  assert.ok(await action(()=>session().core.state.world.activeGate.opened.includes('vault')));
  await action(()=>{
    const d=scene('dungeon');
    d.player.setPosition(d.nextPortal.x*16+8,d.nextPortal.y*16+8);
  });
  await frames(22);
  await take('paths',async()=>{
    await record(10);await tap('e');
    assert.equal(await action(()=>scene('ui').panel),'path');
    for(const x of [206,480,754]){await page.mouse.move(x,255);await record(26);}
    await tap('3');
  });
  await frames(30);
  assert.equal(await action(()=>session().core.state.world.activeGate.path),'wager');
  await action(()=>{
    const d=scene('dungeon');scene('ui').log=[];
    d.player.setPosition(d.boss.x,d.boss.y+42);
  });
  await take('frost',()=>record(60));
  await action(()=>{
    const gate=session().core.state.world.activeGate;
    gate.floor=5;gate.path=undefined;
    scene('dungeon').scene.restart({gateId:gate.gateId});
  });
  await frames(28);
  await action(()=>{
    const d=scene('dungeon');scene('ui').log=[];
    d.player.setPosition(d.boss.x,d.boss.y+43);
  });
  await take('dragon',async()=>{
    await record(60);await record(45);
    await down('d');await record(2);await tap('Shift',6);await up('d');await record(11);
  });
  assert.equal(await action(()=>scene('dungeon').floor),5);
  console.log('effects',sounds.map(e=>e.id).join(','));
  writeFileSync(root+'/sounds.json',JSON.stringify(sounds));
  assert.deepEqual(errors,[]);
  writeFileSync(root+'/counts.json',JSON.stringify(counts));
}finally{await browser?.close();await server.close();}
