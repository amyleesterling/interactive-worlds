import * as T from '../vendor/three.module.min.js';
import {habitat} from './habitat.js';
import {animal} from './wildlife.js';

const $=s=>document.querySelector(s),scene=new T.Scene();
const renderer=new T.WebGLRenderer({canvas:$('canvas'),antialias:true});
renderer.xr.enabled=true;
renderer.xr.setReferenceSpaceType('local');
const eye=new T.PerspectiveCamera(52,1,.035,600);
const observer=new T.Group();scene.add(observer);observer.add(eye);
const land=habitat(scene,renderer,{jeep:false,clearing:{x:-5,z:-2.8}});
land.landscape.position.x=5;
const {sin,cos,PI}=Math,{clamp,smoothstep,damp}=T.MathUtils;
let yaw=0,pitch=-.05,drag,zoom=false,started=false;
function resize(){
 if(renderer.xr.isPresenting)return;
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));
 renderer.setSize(innerWidth,innerHeight);
 eye.aspect=innerWidth/innerHeight;
 // The binocular circle fits the shorter viewport dimension.
 const aperture=zoom?34:48;
 eye.fov=Math.min(102,2*Math.atan(Math.tan(aperture*PI/360)/Math.min(1,eye.aspect))*180/PI);
 eye.updateProjectionMatrix();
}
addEventListener('resize',resize);
resize();
const canvas=$('canvas');
canvas.onpointerdown=e=>{
 if(!started)return;
 canvas.setPointerCapture(e.pointerId);
 drag=[e.clientX,e.clientY,yaw,pitch];
};
canvas.onlostpointercapture=()=>drag=null;
canvas.onpointermove=e=>{
 if(!drag)return;
 const k=eye.fov*.017/innerHeight;
 yaw=drag[2]+(e.clientX-drag[0])*k;
 pitch=clamp(drag[3]+(e.clientY-drag[1])*k,-1,1);
};
$('#find').onclick=()=>{yaw=0;pitch=-.05};
$('#zoom').onclick=()=>{
 zoom=!zoom;
 $('#zoom').setAttribute('aria-pressed',zoom);
 $('#glass').classList.toggle('zoom',zoom);
 resize();
};
$('#notes').onclick=()=>$('dialog').showModal();
$('#close').onclick=()=>$('dialog').close();
$('#start').onclick=()=>{
 started=true;
 $('section').hidden=$('#start').hidden=true;
 $('span').hidden=false;
};

const family=[];
async function arrive(){
 try{
   for(const scale of [1,.46,.42,.49]){
     const m=await animal('cheetah',scale);
     family.push(m);land.landscape.add(m.parent);
   }
   $('#status').textContent='Three cubs are watching one tail. Drag to look around, or get a closer view with binoculars.';
   $('#start').hidden=false;
   if(new URLSearchParams(location.search).get('preview')==='1'){$('#start').click();document.head.insertAdjacentHTML('beforeend','<style>header,main,#glass{visibility:hidden!important}</style>');}
   if(await navigator.xr?.isSessionSupported('immersive-vr'))$('#vr').hidden=false;
 }catch(e){$('#status').textContent='The family could not load. Reload to try again.';console.error(e)}
}
arrive();
function play(t){
 family.forEach((m,i)=>{
   if(!i){
     m.stand(-4.87,-4.94,.99+.055*sin(t*.35));
     m.rig.update(t);return;
   }
   const u=(.48+t*.34+2*PI*i/3)%(2*PI);
   const hop=Math.pow(Math.max(0,cos(u)),180);
   const radius=.76+.034*i;
   const x=-.035+radius*sin(u),z=-3.67+.49*cos(u);
   m.stand(x-5,z,Math.atan2(radius*cos(u),-.49*sin(u)));
   m.display.position.y=.125*hop;
   m.display.rotation.x=.23*hop*sin(9*u);
   const speed=.34*Math.hypot(radius*cos(u),.49*sin(u));
   m.rig.update(t*1.47+i,speed*m.rig.period/(m.height*m.rig.stride*1.47));
 });
}

// A separate telephoto render keeps the headset projection and horizon stable.
const scope=new T.PerspectiveCamera(24,1,.1,600);
const target=new T.WebGLRenderTarget(512,512);
const screen=new T.Mesh(new T.CircleGeometry(.32,64),new T.MeshBasicMaterial({map:target.texture}));
screen.visible=false;scene.add(screen);
const held=new Set();
for(let i=0;i<2;i++){
 const c=renderer.xr.getController(i),hand=renderer.xr.getHand(i);
 observer.add(c,hand);
 for(const [input,event] of [[c,'select'],[hand,'pinch']]){
   input.addEventListener(event+'start',()=>held.add(input));
   for(const type of [event+'end','disconnected'])input.addEventListener(type,()=>held.delete(input));
 }
}
$('#vr').onclick=async()=>{
 const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking']});
 session.addEventListener('end',()=>{observer.position.y=0;held.clear();screen.visible=false;setTimeout(resize,0)});
 observer.position.y=.78;await renderer.xr.setSession(session);
};
let t=0,last=0,height=1.05;
renderer.setAnimationLoop(now=>{
 const dt=clamp((now-last)/1000,0,.08);last=now;
 if(!$('dialog').open)t+=dt;
 play(t);land.update(t);
 if(!renderer.xr.isPresenting){
   height=damp(height,started?.61:1.05,3,dt);
   eye.position.set(0,height,0);
   eye.rotation.set(started?pitch:-.18,yaw,0,'YXZ');
 }
 screen.visible=false;
 if(renderer.xr.isPresenting&&held.size){
   const cam=renderer.xr.getCamera();
   scope.position.copy(cam.position).add(observer.position);scope.quaternion.copy(cam.quaternion);
   screen.position.copy(scope.position);screen.quaternion.copy(cam.quaternion);screen.translateZ(-1);
   renderer.xr.enabled=false;renderer.setRenderTarget(target);renderer.render(scene,scope);
   renderer.setRenderTarget(null);renderer.xr.enabled=true;screen.visible=true;
 }
 renderer.render(scene,eye);
});
