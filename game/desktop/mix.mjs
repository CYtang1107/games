// Assemble native-resolution frames into an integer-scaled, 30 fps trailer.
// Music and effects are rendered from Ascent's own synth. Gameplay cues keep their frame times.
import {createServer} from 'vite';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

const dir='output/playwright/trailer',fps=30,rate=44100;
const counts=JSON.parse(readFileSync(dir+'/counts.json'));
const sounds=JSON.parse(readFileSync(dir+'/sounds.json'));
const server=await createServer({server:{middlewareMode:true,hmr:false},logLevel:'error'});
try{
  const {SONGS,renderSong}=await server.ssrLoadModule('/src/audio/music.ts');
  const {SOUNDS}=await server.ssrLoadModule('/src/audio/sounds.ts');
  const {renderVoices}=await server.ssrLoadModule('/src/audio/synth.ts');
  const order=['intro','duel','skills','open','paths','frost','home','cast','fish','dragon','title'];
  const at={},lines=['ffconcat version 1.0'];
  let frames=0;
  for(const name of order){
    assert(counts[name]>0,name);
    at[name]=frames;
    for(let i=0;i<counts[name];i++){
      lines.push('file '+name+'-'+String(i).padStart(3,'0')+'.png','option framerate 30','duration 0.03333333333333');
      frames++;
    }
  }
  writeFileSync(dir+'/cut.txt',lines.join('\n')+'\n');
  const samples=frame=>Math.round(frame*rate/fps);
  const out=new Float32Array(samples(frames));
  const boss=renderSong(SONGS.boss,rate),day=renderSong(SONGS.day,rate);
  for(const [start,end,track] of [[0,at.home,boss],[at.home,at.dragon,day],[at.dragon,frames,boss]]){
    const a=samples(start),b=samples(end);
    for(let j=a;j<b;j++){
      const gain=Math.min(1,(j-a)/2200,(b-j)/(end===frames?32000:7500));
      out[j]+=track[(j-a)%track.length]*gain*.59;
    }
  }
  const prev={};
  for(const {clip,frame,id} of sounds){
    if(!(clip in at))continue;
    const start=samples(at[clip]+frame);
    if(Math.abs(start-(prev[id]??-rate))<rate*.055)continue;
    prev[id]=start;
    const effect=renderVoices(SOUNDS[id],rate);
    for(let j=0;j<effect.length && j+start<out.length;j++)out[j+start]+=effect[j]*.71;
  }
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(1.4*out[i]);
  writeFileSync(dir+'/mix.f32',Buffer.from(out.buffer));
  const build=spawnSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',dir+'/cut.txt',
    '-f','f32le','-ar',String(rate),'-ac','1','-i',dir+'/mix.f32',
    '-vf','scale=1920:1080:flags=neighbor,setsar=1,fade=t=out:st='+((frames-14)/fps)+':d=0.45',
    '-r',String(fps),'-c:v','libx264','-crf','14','-pix_fmt','yuv420p','-preset','fast',
    '-af','loudnorm=I=-16:TP=-1.5:LRA=10','-ar','48000','-ac','2','-c:a','aac','-b:a','192k','-movflags','+faststart',
    'output/playwright/Ascent-Gameplay.mp4'],{stdio:'inherit'});
  if(build.error)throw build.error;
  assert.equal(build.status,0);
  console.log('Trailer frames',frames,at);
}finally{await server.close()}
