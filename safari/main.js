import * as T from '../vendor/three.module.min.js';
import {habitat,eye} from './habitat.js';
import {featured,populate} from './wildlife.js';
import {times,readDay,timeName} from './daylight.js';
import {closeup} from './closeup.js';
import {fieldLife} from './field-life.js';
import {photograph} from './photography.js';
import {windows} from './encounters.js';
import {roster} from './roster.js';
import {species} from './species.js';
import {headset} from './xr.js';

import {createDrive,warthogRun} from './drive.js';
import {createControls} from './controls.js';
import {drawMap} from './map.js';
import {tourAudio} from './tour-audio.js?v=days1';
import {fieldGuide} from './guide.js?v=portraits3';
import {closing} from './closing.js';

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
const wildlife=fieldLife(park.landscape,park.field);
const studio=closeup(scene,park);
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let current=null, position=0, requested=0, busy=0, exploring=false, focused=false, frozen=motion.matches;
let group, t=0, last=0, azimuth=0, tilt=0, zoom=1, auto=true, audio=false;
let spin=-1.22, roll=.08;
let pending=null, manual=false, menu=false, gripping=false, lockThrottle=false, loading=false;
let stats={};
const controls=createControls(seat);
const road=createDrive(park.landscape,()=>group?.others||[]);
const galleryPreview=new URLSearchParams(location.search).get('preview')==='1';
const sound=tourAudio($('audio'),galleryPreview);
let day=galleryPreview?'sunrise':readDay();
const notebook=fieldGuide(select,sound,()=>day);
const journal=notebook.journal;
let cue=-1,welcomePlayed=false,snap=false,autoPhoto=false,waitingForNote=false;
let overlay=$('cinema').open,finishInVR=false;
function pauseForTitle(active){
  overlay=active;
  if(active){
    parkNow();
    if(!audio)sound.stop();
  }
  sound.pause(active||frozen||menu);
}
const showEnding=closing(notebook,motion,pauseForTitle);
function endSafari(){
  if(renderer.xr.isPresenting){
    finishInVR=true;
    renderer.xr.getSession().end().catch(()=>{finishInVR=false;});
  }else showEnding();
}
$('finish').onclick=endSafari;
document.addEventListener('safari-film',e=>pauseForTitle(e.detail));
let noticeTimer;
function notice(text){
  clearTimeout(noticeTimer);
  $('notice').textContent=text;$('notice').hidden=false;
  noticeTimer=setTimeout(()=>$('notice').hidden=true,2600);
}
function chooseDay(next,initial=false){
  if(!times.includes(next))return;
  day=next;
  $('time').value=day;
  $('time-menu').title=timeName(day)+' · Change time of day';
  document.body.dataset.time=day;
  for(const button of document.querySelectorAll('#times button')){
    button.setAttribute('aria-pressed',String(button.dataset.time===day));
  }
  park.setTime(day,initial||motion.matches);
  sound.timeOfDay(day);
  if(!initial){
    try{localStorage.setItem('safari.day',day);}catch{/* Session only. */}
  }
}
chooseDay(day,true);
$('time').onchange=e=>chooseDay(e.target.value);
for(const b of document.querySelectorAll('#times button'))b.onclick=()=>chooseDay(b.dataset.time);
const guide=$('book');
// Opening a journal entry or leaving the page can interrupt the welcome.
// Resume at the current animal once the visitor returns to the drive.
function resumeIntro(){
  if(welcomePlayed&&cue<0&&exploring&&!manual&&!loading&&!road.driving&&
     !guide.open&&!document.hidden&&!overlay&&!menu&&sound.elapsed('welcome')===null)speak();
}
guide.addEventListener('close',resumeIntro);
document.addEventListener('visibilitychange',resumeIntro);
const xr=headset(renderer,scene,seat,camera,change,study,toggleSound,resize,{
  select, togglePause:pause, isPaused:()=>frozen, isDrivingGesture:()=>gripping,
  onRequest(){if(!choseSound&&!audio)sound.unlock();},
  onDenied(){if(!audio)sound.set(false);},
  onMenu(open){menu=open;sound.pause(frozen||menu);releaseInputs();if(manual)road.brake();},
  day:()=>day,chooseDay,days:times,seen:journal.seen,photos:journal.photos,
  replay:replay,photo:takePhoto,finish:endSafari,
  nearby:road.nearby,
  getTrip:()=>({driving:road.driving,manual,speed:stats.speed||0,distance:stats.distance||0,
    label:pending?species[pending.id].name:'',warning:stats.warning,near:stats.closest?species[stats.closest.id].name:'',range:stats.range,position:stats})
});
const count=n=>String(n).padStart(2,'0');
// Reflow can raise the controls when a name or field note wraps. Read
// their actual position on layout changes, never in the render loop.
let noteTop=1;
function measureNote(){
  noteTop=focused&&!galleryPreview&&!$('visit').hidden?
    $('replay').getBoundingClientRect().top/innerHeight:1;
}
function resize(){
  if(renderer.xr.isPresenting)return;
  camera.aspect=innerWidth/innerHeight;
  renderer.setSize(innerWidth,innerHeight,false);
  updateFov();
  measureNote();
}
function updateFov(){
  const fov=clamp(49/Math.min(1,camera.aspect**.48),49,71);
  camera.fov=fov/(focused?1:zoom);
  camera.updateProjectionMatrix();
}
// A longer lens on a wide display reduces perspective distortion in the
// magnified view. The headset keeps the projection from its XR session.
function closeupLens(vr){
  return vr||camera.aspect<1?1:1.71;
}
// Keep the route and animal positions fixed while framing each stop.
function frameStop(delta,vr){
  let target=focused?closeupLens(vr):1;
  if(current&&exploring&&!manual&&!focused&&!road.driving&&!galleryPreview&&!vr){
    const available=T.MathUtils.smoothstep(camera.aspect,1.02,1.55);
    const gain=current.companion ? .45 : current.id==='common-warthog' ? .81 :
      clamp(1.38-current.height*.83,0,.78);
    target+=gain*available;
  }
  const z=focused||vr||frozen||!exploring?target:T.MathUtils.damp(camera.zoom,target,4.2,delta);
  if(camera.zoom!==z){
    camera.zoom=Math.abs(z-target)<.001?target:z;
    camera.updateProjectionMatrix();
  }
  // In a short landscape viewport, the field note occupies the left
  // column. Offset the jeep view without rotating the animal or the cab.
  const split=!vr&&!focused&&exploring&&auto&&!manual&&!road.driving&&camera.aspect>=1&&innerHeight<=540;
  const shift=split ? -.195*innerWidth : 0;
  const last=camera.view?.enabled?camera.view.offsetX:0;
  const next=vr||frozen||focused||!exploring?shift:T.MathUtils.damp(last,shift,6,delta);
  const offset=Math.abs(next-shift)<.5?shift:next;
  if(offset&&(last!==offset||camera.view?.fullWidth!==innerWidth||camera.view?.fullHeight!==innerHeight)){
    camera.setViewOffset(innerWidth,innerHeight,offset,0,innerWidth,innerHeight);
  }else if(!offset&&last)camera.clearViewOffset();
}
resize();
addEventListener('resize',resize);
function center(){
  azimuth=0;tilt=0;zoom=1;auto=true;
  spin=current?.id==='african-monarch'||current?.id==='mopane-emperor-moth' ? -.16 : current?.id==='cape-porcupine'?-.85:current?.id==='african-elephant'?-.94:current?.id==='lion'?-.96:-1.07;
  roll=current?.id==='african-monarch'||current?.id==='mopane-emperor-moth' ? .9 : .08;
  updateFov();
}

