import * as T from '../vendor/three.module.min.js';
import {habitat,eye} from './habitat.js';
import {animal,populate} from './wildlife.js';
import {roster} from './roster.js';
import {species} from './species.js';
import {headset} from './xr.js';

import {createDrive} from './drive.js';
import {createControls} from './controls.js';
import {fieldGuide} from './guide.js';

const $=id=>document.getElementById(id);
const {clamp}=T.MathUtils;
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
let group, t=0, last=0, azimuth=0, tilt=0, zoom=1, auto=true, audio=false;
let spin=-1.22, roll=.08;
let pending=null, manual=false, menu=false, gripping=false, lockThrottle=false, loading=false;
let stats={};
const controls=createControls(seat);
const road=createDrive(park.landscape);
const notebook=fieldGuide(select);
let backdrop=scene.background;
const guide=$('book');
const xr=headset(renderer,scene,seat,camera,change,study,toggleSound,resize,{
  select, togglePause:pause, isPaused:()=>frozen, isDrivingGesture:()=>gripping,
  onMenu(open){menu=open;releaseInputs();},
  getTrip:()=>({driving:road.driving,manual,speed:stats.speed||0,distance:stats.distance||0,
    label:pending?species[pending.id].name:''})
});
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
function setPause(value){
  frozen=value;
  if(value && manual)releaseInputs();
  $('pause').setAttribute('aria-pressed',value);
  $('pause').title=value?'Resume':'Pause';
  $('pause').setAttribute('aria-label',$('pause').title);
  $('brake').textContent=value?'Resume':'Pause';
}
function pause(){setPause(!frozen);}
$('brake').onclick=$('pause').onclick=pause;
setPause(frozen);
function fit(vr){
  return {portrait:!vr&&camera.aspect<1,home:!exploring&&!vr,vr,
    viewingWidth:vr?1.17:Math.tan(camera.fov*Math.PI/360)*zoom*camera.aspect};
}
function refresh(){
  const trip=road.driving || manual;
  $('intro').hidden=exploring;
  $('visit').hidden=!exploring||trip;
  $('hint').hidden=exploring;
  $('journey').hidden=!trip;
  $('journey').dataset.manual=String(manual);
  $('tripTag').textContent=manual?'At the wheel':'On the trail';
  const goal=pending?.id || roster[(position+1)%roster.length];
  $('target').textContent=species[goal].name;
  $('inspect').querySelector('span').textContent=focused?'Jeep view':'Close-up';
  $('inspect').setAttribute('aria-label',focused?'Jeep view':'Close-up');
  $('manual').hidden=focused;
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
}
function study(){
  if(!current||road.driving)return;
  manual=false;
  exploring=true;
  focused=!focused;
  center();refresh();
}
$('inspect').onclick=study;
$('find').onclick=center;
$('prev').onclick=()=>change(-1);
$('next').onclick=()=>change(1);
$('begin').onclick=()=>{
  exploring=true;setPause(false);center();refresh();speak();
};
function change(delta){
  if(delta===1 && road.manual){autoDrive();return;}
  select(requested+delta);
}
function arrived(model){
  pending=null;
  current=model;
  position=roster.indexOf(model.id);
  if(!loading)requested=position;
  focused=model.height<.48;
  manual=false;
  notebook.mark(position);
  center();
  refresh();
  if(exploring)speak();
  if(!group)group=populate(park.landscape);
}
async function select(n,landing=false,driveByHand=false){
  const i=(n%roster.length+roster.length)%roster.length;
  if(!landing)exploring=true;
  notebook.close();
  if(!driveByHand && !landing)setPause(false);
  if(!loading&&i===position&&current&&!road.driving){
    focused=current.height<.48;
    manual=false;
    center();refresh();return;
  }
  if(pending && i===roster.indexOf(pending.id) && !loading){
    if(!driveByHand)autoDrive();
    return;
  }
  const turn=++busy;
  loading=true;
  requested=i;
  const id=roster[i];
  const status=$('status');
  status.style.pointerEvents='none';
  status.textContent='Finding '+species[id].name.toLowerCase()+'…';
  try{
    const model=await animal(id);
    if(turn!==busy){model.dispose();return;}
    loading=false;
    status.textContent='';
    manual=driveByHand;
    focused=false;
    center();
    if(!current||landing){
      road.start(current,model,{...fit(renderer.xr.isPresenting),instant:true});
      arrived(model);
    }else{
      window.speechSynthesis?.cancel();
      if(road.driving)road.retarget(model);
      else road.start(current,model,{...fit(renderer.xr.isPresenting),manual});
      pending=model;
      refresh();
    }
  }catch(err){
    if(turn!==busy)return;
    console.error(err);
    requested=pending?roster.indexOf(pending.id):position;
    loading=false;
    status.textContent='Could not load '+species[id].name+'. Choose another animal or tap to retry.';
    status.style.pointerEvents='auto';
    status.onclick=()=>select(i);
  }
}

