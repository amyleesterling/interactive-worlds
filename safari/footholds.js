// Map each leg's stance to a fixed patch of ground. Turning has its own
// stride cost, since the paws travel around the spine even at zero speed.
import * as T from '../vendor/three.module.min.js';
const {sin,cos,hypot,ceil,floor,abs,PI}=Math;
const {lerp,clamp,smoothstep}=T.MathUtils;
export function footholds(leg){
 const {left,front,paw}=leg;
 const offset=(front?.25:0)+(left?.5:0);
 const start=new T.Vector3(),end=start.clone(),pos=start.clone();
 const frame=new T.Quaternion(),axis=new T.Euler();
 const baseZ=paw.z+(left?1:-1)*(front?.024:.033);
 return function target(root,path,sit,flight,gather){
   const {a,b,turn,f,slope}=path;
   const scale=root.scale.y;
   const distance=hypot(b.x-a.x,b.z-a.z,b.height-a.height);
   const arc=distance/scale+abs(turn)*(scale<.7?.4:.51);
   const steps=ceil(arc/(scale<.7?.46:.54));
   const duration=steps+.19;
   const u=f*duration;
   const stride=clamp(floor(u-offset),0,steps-1);
   const liftOff=stride+offset;
   const reach=smoothstep(u,liftOff,liftOff+.44);
   const first=stride===0?0:(liftOff-.28)/duration;
   const last=stride===steps-1?1:(liftOff+.72)/duration;
   const step=steps?sin(PI*clamp((u-liftOff)/.44,0,1))**2*clamp(arc*4,0,1):0;
   // Move one pair of paws at a time into a folded sitting position.
   const tuck=front?smoothstep(sit,left?.01:.09,left?.34:.41):
     smoothstep(sit,left?.42:.49,left?.91:.99);
   const fold=sin(PI*tuck)**2;
   const z=lerp(baseZ,paw.z+(front?-.049:.39)*(scale<.7?.78:1),tuck);
   let pitch=0,yaw=0;
   if(steps&&b.kind!=='leap'){
     function at(v,out){
       const heading=a.yaw+turn*v;
       const x=lerp(a.x,b.x,v)+(cos(heading)*paw.x+sin(heading)*z)*scale;
       const depth=lerp(a.z,b.z,v)+(cos(heading)*z-sin(heading)*paw.x)*scale;
       const h=slope?slope(x):lerp(a.height,b.height,v);
       return out.set(x,h+scale*paw.y,depth);
     }
     pos.copy(at(first,start)).lerp(at(last,end),reach);
     pos.y+=step*scale*.078;
     frame.copy(root.quaternion).invert();
     pos.sub(root.position).multiplyScalar(1/scale).applyQuaternion(frame);
     yaw=turn*(lerp(first,last,reach)-f);
     pitch=slope?-root.rotation.x:0;
   }else pos.set(paw.x,paw.y,z);
   pos.z+=(front?.36:-.32+.56*gather)*flight;
   pos.y+=fold*(front?.038:.069)+(front?.22-.12*gather:.095+.17*gather)*flight;
   leg.swing=step+.65*fold;
   leg.pawTilt=axis.set(pitch+.21*leg.swing+.25*flight,yaw,0,'XYZ');
   return pos;
 };
}
