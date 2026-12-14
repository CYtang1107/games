// Use an isolated profile to verify a packaged desktop build without touching a player's save.
const { _electron:electron }=require('playwright');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ascent-playtest-'));
const executablePath=path.resolve(process.argv[2],'Ascent.exe');
async function visit(reopen){
  const app=await electron.launch({executablePath,args:['--user-data-dir='+profile],timeout:20000});
  try{
    const win=await app.firstWindow({timeout:15000});
    win.on('pageerror',e=>console.error(e.message));
    win.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())});
    await win.waitForSelector('canvas',{timeout:10000});
    await win.bringToFront();
    await win.waitForTimeout(2300);
    assert.equal(await win.evaluate(()=>location.protocol),'ascent:');
    if(reopen)assert.equal(await win.evaluate(()=>localStorage.getItem('ascent.guide')),'0');
    if(reopen){
      const original=await win.evaluate(()=>localStorage.getItem(localStorage.getItem('ascent.save.latest')));
      await win.keyboard.press('2',{delay:100});
      await win.waitForFunction(()=>localStorage.getItem('ascent.activeHero')==='2',null,{timeout:5000});
      await win.keyboard.press('Enter',{delay:120});
      await win.waitForFunction(()=>!!localStorage.getItem('hero2.ascent.save.latest'),null,{timeout:6000});
      assert.equal(await win.evaluate(()=>localStorage.getItem(localStorage.getItem('ascent.save.latest'))),original);
      await win.reload();
      await win.waitForSelector('canvas');
      await win.waitForTimeout(1900);
      await win.keyboard.press('1',{delay:100});
      await win.waitForFunction(()=>localStorage.getItem('ascent.activeHero')==='1',null,{timeout:5000});
      console.log('Verified separate hero saves and switching back to the original profile');
    }
    await win.keyboard.press('Enter',{delay:120});
    await win.waitForFunction(()=>!!localStorage.getItem('ascent.save.latest'),null,{timeout:9000});
    await win.waitForTimeout(500);
    if(!reopen){
      await win.bringToFront();
      await win.keyboard.press('Escape',{delay:150});
      await win.waitForTimeout(500);
      const b=await win.locator('canvas').boundingBox();
      await win.mouse.click(b.x+b.width*.15,b.y+b.height*176/270);
      await win.waitForTimeout(600);
      if(!await win.evaluate(()=>localStorage.getItem('ascent.guide'))){
        // Losing focus pauses the desktop game. Escape may already have resumed it.
        await win.keyboard.press('Escape',{delay:100});
        await win.waitForTimeout(400);
        await win.mouse.click(b.x+b.width*.15,b.y+b.height*176/270);
      }
      await win.waitForFunction(()=>localStorage.getItem('ascent.guide')==='0',null,{timeout:5000});
      await app.evaluate(({BrowserWindow})=>{
        const w=BrowserWindow.getAllWindows()[0];
        w.focus();
        w.webContents.sendInputEvent({type:'keyDown',keyCode:'F11'});
        w.webContents.sendInputEvent({type:'keyUp',keyCode:'F11'});
      });
      await win.waitForTimeout(500);
      assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()),true);
    }
    assert.equal(await win.evaluate(()=>typeof window.require),'undefined');
    console.log(reopen?'Reopened desktop save':'New desktop save, pause, fullscreen');
  }finally{await app.close()}
}
visit(false).then(()=>visit(true)).catch(err=>{console.error(err);process.exitCode=1});
