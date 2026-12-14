import * as T from '../vendor/three.module.min.js';
import {habitat,eye} from './habitat.js';
import {animal,populate} from './wildlife.js';
import {roster} from './roster.js';
import {species} from './species.js';
import {headset} from './xr.js';

const $=id=>document.getElementById(id);
const {clamp,smoothstep,damp}=T.MathUtils;
const canvas=$('scene'), scene=new T.Scene(), camera=new T.PerspectiveCamera(49,1,.03,850);
const seat=new T.Group();
seat.position.y=eye;
seat.add(camera);
scene.add(seat);
let renderer;
try {renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}
catch(error){$('status').textContent='This safari needs WebGL 2. Enable hardware acceleration and reload.';throw error;}
renderer.setPixelRatio(Math.min(1.75,devicePixelRatio));
renderer.xr.enabled=true;
renderer.xr.setReferenceSpaceType('local');
const park=habitat(scene,renderer);
const studyBackground=document.createElement('canvas');
studyBackground.width=studyBackground.height=512;
const ctx=studyBackground.getContext('2d');
const gradient=ctx.createRadialGradient(256,182,15,256,182,345);
gradient.addColorStop(0,'#508383');
gradient.addColorStop(.7,'#1c4447');
gradient.addColorStop(1,'#0c282e');
ctx.fillStyle=gradient;ctx.fillRect(0,0,512,512);
const studioVR=new T.Color(0x143236), light=new T.CanvasTexture(studyBackground);
light.colorSpace=T.SRGBColorSpace;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let current=null, position=0, requested=0, busy=0, exploring=false, focused=false, frozen=motion.matches;
let group, t=0, age=0, last=0, azimuth=0, tilt=0, zoom=1, auto=true, audio=false;
let spin=-1.22, roll=.08, progress=0, routeAngle=-1.45;
let backdrop=scene.background;
const guide=$('book');
const xr=headset(renderer,scene,seat,camera,change,study,()=>toggleSound(),resize);
const count=n=>String(n).padStart(2,'0');
function resize(){
  if(renderer.xr.isPresenting)return;
  camera.aspect=innerWidth/innerHeight;
  renderer.setSize(innerWidth,innerHeight,false);
  updateFov();
}
function updateFov(){
  const fov=clamp(49/Math.min(1,camera.aspect**.48),49,71);
  camera.fov=fov/(focused?1:zoom);
  camera.updateProjectionMatrix();
}
resize();
addEventListener('resize',resize);
function center(){
  azimuth=0;tilt=0;zoom=1;auto=true;
  spin=current?.id==='african-monarch'||current?.id==='mopane-emperor-moth' ? -.16 : -1.22;
  roll=current?.id==='african-monarch'||current?.id==='mopane-emperor-moth' ? .9 : .08;
  updateFov();
}

