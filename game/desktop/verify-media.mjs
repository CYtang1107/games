import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';

const root='output/playwright';
const sizes={header:[920,430],main:[1232,706],small:[462,174],vertical:[748,896],
  library:[600,900],hero:[3840,1240],logo:[1280,472],'library-header':[920,430],shortcut:[256,256]};
function verifyPng(path,size,transparent){
  const image=PNG.sync.read(fs.readFileSync(path));
  assert.deepEqual([image.width,image.height],size,path);
  let alpha=false;
  for(let j=3;j<image.data.length;j+=4)if(!image.data[j]){alpha=true;break;}
  assert.equal(alpha,transparent,path);
}
for(const [name,size] of Object.entries(sizes))
  verifyPng(root+'/steam-art/'+name+'.png',size,['logo','shortcut'].includes(name));
for(const name of ['guardian','battle','descent','village','dungeon','river','skill'])
  verifyPng(root+'/store/'+name+'.png',[1920,1080],false);
function probe(path){
  return JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',root+'/'+path])).streams;
}
const [icon]=probe('steam-art/community.jpg');
assert.deepEqual([icon.width,icon.height],[184,184]);
const [video,audio]=probe('Ascent-Gameplay.mp4');
assert.deepEqual([video.width,video.height,video.codec_name,video.r_frame_rate],[1920,1080,'h264','30/1']);
assert.deepEqual([audio.codec_name,audio.channels],['aac',2]);
assert(Math.abs(Number(video.duration)-Number(audio.duration))<1/30);
assert(video.duration>=24 && video.duration<=40);
console.log('Checked 10 artwork files, 7 screenshots and '+video.duration+'s of gameplay.');