function takeWheel(){
  if(!current||focused||loading)return;
  setPause(false);
  manual=exploring=true;
  if(road.driving)road.takeOver();
  center();refresh();
}
function autoDrive(){
  releaseInputs();
  manual=false;setPause(false);center();
  if(road.driving){road.resume();refresh();}
  else select(position+1);
}
$('manual').onclick=$('takeWheel').onclick=takeWheel;
$('finishDrive').onclick=autoDrive;
const held=new Set();
const keys={w:'gas',a:'turnLeft',d:'turnRight'};
const arrows={ArrowUp:'gas',ArrowLeft:'turnLeft',ArrowRight:'turnRight'};
function heldButton(id,active){
  if(id==='gas' && active && manual && frozen)setPause(false);
  if(active)held.add(id);else held.delete(id);
  $(id).classList.toggle('held',active);
}
function releaseInputs(){
  for(const id of held)heldButton(id,false);
}
for(const id of ['gas','turnLeft','turnRight']){
  const b=$(id);
  b.onpointerdown=e=>{
    if(e.button!==0)return;
    b.setPointerCapture(e.pointerId);
    heldButton(id,true);
  };
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>heldButton(id,false);
  b.oncontextmenu=e=>e.preventDefault();
}
addEventListener('keyup',e=>{
  const id=keys[e.key.toLowerCase()]||arrows[e.key];
  if(id)heldButton(id,false);
});
addEventListener('blur',releaseInputs);
$('guide').addEventListener('click',releaseInputs);
renderer.xr.addEventListener('sessionstart',()=>{
  exploring=true;
  if(!road.driving)setPause(false);
  releaseInputs();
  center();refresh();
});
renderer.xr.addEventListener('sessionend',()=>{
  menu=gripping=lockThrottle=false;
  releaseInputs();
  if(road.driving)setPause(true);
  if(road.manual){road.resume();manual=false;}
  center();refresh();
});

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
  if(gesture?.moved||!current||road.driving||manual)return;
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
  if(e.repeat && arrows[e.key]){e.preventDefault();return;}
  const id=keys[e.key.toLowerCase()]||(manual&&arrows[e.key]);
  if(id && !focused && !e.altKey && !e.ctrlKey && !e.metaKey){
    if(e.repeat){e.preventDefault();return;}
    if(!manual)takeWheel();
    if(manual)heldButton(id,true);
  }else if(e.key==='Escape' && manual){
    releaseInputs();
    if(road.driving){setPause(true);road.resume();}
    manual=false;center();refresh();
  }else if(e.key==='ArrowRight')change(1);
  else if(e.key==='ArrowLeft')change(-1);
  else if(e.key==='ArrowUp')scale(1.1);
  else if(e.key==='ArrowDown')scale(1/1.1);
  else if(e.key==='Home')center();
  else if(e.key==='Escape'){if(focused)study();else if(road.driving)pause();else{exploring=false;select(0,true);}}
  else if(e.key.toLowerCase()==='g')$('guide').click();
  else if(e.key.toLowerCase()==='c')study();
  else if(e.code==='Space'&&e.target.tagName!=='BUTTON')pause();
  else return;
  e.preventDefault();
});
const initial=roster.indexOf(location.hash.slice(1));
select(Math.max(0,initial),initial<0);

function dashboard(){
  const speed=Math.round((stats.speed||0)*3.6);
  const remaining=road.driving?Math.ceil(stats.distance||0):16;
  const text=speed+' km/h · '+remaining+' m';
  if($('odometer').textContent!==text)$('odometer').textContent=text;
  $('routeMeter').value=road.driving?stats.progress||0:0;
}
function encounter(dt,vr,axes){
  const {parent,display,pool,extent,height,rig}=current;
  if(focused){
    if(parent.parent!==scene)scene.add(parent);
    pool.visible=false;
    const span=Math.max(extent.z,extent.x,height);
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
  if(axes.throttle<.035)lockThrottle=false;
  if(axes.throttle>.055&&!lockThrottle&&!loading&&!frozen&&!menu){
    if(!road.driving)select(position+1,false,true);
    else if(!manual)takeWheel();
  }
  stats=road.update(dt,t,current,{...fit(vr),...axes});
  if(stats.arrived){
    lockThrottle=true;
    releaseInputs();
    arrived(pending);
    if(focused){encounter(0,vr,axes);return;}
  }
  if(!vr){
    if(auto){
      const pullIn=manual?(road.driving?T.MathUtils.smoothstep(stats.progress,.65,1):0):1;
      azimuth=T.MathUtils.lerp(-.08,stats.yaw,pullIn);
      tilt=T.MathUtils.lerp(-.28,stats.pitch,pullIn);
    }
    if(manual||road.driving)dashboard();
  }
}
let inView=true;
new IntersectionObserver(([entry])=>inView=entry.isIntersecting).observe(canvas);
renderer.setAnimationLoop((now,frame)=>{
  const vr=renderer.xr.isPresenting;
  if(!vr&&(!inView||document.hidden))return;
  const delta=clamp((now-last)*.001,0,.0625);
  last=now;
  let axes={steering:0,throttle:0};
  controls.show(!focused&&(vr||manual));
  if(vr){
    const session=renderer.xr.getSession();
    const active=session?.visibilityState==='visible';
    axes=controls.update(frame,renderer.xr.getReferenceSpace(),!!current&&active&&!menu&&!focused&&!frozen,delta);
    gripping=axes.active;
    xr.update(frame);
    if(!active&&road.driving)setPause(true);
  }else if(manual){
    axes.steering=Number(held.has('turnRight'))-Number(held.has('turnLeft'));
    axes.throttle=Number(held.has('gas'));
    controls.pose(axes.steering,axes.throttle);
  }
  const dt=frozen||guide.open||menu?0:delta;
  t+=dt;
  if(current)encounter(dt,vr,axes);
  park.field.visible=!focused;
  scene.background=focused?(vr?studioVR:light):backdrop;
  if(!focused){park.update(t);group?.update(t);}
  if(!vr){
    camera.position.set(0,0,0);
    camera.rotation.set(focused?0:tilt,focused?0:azimuth,0,'YXZ');
  }
  renderer.render(scene,camera);
});
