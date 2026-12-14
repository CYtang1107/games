const {app,BrowserWindow,protocol,session,dialog}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');

// A stable local origin keeps the same saves when Steam moves the install directory.
protocol.registerSchemesAsPrivileged([{scheme:'ascent',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
const root=path.join(__dirname,'dist');
const mime={'.html':'text/html','.png':'image/png','.js':'text/javascript','.css':'text/css'};
async function localAsset(request){
  const url=new URL(request.url);
  const file=url.pathname.slice(1);
  const type=mime[path.extname(file)];
  if(url.host!=='game'||!type||! /^(index\.html|ascent\.png|(art|assets)\/[a-zA-Z0-9_.-]+)$/.test(file))
    return new Response(null,{status:404});
  try{
    return new Response(await fs.readFile(path.join(root,file)),{headers:{
      'Content-Type':type,
      'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-src 'none'",
    }});
  }catch{return new Response(null,{status:404});}
}
let win;
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(win){win.restore();win.focus();}});
  app.whenReady().then(async()=>{
    protocol.handle('ascent',localAsset);
    session.defaultSession.setPermissionRequestHandler((_wc,_permission,reply)=>reply(false));
    win=new BrowserWindow({
      icon:path.join(root,'ascent.png'),useContentSize:true,width:1280,height:720,minWidth:720,minHeight:450,
      backgroundColor:'#091126',show:false,title:'Ascent',
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false},
    });
    win.removeMenu();
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',e=>e.preventDefault());
    win.webContents.on('before-input-event',(e,input)=>{
      if(input.type==='keyDown'&&!input.isAutoRepeat&&(input.key==='F11'||(input.alt&&input.key==='Enter'))){
        e.preventDefault();
        win.setFullScreen(!win.isFullScreen());
      }
    });
    win.once('ready-to-show',()=>win.show());
    await win.loadURL('ascent://game/index.html');
  }).catch(error=>{dialog.showErrorBox('Ascent',error.message);app.quit();});
  app.on('window-all-closed',()=>app.quit());
}
