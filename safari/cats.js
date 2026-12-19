import {footholds} from './footholds.js';
import {media} from './media.js';
import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

const {sin,cos,atan2,hypot,PI,acos}=Math;
const {clamp,smoothstep}=T.MathUtils;
const tau=2*PI;
const loader=new GLTFLoader();
export const loadModel=name=>loader.loadAsync(media('hide/'+name+'.glb').href).then(g=>g.scene);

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
   const leg={front,left,chain,pivot,length,angles,paw};
   leg.place=footholds(leg);legs.push(leg);
 }
 const rotation=new T.Quaternion(),prev=new T.Quaternion(),axis=new T.Euler();
 function pose(t,{distance,speed,sit,crouch,flight,airTime,grade,look},path){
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
   // Lower the shoulders enough to keep all support paws reachable.
   for(const leg of legs){
     const {front,pivot,length,angles}=leg;
     const [a,b,c]=length;
     const p=leg.place(copy,path,sit,flight,gather);
     const z=rest.z+pivot.z*cos(tilt)+pivot.y*sin(tilt);
     const y=pivot.y*cos(tilt)-pivot.z*sin(tilt);
     leg.dx=p.x-pivot.x;leg.dz=p.z-z;leg.dy=y-p.y;
     const radius=a+b+c-.002;
     const reach=Math.sqrt(Math.max(0,radius*radius-leg.dx**2-leg.dz**2));
     if(!flight)hips.position.y=Math.min(hips.position.y,reach-leg.dy);
     leg.angle=angles[2]+(front?-.47:.45)*leg.swing+(front?.07:1.12)*sit+
       (front?-.48:.86)*crouch+(front?.78:-.73+1.44*gather)*flight;
   }
   // Rotate the plane of the limb sideways into the print. Solve the
   // wrist or hock and the two long bones without stretching the skin.
   for(const {front,chain,length,angles,dx,dz,dy,angle,pawTilt} of legs){
     const [a,b,c]=length,down=hips.position.y+dy;
     const bank=atan2(dx,down),rise=hypot(down,dx),span=hypot(dz,rise);
     const aim=atan2(dz,rise);
     const limit=acos(clamp((span*span+c*c-(a+b-.0004)**2)/(2*span*c),-1,1));
     const angleC=aim+clamp(angle-aim,-limit,limit);
     const z=dz-c*sin(angleC),y=rise-c*cos(angleC);
     const d=clamp(hypot(z,y),Math.abs(a-b)+.00001,a+b-.00001);
     const branch=front?-1:1;
     const theta=atan2(z,y);
     const angleA=theta+branch*acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));
     const angleB=theta-branch*acos(clamp((b*b+d*d-a*a)/(2*b*d),-1,1));
     const global=[angles[0]-angleA,angles[1]-angleB,angles[2]-angleC];
     prev.copy(hips.quaternion).invert();
     for(let i=0;i<4;i++){
       rotation.setFromEuler(i===3?pawTilt:axis.set(global[i],0,bank,'ZXY'));
       chain[i].quaternion.multiplyQuaternions(prev,rotation);
       prev.copy(rotation).invert();
     }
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
