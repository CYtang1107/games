import {SphereGeometry} from 'three'
const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d')
const layer=()=>document.createElement('canvas')
const sky=layer(),ghost=layer()
let w,h,u,stage,yaw,pitch,hold,won,drag,audio,sound=false
const stages=[
 [0,0,1.05,0,'The stars forgot the shape of a whale.'],
 [-.74,.52,.6,-.48,'She remembers the sea. Can you show her the sky?'],
 [.9,-.58,-.65,.55,'One last song will wake the calf.']
]
const stars=[]
const gold=0xe89e42,teal=0x148ca1,navy=0x234075,ivory=0xffe1a0
// Build a faceted brass and blue enamel sky whale, nose pointing left.
const model=new Group()
function piece(x,y,z,a,b,c,color,roll=0,tilt=0,glow=false){
 const geometry=new SphereGeometry(1,32,20)
 const mesh=new Mesh(geometry,new MeshStandardMaterial({color,flatShading:true,emissive:glow?color:0}))
 mesh.position.set(x,y,z)
 mesh.scale.set(a,b,c)
 mesh.rotation.set(tilt,0,roll)
 model.add(mesh)
}
piece(-.62,0,0,1.66,.86,.85,teal)
piece(-.82,-.26,0,1.46,.64,.78,ivory)
piece(-.93,-.12,0,1.41,.45,.89,navy)
piece(-.81,.17,0,1.49,.7,.89,teal)
piece(.52,.08,0,1.2,.61,.63,navy,.09)
piece(1.35,.27,0,.93,.31,.35,teal,.33)
piece(1.96,.64,0,.64,.19,.22,gold,.73)
piece(.18,.75,0,.17,.45,.09,gold,.64)
for(const s of [-1,1]){
 piece(2.26,.95,s*.49,.32,.12,.77,teal,.47,-s*.28)
 piece(-.36,-.34,s*1.04,.31,.84,.14,navy,.84,s*.62)
 piece(-.08,-.585,s*1.29,.23,.48,.15,gold,.84,s*.62)
 piece(-1.51,.04,s*.76,.16,.16,.085,gold)
 piece(-1.51,.04,s*.82,.12,.12,.065,0x081229)
 piece(-1.54,.07,s*.88,.052,.052,.035,0xfff8b0,0,0,true)
 for(let i=0;i<5;i++)piece(-.87+i*.23,.4+Math.sin(i)*.06,s*(.85-i*.044),.042,.049,.04,ivory,0,0,true)
}
for(const [x,y,r] of [[-.26,.02,.89],[.71,.1,.64],[1.37,.28,.37]]){
 piece(x,y,0,.092,r,r+.01,gold,.12)
}
import {Scene, WebGLRenderer, OrthographicCamera, Mesh, Group, MeshStandardMaterial, MeshBasicMaterial, DirectionalLight, HemisphereLight} from 'three'
const renderer=new WebGLRenderer({alpha:true,antialias:true})
const scene=new Scene(), camera=new OrthographicCamera(-3,3,3,-3,.1,20)
camera.position.z=8
const sun=new DirectionalLight(0xffecc6,2.6)
sun.position.set(-4,8,5)
scene.add(sun,new HemisphereLight(0xccefff,0xffb2bc,1.6))

scene.add(model)
const maskMat=new MeshBasicMaterial({color:0xffce74})
function whale(g,x,y,size,a,b,mask=false){
 const side=Math.ceil(6*u)
 if(renderer.domElement.width!==side)renderer.setSize(side,side,false)
 model.rotation.set(0,a,b,'ZYX')
 scene.overrideMaterial=mask?maskMat:null
 renderer.render(scene,camera)
 g.drawImage(renderer.domElement,x-3*size,y-3*size,6*size,6*size)
}

