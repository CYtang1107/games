// Run against the local Vite preview in a disposable profile. Only the game canvas is captured.
// Developer fixtures fast-forward a character to reproducible scenes, without changing the renderer.
const {chromium}=require('playwright');
const fs=require('node:fs');
const dir='output/playwright/store';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'msedge'});
  try{
    const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:2,locale:'en-US'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const wait=ms=>page.waitForTimeout(ms);
    const press=key=>page.keyboard.press(key,{delay:100});
    const shot=async(name,delay=225)=>{
      await wait(delay);
      await page.screenshot({path:dir+'/'+name+'.png'});
      await page.screenshot({scale:'css',path:'output/playwright/'+name+'.png'});
    };
    await page.goto('http://127.0.0.1:5217/');
    await page.waitForFunction(()=>window.ascentGame?.scene.getScene('title')?.phase==='ready');
    await shot('title');
    await press('Enter');
    await page.waitForFunction(()=>window.ascentGame.scene.isActive('world'));
    await press('h');
    await page.evaluate(async()=>{
      const s=(await import('/src/game/runtime.ts')).session();
      const ui=window.ascentGame.scene.getScene('ui');
      ui.guideOn=false;
      const c=s.core;c.state.loot.essence=80;
      for(const id of ['iron_sword','iron_armor']){
        const g=c.buyEquipment(id);
        c.equip(g.value.id);
      }
    });
    await wait(9600);
    await shot('village');
    await page.evaluate(()=>{
      const w=window.ascentGame.scene.getScene('world');
      for(let y=1;y<w.map.height-1;y++){
        const x=w.map.tiles[y].findIndex((k,i)=>k==='water' && w.map.tiles[y][i-1]==='grass');
        if(x>0){w.player.setPosition(x*16-8,y*16+8);w.player.facing.set(1,0);return;}
      }
    });
    await wait(300);
    await press('e');
    await page.waitForFunction(()=>window.ascentGame.scene.getScene('fishing')?.sim?.stage==='ready');
    await page.keyboard.press('Space',{delay:260});
    await page.waitForFunction(()=>window.ascentGame.scene.getScene('fishing').sim.stage==='waiting');
    await shot('river',100);
    await press('Escape');
    await page.waitForFunction(()=>window.ascentGame.scene.isActive('world'));
    await page.evaluate(async()=>{
      const c=(await import('/src/game/runtime.ts')).session().core;
      c.state.player.level=2;c.state.player.pendingSkills=1;
    });
    await page.waitForFunction(()=>window.ascentGame.scene.getScene('ui').panel==='choice');
    await shot('skill',550);
    await page.mouse.click(188,398);
    await wait(300);
    await page.evaluate(async()=>{
      const s=(await import('/src/game/runtime.ts')).session();
      const w=window.ascentGame.scene.getScene('world');
      w.enterGate(s.core.state.world.gates[0].id,false);
    });
    await page.waitForFunction(()=>window.ascentGame.scene.getScene('dungeon')?.ready);
    await wait(9500);
    await shot('dungeon');
    await page.evaluate(()=>{
      const d=window.ascentGame.scene.getScene('dungeon');
      d.player.grantInvuln(0,999999);
      d.player.setPosition(d.boss.x,d.boss.y+42);
    });
    await page.waitForFunction(()=>window.ascentGame.scene.getScene('dungeon').introducingBoss);
    await shot('guardian',510);
    await page.waitForFunction(()=>!window.ascentGame.scene.getScene('dungeon').introducingBoss);
    await page.evaluate(()=>{
      const d=window.ascentGame.scene.getScene('dungeon');
      d.boss.hp=Math.floor(d.boss.def.hp*.23);
    });
    await page.waitForFunction(()=>window.ascentGame.scene.getScene('dungeon').zones.length===7);
    await shot('battle',270);
    await page.evaluate(async()=>{
      const d=window.ascentGame.scene.getScene('dungeon');
      const s=(await import('/src/game/runtime.ts')).session();
      d.hitMonster(d.boss,99999,{},s.core.derivedStats());
    });
    await wait(600);
    for(let i=0;i<8 && await page.evaluate(()=>window.ascentGame.scene.getScene('ui').panel==='choice');i++){
      await page.mouse.click(188,398);
      await wait(550);
    }
    await page.evaluate(()=>{
      const d=window.ascentGame.scene.getScene('dungeon');
      d.player.setPosition(d.nextPortal.x*16+8,d.nextPortal.y*16+8);
    });
    await wait(250);
    await press('e');
    await page.waitForFunction(()=>window.ascentGame.scene.getScene('ui').panel==='path');
    await shot('descent');
    if(errors.length)throw Error(errors.join('; '));
    console.log('Store candidates captured in '+dir);
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