let choseSound=false;
function speak(introduce=false){
  if(galleryPreview||guide.open||overlay||!current||road.driving)return;
  if(introduce&&audio&&!welcomePlayed){
    welcomePlayed=true;
    cue=-1;
    sound.narrate('welcome',null,()=>{if(!manual)speak();});
    return;
  }
  if(manual)return;
  cue=0;waitingForNote=audio;
  if(audio){
    const model=current;
    sound.narrate(model.id).finally(()=>{if(current===model)waitingForNote=false;});
  }
}
function replay(){
  if(!current||road.driving||manual)return;
  setPause(false);
  if(!audio){
    cue=0;
    sound.narrate(current.id,()=>{});
  }else speak();
}
function takePhoto(){
  if(current&&exploring&&!road.driving&&!manual&&!galleryPreview)snap=true;
}
$('shutter').onclick=takePhoto;
$('replay').onclick=replay;
function toggleSound(){
  choseSound=true;
  audio=!audio;
  sound.set(audio);
  if(audio)speak();
  else if(exploring&&cue<0&&!manual&&!road.driving)cue=0;
  refresh();
}
function startSound(){
  if(!galleryPreview&&!choseSound&&!audio){audio=true;sound.set(true);}
}
$('audio').onclick=toggleSound;
$('fullscreen').hidden=!document.fullscreenEnabled;
$('fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{$('status').textContent='Open the full page for fullscreen mode.';}
};
function setPause(value){
  frozen=value;
  sound.pause(frozen||menu||overlay);
  if(value && manual){releaseInputs();road.brake();}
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
  $('explore').disabled=!current;
  $('intro').hidden=exploring;
  $('brand').hidden=exploring;
  $('finish').hidden=!exploring||galleryPreview;
  $('visit').hidden=!exploring||trip;
  $('hint').hidden=exploring;
  $('time-menu').hidden=!exploring;
  $('journey').hidden=!trip;
  $('journey').dataset.manual=String(manual);
  $('tripTag').textContent=manual?'Free drive':'On the trail';
  const goal=pending?.id || roster[(position+1)%roster.length];
  $('target').textContent=species[goal].name;
  $('inspect').querySelector('span').textContent=focused?'Jeep view':'Close-up';
  $('inspect').setAttribute('aria-label',focused?'Jeep view':'Close-up');
  $('manual').hidden=focused;
  const lastStop=position===roster.length-1;
  $('next').firstChild.textContent=lastStop?'Finish':'Next';
  $('next').setAttribute('aria-label',lastStop?'Finish safari':'Next animal');
  $('next').title=lastStop?'End safari':'Drive to next animal';
  if(!current)return;
  const item=species[current.id];
  const label=focused?(current.height<.5?'Magnified':'Close-up'):'Field note';
  $('count').textContent=label+'  '+count(position+1)+' / '+roster.length;
  $('title').textContent=item.name;
  $('fact').textContent=item.note;
  $('credit').textContent=item.latin+' ↗';
  $('credit').href=item.source;
  $('credit').title='Read the source for this observation';
  measureNote();
  xr.card(item,position,focused,audio);
}
function study(){
  if(!current||road.driving||manual)return;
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
  startSound();exploring=true;setPause(false);
  if(current){notebook.mark(position);autoPhoto=true;}
  center();refresh();speak(true);
};
if(galleryPreview){document.head.insertAdjacentHTML('beforeend','<style>header,main,#hint,#status{visibility:hidden!important}</style>');exploring=true;setPause(false);}
function change(delta){
  if(delta===1 && manual){autoDrive();return;}
  if(delta===1&&position===roster.length-1&&exploring&&!road.driving&&!loading&&!galleryPreview){
    endSafari();return;
  }
  select(requested+delta);
}
function arrived(model,portraitLink=false){
  current?.detail(false);
  pending=null;
  current=model;
  if(!galleryPreview)model.detail(true).catch(error=>console.warn('Using base model',error));
  position=roster.indexOf(model.id);
  if(!loading)requested=position;
  focused=portraitLink||model.height<.48;
  manual=false;
  if(exploring&&!galleryPreview)notebook.mark(position);
  autoPhoto=exploring&&!galleryPreview;snap=false;
  center();
  refresh();
  if(exploring)speak(!welcomePlayed&&position===0);
  if(!group)group=populate(park.landscape);
}
async function select(n,landing=false,linked=false){
  const i=(n%roster.length+roster.length)%roster.length;
  const fromHome=!exploring;
  const portraitLink=linked&&!galleryPreview&&new URLSearchParams(location.search).get('view')==='closeup';
  if(!landing||linked)exploring=true;
  notebook.close();
  if(!landing||linked)setPause(false);
  if(manual){road.brake();releaseInputs();lockThrottle=true;}
  if(!manual&&!loading&&i===position&&current&&!road.driving){
    focused=portraitLink||current.height<.48;
    manual=false;
    if((!landing||linked)&&!galleryPreview){
      notebook.mark(i);autoPhoto=true;
      if(fromHome||cue<0)speak();
    }
    center();refresh();return;
  }
  if(pending && i===roster.indexOf(pending.id) && !loading){
    setPause(false);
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
    const model=await featured(id);
    if(turn!==busy){model.dispose();return;}
    loading=false;
    status.textContent='';
    manual=false;
    focused=false;
    center();
    if(!current||landing){
      if(landing){cue=-1;sound.stop();}
      road.start(current,model,{...fit(renderer.xr.isPresenting),instant:true});
      arrived(model,portraitLink);
    }else{
      sound.stop();cue=-1;autoPhoto=false;snap=false;
      if(road.driving)road.retarget(model);
      else road.start(current,model,fit(renderer.xr.isPresenting));
      pending=model;
      refresh();
    }
  }catch(err){
    if(turn!==busy)return;
    console.error(err);
    manual=road.manual;refresh();
    requested=pending?roster.indexOf(pending.id):position;
    loading=false;
    status.textContent='Could not load '+species[id].name+'. Choose another animal or tap to retry.';
    status.style.pointerEvents='auto';
    status.onclick=()=>select(i,landing,linked);
  }
}