let sound;
function speak(){
  if(!window.speechSynthesis)return;
  speechSynthesis.cancel();
  if(!audio||!current||guide.open)return;
  const n=species[current.id];
  const voice=new SpeechSynthesisUtterance(n.name+'. '+n.note);
  voice.lang='en-US';voice.rate=.92;
  speechSynthesis.speak(voice);
}
function toggleSound(){
  audio=!audio;
  $('audio').setAttribute('aria-pressed',audio);
  $('audio').setAttribute('aria-label',audio?'Mute narration and wind':'Play narration and wind');
  if(audio && !sound && window.AudioContext){
    sound=new AudioContext();
    const buffer=sound.createBuffer(1,sound.sampleRate*6,sound.sampleRate);
    const noise=buffer.getChannelData(0);
    for(let i=0;i<noise.length;i++)noise[i]=2*Math.random()-1;
    const air=sound.createBufferSource(), filter=sound.createBiquadFilter(), gain=sound.createGain();
    air.buffer=buffer;air.loop=true;filter.frequency.value=570;gain.gain.value=.15;
    air.connect(filter).connect(gain).connect(sound.destination);air.start();
  }
  if(audio)sound?.resume();else sound?.suspend();
  speak();refresh();
}
$('audio').onclick=toggleSound;
$('fullscreen').hidden=!document.fullscreenEnabled;
$('fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{$('status').textContent='Open the full page for fullscreen mode.';}
};
function pause(){
  frozen=!frozen;
  $('pause').setAttribute('aria-pressed',frozen);
  $('pause').title=frozen?'Resume':'Pause';
  $('pause').setAttribute('aria-label',$('pause').title);
}
$('pause').onclick=pause;
if(frozen){frozen=false;pause();}
function refresh(){
  $('intro').hidden=exploring;
  $('visit').hidden=!exploring;
  $('hint').hidden=exploring;
  $('inspect').querySelector('span').textContent=focused?'Jeep view':'Close-up';
  if(!current)return;
  const item=species[current.id];
  const label=focused?(current.height<.5?'Magnified':'Close-up'):'Field note';
  $('count').textContent=label+'  '+count(position+1)+' / '+roster.length;
  $('title').textContent=item.name;
  $('fact').textContent=item.note;
  $('credit').textContent=item.latin+' ↗';
  $('credit').href=item.source;
  $('credit').title='Read the source for this observation';
  xr.card(item,position,focused,audio);
  [...$('grid').children].forEach((b,i)=>b.setAttribute('aria-current',i===position));
}
function study(){
  if(!current)return;
  exploring=true;
  focused=!focused;
  if(!focused && current.height<.48){
    select(0);return;
  }
  center();refresh();
}
$('inspect').onclick=study;
$('find').onclick=center;
$('prev').onclick=()=>change(-1);
$('next').onclick=()=>change(1);
$('begin').onclick=()=>{
  exploring=true;center();refresh();speak();
};
function change(delta){select(requested+delta);}
async function select(n,landing=false){
  const turn=++busy;
  requested=(n%roster.length+roster.length)%roster.length;
  const id=roster[requested];
  if(!landing)exploring=true;
  if(guide.open)guide.close();
  $('status').textContent='Finding '+species[id].name.toLowerCase()+'…';
  try{
    if(id!==current?.id){
      const model=await animal(id);
      if(turn!==busy){model.dispose();return;}
      current?.dispose();
      current=model;scene.add(model.parent);
    }
    position=requested;
    age=0;progress=0;routeAngle=-1.45;
    focused=current.height<.48;
    center();refresh();
    if(exploring)speak();
    $('status').textContent='';
    if(!group)group=populate(park.field);
  }catch(err){
    if(turn!==busy)return;
    console.error(err);
    $('status').textContent='Could not load '+species[id].name+'. Choose another animal or tap to retry.';
    $('status').style.pointerEvents='auto';
    $('status').onclick=()=>select(requested);
  }
}
roster.forEach((id,i)=>{
  const b=document.createElement('button');
  const icon=document.createElement('i');
  icon.setAttribute('aria-hidden','true');
  icon.style.backgroundPosition=(i%7)/6*100+'% '+Math.floor(i/7)/4*100+'%';
  b.append(icon,species[id].name);b.dataset.id=id;
  b.onclick=()=>select(i);
  $('grid').append(b);
});
$('guide').onclick=()=>{
  if(window.speechSynthesis)speechSynthesis.cancel();
  guide.showModal();
  $('grid').children[position].scrollIntoView({block:'center',behavior:'instant'});
};
$('close').onclick=()=>guide.close();
guide.onclick=e=>{if(e.target===guide && !guide.matches(':hover'))guide.close();};

const hit=new T.Raycaster(), pointers=new Map();
let gesture;
function gap(){
  const [a,b]=pointers.values();
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
}
function scale(k){zoom=clamp(zoom*k,.74,focused?3.5:2.8);updateFov();}
function turnView(dx,dy){
  if(focused){spin+=dx*.009;roll=clamp(roll+dy*.009,-1.55,1.55);}
  else{auto=false;azimuth+=dx*.005;tilt=clamp(tilt+dy*.004,-1.38,1.37);}
}
canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  gesture={moved:pointers.size>1,travel:0};
};
canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return;
  const old=pointers.get(e.pointerId),dx=e.clientX-old.x,dy=e.clientY-old.y;
  const sep=pointers.size===2?gap():null;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(sep){scale(gap()/sep);return;}
  gesture.travel+=Math.hypot(dx,dy);
  if(gesture.travel>5){gesture.moved=true;turnView(dx,dy);}
};
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
canvas.onpointerup=e=>{
  if(gesture?.moved||!current)return;
  if(focused){zoom=zoom>1.1?1:1.65;return;}
  hit.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-2*e.clientY/innerHeight),camera);
  const targets=[current,...(group?.others??[])];
  const found=targets.find(a=>hit.intersectObject(a.parent,true).some(i=>i.object.isSkinnedMesh));
  if(found===current)study();
  else if(found)select(roster.indexOf(found.id));
};
canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.001));};
addEventListener('keydown',e=>{
  if(guide.open||renderer.xr.isPresenting)return;
  if(e.key==='ArrowRight')change(1);
  else if(e.key==='ArrowLeft')change(-1);
  else if(e.key==='ArrowUp')scale(1.1);
  else if(e.key==='ArrowDown')scale(1/1.1);
  else if(e.key==='Home')center();
  else if(e.key==='Escape'){if(focused)study();else{exploring=false;select(0,true);}}
  else if(e.key.toLowerCase()==='g')$('guide').click();
  else if(e.key.toLowerCase()==='c')study();
  else if(e.code==='Space'&&e.target.tagName!=='BUTTON')pause();
  else return;
  e.preventDefault();
});
const initial=roster.indexOf(location.hash.slice(1));
select(Math.max(0,initial),initial<0);

