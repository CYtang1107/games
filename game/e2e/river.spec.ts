import { startGame } from './start';
import {expect,test} from '@playwright/test';
test('river casting and landing, passive, batch sell and ten draws',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  const url='/src/game/runtime.ts';
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  const click=async(x:number,y:number)=>{await page.mouse.click(x*2,y*2);await page.waitForTimeout(180);};
  await page.evaluate(()=>{
    const w=(globalThis as any).ascentGame.scene.getScene('world');
    for(let y=1;y<w.map.height-1;y++){
      const x=w.map.tiles[y].findIndex((k:string,i:number)=>k==='water' && w.map.tiles[y][i-1]==='grass');
      if(x>0){w.player.setPosition(x*16-8,y*16+8);w.player.facing.set(1,0);return;}
    }
    throw Error('no bank');
  });
  await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('ui').cycleLang());
  await page.waitForTimeout(250);
  await page.keyboard.press('e',{delay:100});
  const stage=(name:string)=>page.waitForFunction(name=>(globalThis as any).ascentGame.scene.getScene('fishing')?.sim?.stage===name,name,{timeout:16000});
  await stage('ready');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>(globalThis as any).ascentGame.scene.isActive('world'));
  await page.waitForTimeout(220);
  await page.keyboard.press('e',{delay:100});
  await page.waitForFunction(()=>(globalThis as any).ascentGame.scene.isActive('fishing'));
  await stage('ready');
  await page.keyboard.press('Space',{delay:240});
  await stage('waiting');
  await page.screenshot({path:test.info().outputPath('river.png')});
  await stage('bite');
  await page.mouse.down();
  await stage('fight');
  for(let i=0;i<14;i++){
    const state=await page.evaluate(()=>{
      const a=(globalThis as any).ascentGame.scene.getScene('fishing').sim;
      return {stage:a.stage,tension:a.tension};
    });
    if(state.stage!=='fight')break;
    if(state.tension>.58)await page.mouse.up();else if(state.tension<.45){await page.mouse.up();await page.mouse.down();}
    await page.waitForTimeout(380);
  }
  await page.mouse.up();
  await stage('caught');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>(globalThis as any).ascentGame.scene.isActive('world'));
  await page.evaluate(async url=>{
    const s=(await import(url)).session();
    if(!s.core.state.player.masteries.fishing.xp)throw Error('no fishing XP');
    s.core.state.player.level=2;s.core.state.player.pendingSkills=1;
    s.core.state.inventory.materials.copper=13;
    s.core.state.loot.essence=40;
  },url);
  await page.waitForTimeout(550);
  await page.screenshot({path:test.info().outputPath('choice.png')});
  await click(386,199);
  await page.keyboard.press('Tab');
  await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('ui').showSystemTab('passive'));
  await page.waitForTimeout(180);
  await page.screenshot({path:test.info().outputPath('passive.png')});
  await page.keyboard.press('Escape');
  const read=()=>page.evaluate(async url=>{
    const st=(await import(url)).session().core.state;
    return [st.player.passives?.angler,st.loot.essence,st.inventory.materials.copper,st.inventory.gear.length];
  },url);
  expect(await read()).toEqual([1,40,13,0]);
  await page.evaluate(()=>(globalThis as any).ascentGame.events.emit('openTown','merchant'));
  await click(190,76);await click(420,198);
  await page.screenshot({path:test.info().outputPath('sell.png')});
  await click(340,222);
  expect(await read()).toEqual([1,44,1,0]);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>(globalThis as any).ascentGame.events.emit('openDraw'));
  await click(134,225);
  await page.waitForTimeout(2300);
  expect(await read()).toEqual([1,17,1,10]);
  await page.screenshot({path:test.info().outputPath('ten.png')});
  expect(errors).toEqual([]);
});