function takeWheel(){
  if(!current||focused||loading)return;
  setPause(false);
  if(!manual){
    road.takeOver();
    notebook.depart();
    pending=null;
    requested=position;
    manual=exploring=true;
    sound.stop();cue=-1;autoPhoto=false;snap=false;
    center();refresh();
  }
}
function autoDrive(){
  releaseInputs();setPause(false);center();
  if(!loading)select(position+1);
}
$('explore').onclick=()=>{startSound();takeWheel();speak(true);};
$('manual').onclick=$('takeWheel').onclick=takeWheel;
$('finishDrive').onclick=autoDrive;
const held=new Set();
const keys={w:'gas',s:'reverse',a:'turnLeft',d:'turnRight'};
const arrows={ArrowUp:'gas',ArrowDown:'reverse',ArrowLeft:'turnLeft',ArrowRight:'turnRight'};
function heldButton(id,active){
  if((id==='gas'||id==='reverse') && active && manual && frozen)setPause(false);
  if(active)held.add(id);else held.delete(id);
  $(id).classList.toggle('held',active);
}
function releaseInputs(){
  for(const id of held)heldButton(id,false);
}
for(const id of ['gas','reverse','turnLeft','turnRight']){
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
function parkNow(){releaseInputs();if(manual)road.brake();}
addEventListener('blur',parkNow);
document.addEventListener('visibilitychange',()=>{if(document.hidden)parkNow();});
$('guide').addEventListener('click',parkNow);
$('faceAhead').onclick=center;

renderer.xr.addEventListener('sessionstart',()=>{
  sound.setSession(renderer.xr.getSession());
  const wasSilent=!audio;
  startSound();
  exploring=true;
  if(!road.driving)setPause(false);
  releaseInputs();
  center();refresh();
  if(current&&!manual&&!road.driving){notebook.mark(position);autoPhoto=true;}
  if(wasSilent)speak(true);
});
renderer.xr.addEventListener('sessionend',()=>{
  sound.setSession(null);
  menu=gripping=lockThrottle=false;
  releaseInputs();
  if(road.driving)setPause(true);
  if(manual)road.brake();
  center();refresh();
  if(finishInVR){
    finishInVR=false;
    showEnding();
  }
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
  if(guide.open||overlay||renderer.xr.isPresenting||e.target.matches('select,input,textarea'))return;
  if(e.repeat && arrows[e.key]){e.preventDefault();return;}
  if(manual && e.code==='Space'){e.preventDefault();parkNow();return;}
  const id=keys[e.key.toLowerCase()]||(manual&&arrows[e.key]);
  if(id && !focused && !e.altKey && !e.ctrlKey && !e.metaKey){
    if(e.repeat){e.preventDefault();return;}
    if(!manual)takeWheel();
    if(manual)heldButton(id,true);
  }else if(e.key==='Escape' && manual){
    releaseInputs();
    road.brake();center();
  }else if(e.key==='ArrowRight')change(1);
  else if(e.key==='ArrowLeft')change(-1);
  else if(e.key==='ArrowUp')scale(1.1);
  else if(e.key==='ArrowDown')scale(1/1.1);
  else if(e.key==='Home')center();
  else if(e.key==='Escape'){if(focused)study();else if(road.driving)pause();else if(exploring)endSafari();}
  else if(e.key.toLowerCase()==='g')$('guide').click();
  else if(e.key.toLowerCase()==='p'&&!e.ctrlKey&&!e.metaKey)takePhoto();
  else if(e.key.toLowerCase()==='c')study();
  else if(e.code==='Space'&&e.target.tagName!=='BUTTON')pause();
  else return;
  e.preventDefault();
});
const initial=roster.indexOf(location.hash.slice(1));
const freeStart=new URLSearchParams(location.search).get('drive')==='free' && initial<0;
select(Math.max(0,initial),initial<0,initial>=0).then(()=>{if(freeStart)takeWheel();});
// Following two links in the same tab can change only the fragment.
// Honour both direct visits and history navigation without reloading the park.
addEventListener('hashchange',()=>{
  const index=roster.indexOf(location.hash.slice(1));
  if(index>=0&&!galleryPreview)select(index,true,true);
});

function dashboard(){
  const speed=Math.round(Math.abs(stats.speed||0)*3.6);
  const remaining=road.driving?Math.ceil(stats.distance||0):0;
  const direction=stats.speed<-.04?'R · ':'';
  const text=direction+speed+' km/h · '+(manual?Math.floor(stats.mileage||0):remaining)+' m';
  if($('odometer').textContent!==text)$('odometer').textContent=text;
  $('routeMeter').hidden=manual;
  $('routeMeter').value=road.driving?stats.progress||0:0;
  if(manual){
    const near=stats.closest;
    const label=stats.warning?stats.warning+' · '+(stats.blockedReverse?'Go forward':'Reverse'):
      near && stats.range<22?species[near.id].name+' · '+Math.round(stats.range)+' m':'Open savanna';
    if($('target').textContent!==label)$('target').textContent=label;
    drawMap($('locator'),stats,road.nearby());
  }
}
function encounter(dt,vr,axes){
  const {parent,display,pool,extent,height,rig}=current;
  if(focused){
    if(parent.parent!==scene)scene.add(parent);
    const span=Math.max(extent.z,extent.x,height);
    const room=vr?1.45:2*2.25*Math.tan(camera.fov*Math.PI/360);
    const narrow=!vr && camera.aspect<1;
    const landscapePhone=!vr&&!narrow&&innerHeight<=540;
    const elephant=current.id==='african-elephant';
    const wideSubject=['lion','cape-porcupine','common-warthog'].includes(current.id);
    const winged=current.id==='african-monarch'||current.id==='mopane-emperor-moth';
    const insect=winged||['lamarcks-dung-beetle','desert-locust','mound-building-termite'].includes(current.id);
    // Leave space for the branch and for the sweep of the largest wings.
    // The long axis of a beetle or termite can exceed four standing heights.
    const width=elephant ? .628 : narrow&&wideSubject ? .838 :
      insect||current.id==='red-billed-oxpecker' ? .681 : .75;
    const ceiling=narrow ? .38 : current.id==='vervet-monkey'||current.id==='olive-baboon' ? .483 :
      current.id==='african-buffalo' ? .506 : current.id==='aardvark' ? .528 : .554;
    const aspect=Math.min(2.02,camera.aspect);
    const spanLimit=insect&&!narrow?(winged?1.02:1.1):Infinity;
    const heightLimit=landscapePhone?Math.min(.466,ceiling):ceiling;
    const lengthLimit=landscapePhone?Math.min(camera.aspect*.403,1.02):Math.min(aspect*width,spanLimit);
    // Reserve the lower edge of each silhouette, including wings and
    // long insect legs. Raise the view first, then fit any extra height.
    const footprint=Math.min(heightLimit,lengthLimit*height/span);
    const reach=winged?.343:current.id==='lamarcks-dung-beetle'?.347:
      current.id==='mound-building-termite'?.305:0;
    const lower=Math.max(.599*footprint,reach*lengthLimit);
    const base=narrow?.109:.068;
    const bottom=noteTop-.019;
    const rise=clamp(.5-(noteTop+.095)*.5,base,.184);
    const lift=landscapePhone?.022:clamp(.5+lower-bottom,base,rise);
    const contain=landscapePhone?1:clamp((bottom-.5+lift)/lower,.48,1);
    const factor=vr?room/span:room*footprint/height*zoom*contain;
    parent.scale.setScalar(current.id==='cape-porcupine'&&!narrow?factor*.82:factor);
    display.position.y=-height*.5;
    // The lifted trunk and leaves extend well past the standing silhouette.
    display.position.z=pool.position.z=elephant?-height*(narrow?.316:.218):0;
    // On landscape phones, keep the hooves clear of Photo and Replay by
    // placing the subject beside its field note. Zoom recentres the view.
    const side=landscapePhone ? .226*room*camera.aspect*(1-T.MathUtils.smoothstep(zoom,1,1.85)) : 0;
    const up=vr ? .05 : room*lift;
    parent.position.set(side,eye+up,-2.25*closeupLens(vr));
    parent.rotation.set(roll,spin,0,'XYZ');
    if(current.id==='common-warthog'){
      const move=warthogRun(cue,1.54,height,rig.stride,rig.period);
      current.groundOffset=1.54-move.cross;
      rig.update(t,move.weight,cue,day,move.gaitClock);
    }else rig.update(t,0,cue,day);
    return;
  }
  if(Math.abs(axes.throttle)<.035)lockThrottle=false;
  if(Math.abs(axes.throttle)>.055&&!lockThrottle&&!loading&&!frozen&&!menu&&!manual)takeWheel();
  if(lockThrottle||loading)axes.throttle=0;
  stats=road.update(dt,t,current,{...fit(vr),...axes,cue,day});
  if(stats.arrived){
    lockThrottle=true;
    releaseInputs();
    arrived(pending);
    if(focused){encounter(0,vr,axes);return;}
  }
  if(manual && stats.closest && stats.range<12)notebook.record(stats.closest.id);
  if(!vr){
    if(auto){
      azimuth=manual?0:stats.yaw;
      tilt=manual?(camera.aspect<1?-.20:-.15):stats.pitch;
    }
    if(manual||road.driving)dashboard();
  }
}
let inView=true;
new IntersectionObserver(([entry])=>inView=entry.isIntersecting).observe(canvas);
renderer.setAnimationLoop((now,frame)=>{
  const vr=renderer.xr.isPresenting;
  if(!vr&&(!inView||document.hidden||overlay))return;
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
    if(!active&&manual)road.brake();
  }else if(manual){
    axes.steering=Number(held.has('turnRight'))-Number(held.has('turnLeft'));
    axes.throttle=Number(held.has('gas'))-Number(held.has('reverse'));
    controls.pose(axes.steering,axes.throttle);
  }
  const dt=frozen||guide.open||menu?0:delta;
  t+=dt;
  if(current&&cue>=0&&dt){
    const clock=sound.elapsed(current.id);
    if(clock!==null)cue=Math.max(0,clock);
    else if(!waitingForNote)cue+=dt;
  }
  if(current)encounter(dt,vr,axes);
  frameStop(delta,vr);
  park.field.visible=!focused;
  studio(current,focused,roll);
  park.update(t,delta);
  if(!focused){
    group?.update(t,stats,dt,day);
    wildlife(t,dt,stats,day,current,group?.others||[]);
  }
  if(!vr){
    camera.position.set(0,0,0);
    camera.rotation.set(focused?0:tilt,focused?0:azimuth,0,'YXZ');
  }
  renderer.render(scene,camera);
  if(current&&!guide.open&&!manual&&!road.driving&&!galleryPreview&&(snap||autoPhoto&&journal.ready&&park.ready)){
    const id=current.id,manualShot=snap;
    if(!journal.needsPhoto(id))autoPhoto=false;
    // The lift comes after the elephant has made contact with the twig.
    const photoTime=id==='african-elephant'?6.38:(windows[id]?.[1]??2);
    if(manualShot||autoPhoto&&cue>=photoTime){
      try{
        const still=photograph(renderer,scene,seat,camera,current,manualShot);
        if(still)journal.save(id,still,day,manualShot,notice);
      }catch{if(manualShot)notice('Photo unavailable. Please try again.');}
      snap=false;autoPhoto=false;
    }
  }
  if(audio){
    // Use the same world-space right axis as the just-rendered view.
    const view=(vr?renderer.xr.getCamera():camera).matrixWorld.elements;
    sound.position(focused?undefined:stats.x,stats.z,stats.heading+Math.atan2(view[2],view[0]));
  }
  if(current&&park.ready&&!canvas.classList.contains('ready'))canvas.classList.add('ready');
});
