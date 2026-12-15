import * as T from '../vendor/three.module.min.js';
import {createJeep} from '../safari/jeep.js';
import {createControls} from '../safari/controls.js';
import {animal} from './animals.js';
import {valley,bank,trunks} from './valley.js';

const $=s=>document.querySelector(s),canvas=$('canvas'),guide=$('dialog');
const R=new T.WebGLRenderer({canvas,antialias:true}),scene=new T.Scene(),eye=new T.PerspectiveCamera(65,1,.04,420);
R.xr.enabled=true;R.xr.setReferenceSpaceType('local');R.xr.setFramebufferScaleFactor(.85);
const {clamp,damp,smoothstep}=T.MathUtils,{sin,cos,hypot,abs,PI}=Math;
const seat=new T.Group(),vehicle=new T.Group();scene.add(vehicle);vehicle.add(seat);seat.position.y=1.85;seat.add(eye);eye.rotation.order='YXZ';
const jeep=createJeep(vehicle),controls=createControls(seat),land=valley(scene,R);
const stops=[
 ['Triceratops','Two horns over the eyes, one on the nose. Watch the edge of its frill as it turns.',0],
 ['Ankylosaurus','Follow the rows of bony armor from the shoulders to the heavy club at the end of the tail.',-31],
 ['Tyrannosaurus rex','Watch the tail as the animal steps. It helps balance that enormous head and body over just two feet.',-64]
];
const herd=stops.map((s,i)=>animal(scene,i,7,s[2]-(i===2?13:10),-2.83));
const keys=new Set();
let mode='intro',index=0,x=0,z=0,yaw=0,pan=0,tilt=0,v=0,t=0,last=0,trip=0,from=0,pointer=null,steer=0;
const xr=()=>R.xr.isPresenting;
function resize(){
 if(xr())return;
 R.setPixelRatio(Math.min(devicePixelRatio,1.6));R.setSize(innerWidth,innerHeight);
 eye.aspect=innerWidth/innerHeight;eye.fov=eye.aspect<.8?78:61;eye.updateProjectionMatrix()
}
resize();window.addEventListener('resize',resize);
function center(){pan=tilt=0}
function brake(){keys.clear();steer=v=0;pointer=null}
function set(next){
 brake();center();mode=next;
 const free=mode==='free',intro=mode==='intro',going=mode==='going';
 jeep.visible=!intro;controls.show(!intro);
 $('h1').hidden=!intro;$('h2').hidden=intro;$('main').hidden=free;$('footer').hidden=!free;
 $('#tour').hidden=!free;$('#center').hidden=intro||going;$('#next').hidden=going;
 $('#next').textContent=intro?'Start safari':index===2?'Return to start':'Next stop →';
 $('h2').textContent=stops[index][0];$('#label').textContent=going?'On the way':('0'+(index+1)+'  /  03');
 $('#desc').textContent=going?'Follow the river to the next clearing.':stops[index][1];
 $('#note').hidden=true;
}
function visit(n){index=n;z=stops[n][2];x=yaw=0;set('stop')}
$('#tour').onclick=()=>visit(nearest());
$('#drive').onclick=()=>{if(mode==='intro'||mode==='stop')yaw=-.45;set('free')};
$('#next').onclick=()=>{
 if(mode==='intro'||index===2)return visit(0);
 from=z;trip=0;index++;set('going')
};
$('#center').onclick=center;
$('#facts').innerHTML=stops.map(([name,fact],i)=>'<p><strong>0'+(i+1)+' &nbsp; '+name+'</strong><br>'+fact+'</p>').join('');
$('#guide').onclick=()=>{brake();guide.showModal()};
$('#close').onclick=()=>guide.close();
function nearest(){
 const dist=m=>hypot(x-m.root.position.x,z-m.root.position.z);
 return herd.reduce((a,m,i)=>dist(m)<dist(herd[a])?i:a,0);
}
const map={ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s'};
window.onkeydown=e=>{
 const k=map[e.key]||e.key.toLowerCase();
 if(guide.open||!['a','d','s','w'].includes(k))return;
 e.preventDefault();if(mode!=='free')set('free');keys.add(k)
};
window.onkeyup=e=>keys.delete(map[e.key]||e.key.toLowerCase());
window.onblur=brake;document.onvisibilitychange=brake;
for(const b of document.querySelectorAll('[data-key]')){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.key)};
 b.onlostpointercapture=b.onpointerup=b.onpointercancel=()=>keys.delete(b.dataset.key);
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointer=e};
canvas.onpointermove=e=>{if(pointer?.pointerId===e.pointerId){pan+=(e.clientX-pointer.clientX)*.004;tilt=clamp(tilt+(e.clientY-pointer.clientY)*.003,-1.03,1.03);pointer=e}};
canvas.onlostpointercapture=()=>pointer=null;
const vr=$('#vr');
navigator.xr?.isSessionSupported('immersive-vr').then(ok=>vr.hidden=!ok).catch(()=>{});
vr.onclick=async()=>{
 vr.disabled=true;
 try{
  const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking']});
  await R.xr.setSession(session);
  if(mode==='intro'||mode==='stop')yaw=-.49;
  set('free');R.shadowMap.enabled=false;
  session.addEventListener('visibilitychange',brake);
 }catch(e){$('#note').textContent='VR unavailable. You can still drive on screen.';$('#note').hidden=false}
 finally{vr.disabled=false}
};
R.xr.addEventListener('sessionend',()=>{brake();R.shadowMap.enabled=true;resize()});
function drive(dt,frame){
 let a=Number(keys.has('d'))-Number(keys.has('a')),b=Number(keys.has('w'))-Number(keys.has('s'));
 if(xr()){
   const session=R.xr.getSession();
   if(session.visibilityState!=='visible'||!frame?.getViewerPose(R.xr.getReferenceSpace())){brake();return}
   const h=controls.update(frame,R.xr.getReferenceSpace(),true,dt);
   a=h.steering;b=h.throttle;
   if(!h.active)for(const src of session.inputSources){
    if(src.hand||!src.gamepad)continue;
    const axes=src.gamepad.axes;
    if(abs(axes.at(-2))>.16)a=axes.at(-2);
    if(abs(axes.at(-1))>.16)b=-axes.at(-1);
    if(src.gamepad.buttons[0]?.pressed)b=src.handedness==='left'?-1:1;
   }
 }
 steer=damp(steer,a,9,dt);v=damp(v,b*(b<0?3.5:7),b?3:10,dt);
 if(abs(v)<.03)v=0;
 yaw-=dt*steer*(v<0?-1:1)*(.65+abs(v)*.08);
 const X=x-dt*v*sin(yaw),Z=z-dt*v*cos(yaw);
 const limit=X<-15||X>bank(Z)-2||Z<-92||Z>14;
 const blocked=(p,q,d)=>hypot(X-p,Z-q)<d&&hypot(X-p,Z-q)<hypot(x-p,z-q);
 const tree=trunks.some(([p,q])=>blocked(p,q,1.9));
 const close=herd.some(({root:{position:p}},i)=>blocked(p.x,p.z,i===2?8.4:5.4));
 if(!limit&&!close&&!tree){x=X;z=Z}else v=0;
 if(!xr()){
   controls.pose(steer,b);
   const i=nearest(),p=herd[i].root.position,dist=hypot(x-p.x,z-p.z);
   const dir=Math.atan2(p.x-x,z-p.z)+yaw+pan;
   const turn=cos(dir)<-.7?'Turn around':abs(sin(dir))<.23?'↑':sin(dir)>0?'→':'←';
   $('output').innerText=Math.round(abs(v)*3.6)+' km/h · '+turn+' '+Math.round(dist)+' m';
   $('#note').hidden=false;$('#note').textContent=limit?'Trail edge · Turn back':tree?'Tree ahead · Steer around':close?'Give the animal room':stops[i][0]
 }
}
R.setAnimationLoop((now,frame)=>{
 const dt=Math.max(0,Math.min(.06,(now-last)*.001));last=now;
 if(!guide.open){
   t+=dt;herd.forEach(m=>m.animate(t));
   if(mode==='going'){
     trip+=dt;const u=smoothstep(trip,0,5.8);z=from+(stops[index][2]-from)*u;
     if(u>=1)visit(index);
   }
   if(mode==='free')drive(dt,frame);else controls.pose(0,0)
 }
 const intro=mode==='intro',free=mode==='free',p=herd[index].root.position;
 vehicle.position.set(x,0,z);vehicle.rotation.y=yaw;
 if(!xr()){
   const angle=-Math.atan2(p.x-x,z-p.z),portrait=eye.aspect<.85;
   let bearing=free?0:mode==='going'?-.53*(1-smoothstep(trip,0,1.9))+angle*smoothstep(trip,2,5.8):angle;
   if(intro&&!portrait)bearing+=.24;
   eye.rotation.set(tilt+(intro?-.095:free?-.138:-.11),pan+bearing,0);
   eye.position.set(0,0,0);
 }
 land(t,x,z);R.render(scene,eye)
});
$('#drive').disabled=$('#next').disabled=false;$('#next').textContent='Start safari';jeep.visible=false;

import {specimen} from './import.js';
const pick=$('#species'),file=$('#model'),result=$('#result');
function report(){result.textContent=herd[pick.selectedIndex].summary||'Procedural preview'}
pick.onchange=report;
$('#turn').onclick=()=>{const m=herd[pick.selectedIndex];if(m.summary)m.root.rotation.y+=Math.PI/2};
$('#view').onclick=()=>{guide.close();visit(pick.selectedIndex)};
file.onchange=async()=>{
 const i=pick.selectedIndex;
 if(!file.files.length)return;
 file.disabled=pick.disabled=true;result.textContent='Reading model…';
 try{
   const model=await specimen(file.files[0],i,herd[i].root.position);
   scene.remove(herd[i].root);scene.add(model.root);herd[i]=model;
   report();
 }catch(error){result.textContent='Could not load model. '+error.message}
 finally{file.value='';file.disabled=pick.disabled=false}
};
