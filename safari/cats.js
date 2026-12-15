import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

const {sin,cos,atan2,hypot,PI,acos}=Math;
const {clamp,smoothstep}=T.MathUtils;
const tau=2*PI;
const loader=new GLTFLoader();
export const loadModel=name=>loader.loadAsync('assets/hide/'+name+'.glb').then(g=>g.scene);

// The GLB contains a separate skeleton root and skinned surface. Each cub
// needs its own bone palette, but the buffers and coat are shared.
function makeCat(scene,size){
 const copy=scene.clone(true);
 const original=scene.getObjectByProperty('isSkinnedMesh',true);
 const mesh=copy.getObjectByProperty('isSkinnedMesh',true);
 const bones=original.skeleton.bones.map(b=>copy.getObjectByName(b.name));
 const joint=Object.fromEntries(bones.map(b=>[b.name,b]));
 mesh.bind(new T.Skeleton(bones,original.skeleton.boneInverses),original.bindMatrix);
 mesh.castShadow=mesh.receiveShadow=true;
 mesh.frustumCulled=false;
 copy.scale.setScalar(size);
 const {hips,chest,neck,head}=joint;
 const rest=hips.position.clone();
 const legs=[];
 for(const front of [false,true])for(const left of [false,true]){
   const code=(front?'front':'back')+(left?'L':'R');
   const chain=[0,1,2,3].map(n=>joint[code+n]);
   const pivot=chain[0].position.clone();
   if(front)pivot.add(chest.position);
   const offsets=chain.slice(1).map(b=>b.position.clone());
   const length=offsets.map(v=>hypot(v.z,v.y));
   const angles=offsets.map(v=>atan2(v.z,-v.y));
   const paw=offsets.reduce((a,b)=>a.add(b),rest.clone().add(pivot));
   legs.push({front,left,chain,pivot,length,angles,paw});
 }
 // Solve in the plane of each leg. First set hock/wrist angle and
 // solve the upper two segments by the cosine rule. Knees and elbows
 // fold in opposite directions. Only rotations change the leg pose.
 function pose(t,{distance,speed,sit,crouch,flight,airTime,grade,look}){
   const stride=.73;
   const cycle=distance/(size*stride);
   const phase=tau*cycle;
   const moving=clamp(speed/(size*.39),0,1);
   const breath=.003*sin(2.76*t);
   const lift=.014*moving*sin(phase*2);
   const settle=rest.y*(.61*sit+.255*crouch);
   // Extend from the hips on takeoff, reach ahead with the forepaws,
   // then fold the hind limbs under the body for a forefeet-first landing.
   const gather=smoothstep(airTime,.21,.79);
   const tilt=-.56*sit+.102*crouch+(-.24+.42*gather)*flight;
   hips.position.y=rest.y-settle+breath+lift-.023*moving;
   hips.rotation.x=tilt;
   neck.rotation.set(-.62*(grade+tilt)-.16*sit+.078*sin(1.7*t)+.19*crouch,.35*look,0);
   head.rotation.set(-.32*(grade+tilt)+.14*sit+.046*sin(t*2.1)+.05*moving*sin(phase*2),.67*look,.061*sin(1.64*t));
   for(const {front,left,chain,pivot,length,angles,paw} of legs){
     const [a,b,c]=length;
     const f=(cycle+(front?.76:0)+(left?.5:0))%1;
     const recovery=clamp((f-.61)/.39,0,1);
     const swing=sin(PI*recovery)**2*moving*(1-flight);
     const travel=(.305-f+smoothstep(recovery,0,1))*stride*moving*(1-flight);
     const startZ=rest.z+pivot.z*cos(tilt)+pivot.y*sin(tilt);
     const startY=hips.position.y+pivot.y*cos(tilt)-pivot.z*sin(tilt);
     const stagger=(left?1:-1)*(front?.044:.069)*(1-moving)*(1-sit);
     const targetZ=paw.z+stagger+travel+rest.y*(front?-.075:.59)*sit+(front?.36:-.32+.56*gather)*flight;
     const targetY=paw.y+.083*swing+(front?.22-.12*gather:.095+.17*gather)*flight;
     const angleC=angles[2]+(front?-.47:.45)*swing+(front?.07:1.12)*sit+
       (front?-.48:.86)*crouch+(front?.78:-.73+1.44*gather)*flight;
     const z=targetZ-startZ-c*sin(angleC), y=startY-targetY-c*cos(angleC);
     const d=clamp(hypot(z,y),Math.abs(a-b)+.00001,a+b-.00001);
     const branch=front?-1:1;
     const theta=atan2(z,y);
     const angleA=theta+branch*acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));
     const angleB=theta-branch*acos(clamp((b*b+d*d-a*a)/(2*b*d),-1,1));
     const global=[angles[0]-angleA,angles[1]-angleB,angles[2]-angleC,.23*swing+.25*flight];
     for(let i=0;i<4;i++)chain[i].rotation.x=global[i]-(i?global[i-1]:tilt);
   }
   // Counterbalance the forequarters and sweep the tail clear of the rock.
   const base=1.61*sit+.24*crouch+.27*flight-.5*grade;
   for(let k=0;k<5;k++){
     const bone=joint['tail'+k];
     bone.rotation.x=[base,-.20*sit,-.42*sit,-.46*sit,-.15*sit][k]+.036*sin(t*1.7-k*.6);
     bone.rotation.y=.159*sin(t*1.5-k*.59)+.093*moving*sin(phase-k*.63)+sit*.22;
   }
 }
 return {copy,size,pose};
}

export async function loadCats(group){
 const [mother,cub]=await Promise.all(['mother','cub'].map(loadModel));
 const family=[makeCat(mother,1),makeCat(cub,.52),makeCat(cub,.47),makeCat(cub,.55)];
 for(const m of family)group.add(m.copy);
 return family;
}
