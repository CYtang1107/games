import { expect, test } from '@playwright/test';
import { startGame } from './start';

test('enter the tower, clear floor 1, climb to floor 2 with a modifier line', async ({page}) => {
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  const url='/src/game/runtime.ts';
  const shots:string|undefined=(globalThis as any).process?.env?.TOWER_SHOTS;
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('world').enterTower());
  await page.waitForFunction(()=>{
    const d=(globalThis as any).ascentGame?.scene.getScene('dungeon');
    return d?.ready && d.towerFloor===1;
  });
  expect(await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('dungeon').hud().tower)).toBe('F1');
  // The top bar counts tower floors, not gate depths.
  await expect.poll(()=>page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('ui').status.text)).toContain('F1');
  expect(await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('ui').status.text)).not.toContain('B1/5');
  await page.evaluate(async url=>{
    const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.grantInvuln(0,999999);
    const stats=(await import(url)).session().core.derivedStats();
    for(const m of d.liveMonsters())d.hitMonster(m,99999,{},stats);
  },url);
  // Kill XP may earn skill picks; finish each so the dungeon runs again.
  const pending=()=>page.evaluate(async url=>(await import(url)).session().core.state.player.pendingSkills ?? 0,url);
  for(let n=await pending();n>0;n--){
    await page.waitForFunction(()=>{
      const game=(globalThis as any).ascentGame;
      const ui=game.scene.getScene('ui');
      return game.scene.isPaused('dungeon') && ui.panel==='choice' && ui.time.now>=ui.choiceReady;
    });
    await page.mouse.click(188,398);
    await expect.poll(pending).toBe(n-1);
  }
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame.scene.getScene('dungeon').nextPortal);
  expect(await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('dungeon').clearPortal)).toBeNull();
  await page.evaluate(()=>{
    const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
    d.player.setPosition(d.nextPortal.x*16+8,d.nextPortal.y*16+8);
  });
  await page.waitForTimeout(150);
  if(shots)await page.screenshot({path:shots+'/tower-portal.png'});
  await page.keyboard.press('e',{delay:120});
  await page.waitForFunction(()=>{
    const d=(globalThis as any).ascentGame?.scene.getScene('dungeon');
    return d?.ready && d.towerFloor===2;
  });
  expect(await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('dungeon').hud().tower)).toMatch(/^F2  \S/);
  expect(await page.evaluate(async url=>(await import(url)).session().core.state.towerBest,url)).toBe(2);
  await page.waitForTimeout(400);
  if(shots)await page.screenshot({path:shots+'/tower-floor2.png'});
  expect(errors).toEqual([]);
});