function target(){
 const g=ghost.getContext('2d')
 g.clearRect(0,0,w,h)
 if(u && !won)whale(g,w/2,h*.51,u,stages[stage][0],stages[stage][1],true)
}
function resize(){
 w=innerWidth;h=innerHeight;u=Math.min(w/6.4,h/6.6)
 for(const c of [canvas,sky,ghost]){c.width=w;c.height=h}
 const g=sky.getContext('2d')
 const bg=g.createLinearGradient(0,0,0,h)
 ;['#060d23','#122452','#245480','#db9477','#121834'].forEach((v,i)=>bg.addColorStop(i/4,v))
 g.fillStyle=bg;g.fillRect(0,0,w,h)
 stars.length=0
 for(let i=0;i<w*h/2000;i++)stars.push([Math.random()*w,Math.random()*h*.72,Math.random()*2])
 for(let j=0;j<3;j++){
  g.fillStyle=['#444167','#242948','#0c162f'][j];g.beginPath();g.moveTo(0,h)
  for(let x=0;x<=w+12;x+=12)g.lineTo(x,h*(.76+j*.055-.2*Math.abs(x/w-.5)+.035*Math.sin(x/52+j*4)+.017*Math.random()))
  g.lineTo(w,h);g.fill()
 }
 g.fillStyle='#0a142c';g.fillRect(0,h*.805,w,h)
 for(let i=0;i<120;i++){g.fillStyle='#fac78d22';g.fillRect(w*(.5+(Math.random()-.5)*.35),h*(.81+Math.random()*.19),Math.random()*40,1)}
 target()
}
function note(freq){
 if(!sound)return
 const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
 osc.frequency.value=freq;osc.connect(gain).connect(audio.destination)
 gain.gain.setValueAtTime(.08,t);gain.gain.exponentialRampToValueAtTime(.0001,t+1.7)
 osc.start();osc.stop(t+1.7)
}
$('sound').onclick=()=>{
 audio??=new AudioContext();sound=!sound;$('sound').textContent=sound?'Sound on':'Sound off';note(440)
}
function start(i){
 won=i===stages.length;stage=i;hold=0;drag=null
 $('reset').textContent=won?'Replay':'Reset'
 $('chapter').textContent=won?'The sky sings again':'Memory   0'+(i+1)+'   /   03'
 $('story').textContent=won?'Two voices answer. A third calls from beneath the ice.':stages[i][4]
 $('hint').textContent=won?'Chapter Zero  ·  End':'Drag or use arrow keys to fit the golden shadow. Hold still to sing.'
 if(!won){yaw=stages[i][2];pitch=stages[i][3]}
 target()
}
$('reset').onclick=()=>start(won?0:stage)
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]}
canvas.onpointermove=e=>{
 if(!drag||won)return
 yaw=drag[2]+(e.clientX-drag[0])/u
 pitch=drag[3]-(e.clientY-drag[1])/u
}
canvas.onlostpointercapture=()=>drag=null
const keys=new Set()
onkeydown=e=>keys.add(e.key)
onkeyup=e=>keys.delete(e.key)
onblur=()=>keys.clear()
let last=0
function frame(t){
 const dt=Math.min(.06,(t-last)/1000);last=t
 ctx.drawImage(sky,0,0)
 ctx.fillStyle='#fff9de'
 for(const [x,y,r] of stars){ctx.globalAlpha=.55+.4*Math.sin(t*.002+x);ctx.fillRect(x,y,r,r)}
 ctx.globalAlpha=1
 const x=w/2,y=h*.51
 for(let i=0;i<2;i++){
  ctx.strokeStyle='#ffe1ac55';ctx.beginPath();ctx.arc(x,y,u*(1.53+i*.08),0,Math.PI*2);ctx.stroke()
 }
 if(won){
  whale(ctx,x-u*.4,y+Math.sin(t/700)*12,u*.83,.22,.19)
  whale(ctx,x+u*1.33,y+u*.89+Math.sin(t/700+1)*9,u*.38,.22,.19)
  $('meter').textContent='Reunited'
 }else{
  yaw+=(keys.has('ArrowRight')-keys.has('ArrowLeft'))*dt*1.25
  pitch+=(keys.has('ArrowUp')-keys.has('ArrowDown'))*dt*1.25
  yaw=Math.max(-1.52,Math.min(1.52,yaw));pitch=Math.max(-1,Math.min(1,pitch))
  const error=Math.hypot(yaw-stages[stage][0],pitch-stages[stage][1])
  hold=error<.11?hold+dt:0
  ctx.shadowColor='#ffbf55';ctx.shadowBlur=18;ctx.globalAlpha=.64+hold*.32
  ctx.drawImage(ghost,0,0);ctx.globalAlpha=1;ctx.shadowBlur=0
  whale(ctx,x,y,u,yaw,pitch)
  $('meter').textContent=hold?'Singing…':Math.round(100*Math.exp(-error))+'% aligned'
  if(hold){
   ctx.strokeStyle='#ffe496';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,u*1.61,-Math.PI/2,hold*2*Math.PI-Math.PI/2);ctx.stroke();ctx.lineWidth=1
   if(hold>=1){note([330,440,660][stage]);start(stage+1)}
  }
 }
 requestAnimationFrame(frame)
}
onresize=resize
start(0);resize();requestAnimationFrame(frame)



