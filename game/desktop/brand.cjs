// Pixel-art summit framed by the same teal gate as the title screen.
const {PNG}=require('pngjs');
const fs=require('node:fs');
const {Data,Resource,NtExecutable,NtExecutableResource}=require('resedit');
const {version}=require('../package.json');

function pixel(x,y){
  const a=Math.abs(x), d=Math.hypot(x,y);
  if(d>15.85)return 0;
  if(d>14.75)return 0x091428;
  if(d>13.8)return y<0?0xffda86:0xaa5736;
  if(d>12.5)return 0x182141;
  if(d>11.4)return y<0?0x86f6ea:0x27828f;
  if(y>2 && a<1+(y-2)*.46)return y>8?0x126687:0x35bdb7;
  if(y>=-5 && a<=(y+5)*.67){
    if(a>(y+5)*.67-1.4)return x<0?0xfff2b6:0xee8235;
    if(y<2 || (x<0 && y<5))return x<0?0xffce60:0xd34d2c;
    return x<0?0x9b3b3e:0x512345;
  }
  if(y>5-Math.abs(x)*.7 && y>0)return x<0?0x1d7182:0x16546c;
  if(a<.6 && Math.abs(y+8)<2 || a<2 && Math.abs(y+8)<.6)return 0xfff4ae;
  if(a===6.5 && y===-4.5 || a===8.5 && y===-1.5)return 0x89fff3;
  return y<-3?0x101530:0x202957;
}

function make(size){
  const png=new PNG({width:size,height:size});
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const p=n=>Math.floor((n+.5)*32/size)-15.5;
    const rgb=pixel(p(x),p(y));
    png.data.writeUInt32BE(rgb?rgb*256+255:0,4*(x+size*y));
  }
  return PNG.sync.write(png);
}

module.exports=function brand(filename){
  // Only modify the packaged copy. Sign the finished application separately before release.
  const exe=NtExecutable.from(fs.readFileSync(filename),{ignoreCert:true});
  const res=NtExecutableResource.from(exe);
  const images=[16,24,32,48,64,128,256].map(n=>new Data.RawIconItem(make(n),n,n,32));
  for(const group of Resource.IconGroupEntry.fromEntries(res.entries)){
    Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,images);
  }
  for(const info of Resource.VersionInfo.fromEntries(res.entries)){
    for(const lang of info.getAllLanguagesForStringValues()){
      info.setStringValues(lang,{FileDescription:'Ascent',ProductName:'Ascent',OriginalFilename:'Ascent.exe',InternalName:'Ascent',CompanyName:'CYtang1107'});
    }
    info.setFileVersion(version);
    info.setProductVersion(version);
    info.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(filename,Buffer.from(exe.generate()));
};
if(require.main===module)fs.writeFileSync('public/ascent.png',make(256));
