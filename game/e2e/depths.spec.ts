import { expect, test } from '@playwright/test';
import { click, settle, startGame, tap } from './start';

test('five floors, locked vaults, persistent treasure and final exit', async ({page}) => {
  test.setTimeout(180_000); // the longest test: five floors, five bosses and two reloads
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  const url='/src/game/runtime.ts';
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('world')?.player);
  await page.evaluate(async url=>{
    const s=(await import(url)).session();
    const w=(globalThis as any).ascentGame.scene.getScene('world');
    w.enterGate(s.core.state.world.gates[0].id,false);
  },url);
  const interact = async (key:string)=>{
    await page.evaluate(key=>{
      const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
      const p=d.chests.find((c:any)=>c.kind===key) ?? d[key];
      d.player.setPosition(p.x*16+8,p.y*16+8);
      d.player.grantInvuln(0,999999);
    },key);
    await settle(page, 150);
    await tap(page, 'e', 120);
    await settle(page, 170);
  };
  const active=()=>page.evaluate(async url=>(await import(url)).session().core.state.world.activeGate,url);
  // Gear dropped by boss adds (10% a kill), counted so the vault checks stay exact.
  let extra=0;
  for(let i=1;i<=5;i++){
    await page.waitForFunction(i=>{
      const d=(globalThis as any).ascentGame?.scene.getScene('dungeon');
      return d?.ready && d.floor===i;
    },i);
    expect(await page.evaluate(()=>{
      const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
      return !d.boss.visible && !d.liveMonsters().includes(d.boss);
    })).toBe(true);
    await interact('cache');
    await interact('vault');
    // Sealed in: the boss's entrance is playing, or already over on a slow machine.
    await page.waitForFunction(()=>{
      const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
      return d.introducingBoss || d.barrier;
    });
    if(i===1){
      await settle(page, 450);
      await page.screenshot({path:test.info().outputPath('entrance.png')});
      await page.reload();
  await startGame(page);
    }
    await page.waitForFunction(()=>{
      const d=(globalThis as any).ascentGame?.scene.getScene('dungeon');
      return d?.ready && d.barrier && !d.introducingBoss && d.boss?.visible;
    });
    expect(await page.evaluate(()=>{
      const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
      return d.arena.doors.length>0 && d.arena.doors.every(({x,y}:any)=>d.grid.tiles[y][x]==='rock' && d.layer.getTileAt(x,y).collides);
    })).toBe(true);
    await interact('vault');
    expect((await active()).opened).toEqual(['cache']);
    if(i===1){
      await page.evaluate(()=>{
        const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
        d.boss.hp=d.boss.def.hp/4;
        d.player.setPosition(d.boss.x,d.boss.y+42);
      });
      await page.waitForFunction(()=>{
        const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
        return d.finalPhase && d.zones.length===7;
      });
    }
    extra+=await page.evaluate(async url=>{
      const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
      const s=(await import(url)).session();
      const stats=s.core.derivedStats();
      d.hitMonster(d.boss,99999,{},stats);
      const before=s.core.state.world.activeGate.loot.gear.length;
      // The B1 rank boss (Slime King) splits at half HP; the arena opens once its slimelings are gone too.
      for(const m of [...d.adds])if(m.active)d.hitMonster(m,99999,{},stats);
      return s.core.state.world.activeGate.loot.gear.length-before;
    },url);
    expect(await page.evaluate(()=>{
      const d=(globalThis as any).ascentGame.scene.getScene('dungeon');
      return !d.barrier && d.arena.doors.every(({x,y}:any)=>d.grid.tiles[y][x]==='cave' && !d.layer.getTileAt(x,y).collides);
    })).toBe(true);
    // Boss XP may earn one or more picks. Finish each before opening the vault.
    const pending = () => page.evaluate(async url =>
      (await import(url)).session().core.state.player.pendingSkills ?? 0, url);
    for (let n=await pending(); n>0; n--) {
      await page.waitForFunction(()=>{
        const game=(globalThis as any).ascentGame;
        const ui=game.scene.getScene('ui');
        return game.scene.isPaused('dungeon') && ui.panel==='choice' && ui.time.now>=ui.choiceReady;
      });
      await click(page, 188,398);
      await expect.poll(pending).toBe(n-1);
    }
    await interact('vault');
    const a=await active();
    expect(a.opened).toEqual(['cache','vault']);
    expect(a.loot.gear.filter((g:any)=>!g.locked)).toHaveLength(i*2+extra);
    expect(a.loot.gear.filter((g:any)=>g.locked && g.rarity==='legendary')).toHaveLength(i);
    if(i===2){
      await page.reload();
      await startGame(page);
      await page.waitForFunction(()=>!!(globalThis as any).ascentGame?.scene.getScene('dungeon')?.nextPortal);
      await interact('vault');
      expect((await active()).loot).toEqual(a.loot);
    }
    if(i===5) expect(await page.evaluate(()=>(globalThis as any).ascentGame.scene.getScene('dungeon').nextPortal)).toBeNull();
    await interact(i===5?'clearPortal':'nextPortal');
    if(i<5){
      const atChoice=()=>page.waitForFunction(()=>(globalThis as any).ascentGame.scene.getScene('ui').panel==='path');
      await atChoice();
      if(i===1){
        await tap(page, 'Escape', 100);
        expect((await active()).floor??1).toBe(1);
        await interact('nextPortal');
        await atChoice();
      }
      await tap(page, String(Math.min(i,3)), 100);
      await expect.poll(async()=> (await active()).path).toBe(['haven','storm','wager','wager'][i-1]);
    }
  }
  expect(await active()).toBeNull();
  expect(await page.evaluate(async url=>(await import(url)).session().core.state.inventory.gear.length,url)).toBe(15+extra);
  expect(errors).toEqual([]);
});