function encounter(dt,vr){
  const {parent,display,pool,extent,height,rig}=current;
  const span=Math.max(extent.z,extent.x,height);
  display.position.set(0,0,0);display.rotation.set(0,0,0);parent.scale.setScalar(1);
  pool.visible=!focused;
  if(focused){
    const room=vr?1.45:2*2.25*Math.tan(camera.fov*Math.PI/360);
    const narrow=!vr && camera.aspect<1;
    const factor=vr?room/span:Math.min(room*(narrow?.38:.58)/height,room*camera.aspect*.75/span)*zoom;
    parent.scale.setScalar(factor);
    display.position.y=-height*.5;
    parent.position.set(0,eye+(vr?.05:room*(narrow?.109:.085)),-2.25);
    parent.rotation.set(roll,spin,0,'XYZ');
    rig.update(t,0);
    return;
  }
  age+=dt;
  const walk=rig.stride>0;
  const portrait=!vr&&camera.aspect<1;
  const viewingWidth=vr?1.17:Math.tan(camera.fov*Math.PI/360)*zoom*camera.aspect;
  const range=Math.max(4.4,height*2.52,extent.z/(viewingWidth*(portrait?1.07:1.28)));
  const speed=rig.stride*height/rig.period;
  // Cross the frame, slow into a rest, then turn on a short arc. The
  // travelled distance matches the length of a planted-foot cycle.
  const limit=Math.min(1.9,(portrait?.175:.29)*range*viewingWidth);
  const crossTime=2*limit/Math.max(speed,.01);
  let weight=0;
  if(walk){
    const half=crossTime+6.8;
    const beat=(age+crossTime*.5)%(half*2);
    const u=beat%half;
    const sign=beat<half?1:-1;
    const ramp=Math.min(.48,crossTime*.2);
    const travel=Math.min(crossTime+ramp,u);
    weight=smoothstep(travel,0,ramp)*(1-smoothstep(travel,crossTime,crossTime+ramp));
    const ease=x=>x*x*x*(1-.5*x);
    const distance=travel<ramp?ramp*ease(travel/ramp):
      travel<crossTime?travel-ramp*.5:crossTime-ramp*ease((crossTime+ramp-travel)/ramp);
    progress=sign*(limit-distance*speed);
    const turn=smoothstep(u,half-2.6,half-.2);
    routeAngle=-sign*1.46*(1-2*turn);
    weight+=Math.sin(turn*Math.PI)*.45;
  }
  const home=!exploring&&!vr;
  const offset=home&&!portrait?range*viewingWidth*.33:0;
  const x=offset+progress;
  current.stand(x,-range-.11*progress,walk?routeAngle:-1.13);
  rig.update(t,weight);
  if(!vr&&auto){
    azimuth=0;
    const pitch=Math.atan2(height*.5-eye,range);
    tilt=clamp(pitch+(portrait?-.119:(home?.085:.01)),-.5,.26);
  }
}
let inView=true;
new IntersectionObserver(([entry])=>inView=entry.isIntersecting).observe(canvas);
renderer.setAnimationLoop(now=>{
  const vr=renderer.xr.isPresenting;
  if(!vr&&(!inView||document.hidden))return;
  const dt=frozen||guide.open?0:clamp((now-last)*.001,0,.0625);
  last=now;t+=dt;
  park.field.visible=!focused;
  scene.background=focused?(vr?studioVR:light):backdrop;
  if(!focused){park.update(t);group?.update(t);}
  if(current)encounter(dt,vr);
  if(!vr){
    camera.position.set(0,0,0);
    camera.rotation.set(focused?0:tilt,focused?0:azimuth,0,'YXZ');
  }else xr.update();
  renderer.render(scene,camera);
});
