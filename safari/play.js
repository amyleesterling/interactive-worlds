import {MathUtils} from '../vendor/three.module.min.js';
import {rock,fork} from './hide-land.js?v=paws1';
const {hypot,sin,cos,atan2,PI}=Math;
const {lerp,smoothstep}=MathUtils;
const cycle=24;
const R=rock.h, Z=fork.z, H=fork.h;
const right=PI/2,left=-PI/2;
const key=(t,x,z,yaw,height=0,kind='step')=>({t,x,z,yaw,height,kind});
// Arrival times in seconds. The climbing cub follows the top of the
// sloping fork. The two nearer cubs take turns stalking and springing.
const paths=[
 [key(0,-1.41,-4.68,1.77),key(4.25,-.13,-4.98,right),
  key(4.84,rock.x,rock.z,right,R,'leap'),key(6.62,rock.x,rock.z,-.8,R),
  key(13.2,rock.x,rock.z,-.8,R),key(14.25,rock.x,rock.z,-1.24,R),
  key(14.85,-.14,-4.58,-1.27,0,'leap'),key(18,-1.41,-4.68,-1.69),
  key(20.85,-1.41,-4.68,1.77),key(cycle,-1.41,-4.68,1.77)],
 [key(0,-1.1,-3.99,2.2),key(2.44,-1.1,-3.99,2.2),
  key(2.88,-.68,-4.45,2.25,0,'leap'),key(3.64,-.68,-4.45,.89),
  key(6.84,.18,-3.7,.91),key(7.39,.18,-3.7,1.64),
  key(7.75,.65,-3.71,1.62,0,'leap'),key(9.5,.65,-3.71,1.14),
  key(11.13,.76,-3.8,-1.56),key(16.1,-.29,-3.67,-1.41),
  key(17.02,-.29,-3.67,-.68),key(19.03,-.29,-3.67,-.68),
  key(21.97,-1.1,-3.99,-1.93),key(cycle,-1.1,-3.99,2.2)],
 [key(0,.46,-3.69,-.78),key(1.4,.46,-3.69,1.05),
  key(4.1,.88,-3.51,1.15),key(6.1,.88,-3.51,-1.39),key(7.82,.88,-3.51,-1.39),
  key(8.1,1.17,-3.49,-1.57,0,'leap'),key(10.15,1.18,-3.56,-1.6),
  key(14,.21,-3.29,-1.33),key(15.33,.21,-3.29,-1.99),
  key(15.7,-.16,-3.51,-1.99,0,'leap'),key(16.92,-.16,-3.51,1.25),
  key(20.25,.46,-3.69,1.91),key(22,.46,-3.69,-.78),key(cycle,.46,-3.69,-.78)],
 [key(0,.09,Z,left),key(1.62,fork.base,Z,left),
  key(5.36,-1.56,Z,left,H*.886,'climb'),key(7,-1.56,Z,left,H*.886),
  key(8.15,-1.56,Z,-.19,H*.886),key(8.74,-1.68,-4.14,-.18,0,'leap'),
  key(10.27,-1.68,-4.14,1.54),key(13.87,-.61,-4.27,1.78),
  key(15.63,-.61,-4.27,.85),key(17.85,-.61,-4.27,.85),
  key(19.4,-.61,-4.27,2.62),key(22.58,.09,Z,2.59),key(cycle,.09,Z,left)]
];
const windowed=(t,a,b,c,d)=>smoothstep(t,a,b)*(1-smoothstep(t,c,d));
const rest=[t=>windowed(t,6.72,7.72,12.23,13.14),()=>0,
 t=>windowed(t,6.11,6.64,7.03,7.57),t=>windowed(t,15.7,16.4,17.16,17.82)];
const angleDiff=(a,b)=>atan2(sin(b-a),cos(b-a));

// The upper fork levels off so the cub can turn before jumping down.
function barkHeight(x){
 return H*.886*MathUtils.clamp((fork.base-x-.035)/(fork.base+1.31),0,1);
}
export function playCats(family,time){
 const t=time%cycle;
 family.forEach(({copy,pose,size},i)=>{
   const keys=paths[i];
   let distance=0,crouch=0;
   for(let j=1;j<keys.length;j++){
     const a=keys[j-1],b=keys[j],dt=b.t-a.t;
     const leap=b.kind==='leap';
     const turn=angleDiff(a.yaw,b.yaw);
     const length=leap?0:hypot(b.x-a.x,b.z-a.z,b.height-a.height,turn*.164*size);
     if(t>=b.t){distance+=length;continue}
     const u=(t-a.t)/dt;
     const w=leap?u:smoothstep(u,0,1);
     const x=lerp(a.x,b.x,w),z=lerp(a.z,b.z,w);
     const speed=6*u*(1-u)*length/dt;
     // Constant horizontal velocity during flight. Solve the initial
     // vertical velocity from both landing heights and gravity (m/s²).
     const height=lerp(a.height,b.height,w)+(leap?4.905*dt*dt*u*(1-u):0);
     let grade=0;
     const branch=i===3&&j<=2;
     if(branch)grade=-atan2(barkHeight(x-.19)-barkHeight(x+.19),.38);
     for(let k=1;k<keys.length;k++)if(keys[k].kind==='leap'){
       const start=keys[k-1].t,end=keys[k].t;
       crouch+=windowed(t,start-.42,start-.12,start-.115,start)+.73*windowed(t,end-.03,end+.11,end+.13,end+.42);
     }
     if(i===1)crouch+=.5*(1-smoothstep(t,1.8,2.06)+smoothstep(t,22,23.9));
     copy.position.set(x,branch?.5*(barkHeight(x-.19)+barkHeight(x+.19)):height,z);
     copy.rotation.set(grade,a.yaw+w*turn,0,'YXZ');
     const flight=leap?sin(PI*u):0;
     const look=.32*sin(time*1.26+i)+.19*sin(time*2.27-i);
     pose(time+i,{distance:distance+w*length,speed,sit:rest[i](t),crouch,flight,airTime:leap?u:0,grade,look},
       {a,b,turn,f:w,slope:branch?barkHeight:null});
     break;
   }
 });
}
