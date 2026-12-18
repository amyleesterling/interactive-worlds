import {gesture} from './behaviors.js';
import {perform,emphasis,sprint} from './encounters.js';
import {splitLips,lionMouth} from './encounter-parts.js';
import {trunkChain,bindTrunk,elephantSprig} from './trunk.js';
import {porcupine} from './porcupine.js';
import {guardHairs,shortCoat} from './groom.js';
import {eyes} from './eyes.js';
// Runtime rigs for the 35 meshes in the Sunset Safari collection.
// Mesh-local landmarks are measured in units of standing height, with +Z
// forward and Y=0 at ground. The clips are illustrative, not motion capture.
import * as T from '../vendor/three.module.min.js';

const {smoothstep, clamp} = T.MathUtils;
const TAU = 2*Math.PI;
const {sin,cos,abs} = Math;

// Cycle length, time, low limb partition height, shoulder and hip landmarks.
// Each landmark is [body Z, body Y, knee Z, knee Y, ankle Z, ankle Y,
// optional side-to-side bias of ankle Z, optional X midline].
const gait = {
  zebra:[.63,1.02,.36, [.23,.62,.21,.27,.21,.075],[-.35,.65,-.43,.29,-.41,.075]],
  cheetah:[.69,.96,.40,[.43,.66,.43,.30,.42,.085,-.055],[-.06,.69,-.19,.27,-.19,.085,.073]],
  lion:[.62,1.19,.33,[.27,.65,.28,.27,.29,.09,-.036],[-.44,.66,-.54,.23,-.53,.09,-.08]],
  'thomsons-gazelle':[.51,.88,.37,[.063,.54,.04,.27,.042,.04,-.033],[-.198,.575,-.321,.28,-.335,.04,.042]],
  'african-buffalo':[.62,1.38,.31,[.18,.68,.17,.27,.18,.09,-.069],[-.61,.72,-.76,.32,-.75,.09,-.091]],
  'bat-eared-fox':[.53,.76,.308,[.193,.522,.244,.226,.292,.054,-.04,-.041],[-.263,.533,-.401,.204,-.376,.054,.019,-.006]],
  'banded-mongoose':[.61,.64,.259,[1.052,.61,1.042,.258,1.078,.064,-.08],[-.415,.624,-.446,.236,-.417,.058,.116]],
  'olive-baboon':[.62,1.07,.316,[.268,.636,.316,.259,.346,.05,-.054],[-.289,.572,-.359,.23,-.405,.052,.07]],
  'vervet-monkey':[.67,.88,.365,[.631,.611,.742,.285,.801,.048,-.036],[-.017,.63,-.081,.249,-.138,.05,-.129]],
  'common-warthog':[.62,.93,.31,[.17,.63,.19,.24,.22,.07,-.076],[-.5,.64,-.61,.29,-.56,.07,.065]],
  'spotted-hyena':[.58,.91,.314,[.247,.585,.269,.257,.314,.065],[-.328,.54,-.453,.20,-.367,.066]],
  'african-elephant':[.47,1.64,.31,[.16,.63,.17,.30,.18,.08,-.051],[-.31,.60,-.33,.27,-.33,.08,.041]],
  hippopotamus:[.38,1.15,.185,[.23,.415,.20,.19,.26,.067],[-.74,.43,-.84,.18,-.8,.067]]
};

// Base of neck, approximate skull pivot and tail base.
const body = {
  zebra:[.25,.66,.455,.82,-.46,.69],
  cheetah:[.39,.69,.555,.88,-.19,.77],
  lion:[.22,.66,.56,.8,-.5,.704],
  'thomsons-gazelle':[.105,.558,.222,.777,-.347,.617],
  'african-buffalo':[.35,.71,.586,.805,-.73,.89],
  'bat-eared-fox':[.253,.559,.493,.733,-.427,.502],
  'common-warthog':[.23,.71,.48,.60,-.714,.756],
  'spotted-hyena':[.262,.625,.466,.751,-.478,.602],
  'african-elephant':[.18,.75,.327,.825,-.48,.686],
  hippopotamus:[.47,.69,.764,.79,-.99,.82],
  giraffe:[.115,.58,.249,.9,-.226,.525],
  aardvark:[.46,.64,.747,.57,-.47,.578],
  'banded-mongoose':[1.096,.681,1.447,.787,-.651,.63],
  'naked-mole-rat':[.636,.60,.918,.714,-.96,.472],
  'striped-grass-mouse':[.54,.62,.92,.648,-.378,.307],
  'nile-monitor':[.81,.55,1.385,.83,-.08,.336],
  'vervet-monkey':[.729,.68,1.052,.813,-.427,.66],
  'olive-baboon':[.297,.687,.456,.835,-.431,.68],
  meerkat:[.015,.692,.054,.878,-.027,.286],
  'south-african-springhare':[.285,.573,.447,.664,-.13,.283],
  'lamarcks-dung-beetle':[.22,.67,.473,.58],
  'desert-locust':[.59,.46,.887,.513],
  'mound-building-termite':[.54,.44,.97,.443]
};
const birds = {
  'common-ostrich':[.111,.50,.196,.91],
  'grey-crowned-crane':[.068,.46,.15,.852],
  'helmeted-guineafowl':[.179,.582,.369,.811],
  'lilac-breasted-roller':[.332,.574,.486,.791],
  'red-billed-oxpecker':[.218,.493,.362,.807],
  'southern-ground-hornbill':[.223,.59,.316,.841],
  'white-backed-vulture':[.19,.632,.28,.82],
  'marabou-stork':[.064,.585,.057,.861],
  secretarybird:[.128,.566,.245,.824]
};

// The long, down-curved bills cross several horizontal neck bands.
// Weight the entire bill to the skull, including the part below the chin.
// Each pair gives the back and lower edge of the protruding bill.
const bill = {
  'marabou-stork':[.186,.62],
  'southern-ground-hornbill':[.449,.71],
  'grey-crowned-crane':[.258,.794],
  secretarybird:[.399,.811],
  'common-ostrich':[.262,.899],
  'red-billed-oxpecker':[.526,.845]
};

// Connected components below the belly separate paws from nearby tails,
// tusks and manes. Weld UV splits for classification only.
function findLimbs(geo, xyz, cut, fore, hind){
  const n=xyz.length, weld=new Uint32Array(n), parents=new Uint32Array(n), seen=new Map();
  function find(i){
    while(parents[i]!==i) i=parents[i]=parents[parents[i]];
    return i;
  }
  const q=x=>Math.round(x*100000);
  for(let i=0;i<n;i++){
    weld[i]=parents[i]=i;
    const [x,y,z]=xyz[i];
    if(y>cut+.35) continue;
    const key=q(x)+','+q(y)+','+q(z);
    if(seen.has(key)) weld[i]=parents[i]=seen.get(key);
    else seen.set(key,i);
  }
  const idx=geo.index.array;
  for(let i=0;i<idx.length;i+=3) for(let j=0;j<3;j++){
    const a=idx[i+j], b=idx[i+(j+1)%3];
    if(xyz[a][1]<cut && xyz[b][1]<cut) parents[find(a)]=find(b);
  }
  const feet=new Map();
  for(let i=0;i<n;i++){
    const [x,y,z]=xyz[i];
    if(y>.049) continue;
    const f=z>(fore[4]+hind[4])*.5;
    const leg=f?fore:hind;
    const side=x>(leg[7]||0)?1:-1;
    if(abs(z-leg[4]-side*(leg[6]||0))>.19) continue;
    feet.set(find(i),(f?0:2)+(side>0?0:1));
  }
  // Grow the measured foot regions over the actual triangle surface.
  // A short geodesic falloff around each shoulder prevents the belly,
  // tail or opposite leg from following the motion of a nearby joint.
  const score=new Float32Array(4*n), edges=new Float32Array(idx.length);
  for(let i=0;i<n;i++){
    const [x,y,z]=xyz[i];
    const tag=feet.get(find(i));
    if(tag===undefined) continue;
    score[4*weld[i]+tag]=1;
  }
  for(let i=0;i<idx.length;i++){
    const [x,y,z]=xyz[idx[i]];
    const [a,b,c]=xyz[idx[i%3===2?i-2:i+1]];
    edges[i]=Math.hypot(x-a,y-b,z-c)/.235;
  }
  for(let k=0;k<9;k++){
    let moved=false;
    for(let j=0;j<idx.length;j++){
      const i=k%2?idx.length-1-j:j;
      const a=weld[idx[i]]*4, b=weld[idx[i%3===2?i-2:i+1]]*4;
      for(let l=0;l<4;l++){
        const gap=score[a+l]-score[b+l];
        if(gap>edges[i]+1e-5){score[b+l]=score[a+l]-edges[i]; moved=true;}
        if(-gap>edges[i]+1e-5){score[a+l]=score[b+l]-edges[i]; moved=true;}
      }
    }
    if(!moved) break;
  }
  return i=>{
    const base=weld[i]*4;
    let best=0, second=0, tag;
    for(let k=0;k<4;k++){
      const w=score[base+k];
      if(w>best){second=best;best=w;tag=k;}
      else if(w>second) second=w;
    }
    return [tag,smoothstep(best,0,.98)*(1-.84*smoothstep(second,0,.6))];
  };
}

// Solve rotations and joint offsets from a planted paw trajectory. In
// stance, paw speed cancels forward travel. On recovery, the wrist folds
// forwards and the hock folds backwards. Lift and landing have zero slope.
function step(leg, cycle, stride, amount, H, bob,run){
  const {upper,knee,foot,front,side,mark,cub}=leg;
  const [z0,y0,kz,ky,az,ay,offset=0]=mark;
  // A gallop lands in close pairs instead of speeding up the walk.
  const phase=(cycle+(front?.76-.225*run:0)+(side>0?.5-.394*run:0))%1;
  const contact=.62-.275*run;
  const u=clamp((phase-contact)/(1-contact),0,1);
  const travel=(contact*.5-phase+u*u*(3-2*u))*stride;
  const swing=sin(u*Math.PI)**2;
  const footZ=az+side*offset+amount*(travel-side*offset*.83);
  const footY=ay+amount*(.106-.009*run)*stride*swing;
  const fraction=(y0-ky)/(y0-ay);
  const kneeZ=kz+side*offset*.5+(footZ-az-side*offset)*fraction+
    amount*stride*swing*(cub ? .58 : 1-.32*run)*(front ? .133 : -.117);
  const kneeY=ky+bob*(1-fraction)+(footY-ay)*fraction;
  const restKneeZ=kz+side*offset*.5, restFootZ=az+side*offset;
  const alpha=Math.atan2(restKneeZ-z0,y0-ky)-Math.atan2(kneeZ-z0,y0+bob-kneeY);
  const beta=Math.atan2(restFootZ-restKneeZ,ky-ay)-Math.atan2(footZ-kneeZ,kneeY-footY);
  upper.rotation.x=alpha;
  knee.rotation.x=beta-alpha;
  foot.rotation.x=-beta+amount*(.21+.19*run)*swing*cos(u*Math.PI);
  function offsetBone(bone, angle, dy, dz){
    bone.position.y=H*(cos(angle)*dy+sin(angle)*dz);
    bone.position.z=H*(cos(angle)*dz-sin(angle)*dy);
  }
  offsetBone(knee,alpha,kneeY-y0-bob,kneeZ-z0);
  offsetBone(foot,beta,footY-kneeY,footZ-kneeZ);
}

// Fit the standing cheetah before binding. The source feet align almost
// perfectly in profile. Stagger the paws and give the hocks more volume.
// Use the same height transform on the cub's skin and joint centres.
function fitCheetah(geo,xyz,H,origin,cub,limb){
  const colors=[];
  xyz.forEach(([x,y,z],i)=>{
    const [foot,mix]=limb(i);
    const front=foot<2;
    const side=foot%2===0?1:-1;
    const stance=mix*(1-smoothstep(y,.06,.56));
    const shin=mix*smoothstep(y,.035,.085)*(1-smoothstep(y,.21,.36));
    const chest=smoothstep(z,-.04,.18)*(1-smoothstep(z,.29,.47));
    const head=cub?smoothstep(z,.413,.527)*smoothstep(y,.66,.81):0;
    const mantle=cub?smoothstep(y,.66,.81)*smoothstep(z,-.25,-.08)*(1-smoothstep(z,.34,.51)):0;
    const X=x*(1+.23*head)+side*.021*stance;
    const Y=y+(cub?-.12*Math.min(y,.5)+.18*head*(y-.89)+.02*mantle:0)
      +(cub?.026:.065)*chest*(1-smoothstep(y,.47,.73))*(1-mix);
    const Z=z+side*(front?-.055:.073)*stance+shin*.23*(z-(front?.42:-.19))
      +head*(.2*(z-.57)-.026);
    geo.attributes.position.setXYZ(i,X*H+origin.x,Y*H+origin.y,Z*H+origin.z);
    if(cub)colors.push(1+.51*mantle,.99+.78*mantle,.97+1.14*mantle);
  });
  if(cub)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
}

export function rigAnimal(root,id,cub=false,high=true){
  if(id==='cape-porcupine')return porcupine(root);
  const original=root.getObjectByProperty('isMesh',true);
  const idle={stride:0,period:1,heading:0,update(){}};
  if(!original || original.isSkinnedMesh) return idle;
  const winged=id==='african-monarch'||id==='mopane-emperor-moth';
  const bird=Boolean(birds[id]);
  const data=body[id]||birds[id];
  if(!data&&!winged) return idle;
  const geo=original.geometry.clone();
  if(id==='african-monarch') geo.rotateX(Math.PI/2);
  geo.computeBoundingBox();
  const bounds=geo.boundingBox, H=bounds.max.y-bounds.min.y;
  const origin=bounds.getCenter(new T.Vector3());
  origin.y=bounds.min.y;
  const position=geo.attributes.position;
  const xyz=Array.from({length:position.count},(_,i)=>[
    (position.getX(i)-origin.x)/H,(position.getY(i)-origin.y)/H,(position.getZ(i)-origin.z)/H
  ]);
  const lip=id==='lion'?splitLips(geo,xyz):null;
  const [stride=0,period=1,cut,fore,hind]=gait[id]||[];
  const limb=stride?findLimbs(geo,xyz,cut,fore,hind):null;
  if(id==='cheetah')fitCheetah(geo,xyz,H,origin,cub,limb);
  const skin=new T.SkinnedMesh(geo,original.material);
  if(cub||['lion','common-warthog','african-elephant'].includes(id)){
    skin.material=skin.material.clone();
    skin.material.vertexColors=true;
    if(skin.material.map)skin.material.map.anisotropy=8;
    skin.material.roughness=.89;
    skin.material.metalness=0;
    skin.material.side=T.DoubleSide;
    skin.userData={...original.userData,privateMaterial:true};
    if(!cub){
      // Ambient occlusion at the sole falls away before the first joint.
      const rgb=new Float32Array(xyz.length*3);
      xyz.forEach(([,y],i)=>rgb.fill(.34+.66*smoothstep(y,0,.061),i*3,i*3+3));
      geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    }
  }
  skin.name=original.name;
  skin.castShadow=original.castShadow;
  skin.receiveShadow=original.receiveShadow;
  if(!skin.userData.privateMaterial)skin.userData=original.userData;
  skin.boundingBox=bounds.clone();
  geo.computeBoundingSphere();
  skin.boundingSphere=geo.boundingSphere.clone();
  skin.boundingSphere.radius*=1.3;
  const bones=[];
  const joint=(name,parent,z,y,x=0)=>{
    const b=new T.Bone();
    b.name=name;
    b.slot=bones.length;
    if(cub)y-=.12*Math.min(y,.5);
    const pivot=new T.Vector3(x,y,z).multiplyScalar(H).add(origin);
    b.position.copy(pivot);
    if(parent) b.position.sub(parent.pivot);
    b.pivot=pivot;
    bones.push(b);
    (parent||skin).add(b);
    return b;
  };
  const spine=joint('spine',null,0,.55);
  const jointIndices=new Uint16Array(xyz.length*4);
  const weights=new Float32Array(xyz.length*4);
  function weight(i,a,t=1,b=spine,portion=1){
    const j=i*4;
    jointIndices[j]=a.slot; jointIndices[j+1]=b.slot;
    weights[j]=t*portion; weights[j+1]=(1-t)*portion; weights[j+2]=1-portion;
  }
  const legs=[];
  const isElephant=id==='african-elephant';
  let wings,neck,upperNeck,head,tail,tip,trunk,tongue,left,right,ears;
  let jaw,openMouth,sprig;
  if(winged){
    left=joint('left wing',spine,0,.5,.28);
    right=joint('right wing',spine,0,.5,-.28);
    xyz.forEach(([x],i)=>weight(i,x>0?left:right,smoothstep(abs(x),.23,.51)));
  }else{
    const [nz,ny,hz,hy,tz,ty]=data;
    neck=joint('neck',spine,nz,ny);
    if(id==='thomsons-gazelle'){
      upperNeck=joint('upper neck',neck,.198,.672);
    }else if(id==='giraffe'||bird&&hy-ny>.25){
      upperNeck=joint('upper neck',neck,(nz+hz)*.5,(ny+hy)*.5);
    }
    head=joint('head',upperNeck||neck,cub?hz-.026:hz,hy);
    if(lip){
      jaw=joint('lower jaw',head,.679,.664,.104);
      openMouth=lionMouth(head,jaw,H,lip,xyz);
      openMouth(0);
    }
    const halfWidth=(bounds.max.x-bounds.min.x)/(2*H);
    if(bird){
      wings=[-1,1].map(side=>joint(side>0?'left wing':'right wing',spine,
        nz-.08,ny-.06,side*.45*halfWidth));
    }
    if(id==='nile-monitor'){
      tongue=new T.Group();
      tongue.position.set(.004,.897-hy,1.896-hz).multiplyScalar(H);
      const material=new T.MeshStandardMaterial({color:0x492535});
      for(const side of [0,-1,1]){
        const length=side?.13:.24;
        const geo=new T.CylinderGeometry(.003*H,.009*H,length*H,10);
        geo.rotateX(Math.PI/2).translate(0,0,length*H*.5);
        const part=new T.Mesh(geo,material);
        part.userData.privateMaterial=true;
        if(side){part.position.z=.23*H;part.rotation.y=side*.23;}
        tongue.add(part);
      }
      tongue.visible=false;
      head.add(tongue);
    }
    if(tz!==undefined){
      tail=joint('tail',spine,tz,ty);
      const end=id==='thomsons-gazelle'?[-.367,.529,.003]:
        id==='banded-mongoose'?[-1.185,.348]:
        id==='olive-baboon'?[-.701,.57]:id==='vervet-monkey'?[-.843,.342]:[tz-.14,ty-.24];
      tip=joint('tail end',tail,...end);
    }
    if(isElephant){
      trunk=trunkChain(head,joint);
      sprig=elephantSprig(skin,trunk.at(-1),H);
      sprig(-1,0);
    }
    if(isElephant || id==='zebra' || id==='bat-eared-fox'){
      ears=[-1,1].map(side=>{
        const [z,y,x]=isElephant?[.256,.83,side*.104]:
          id==='zebra'?[.495,.89,side*.041]:[.526-.013*side,.828,.016+side*.07];
        return joint(side>0?'left ear':'right ear',head,z,y,x);
      });
    }
    if(stride) for(const front of [true,false]) for(const side of [1,-1]){
      const mark=front?fore:hind;
      const [base,y,kz,ky,az,ay,bias=0,mid=0]=mark;
      const x=mid+side*.09;
      const label=(front?'fore':'hind')+(side>0?' left':' right');
      const upper=joint(label,spine,base,y,x);
      const knee=joint(label+' joint',upper,kz+side*bias*.5,ky,x);
      const foot=joint(label+' foot',knee,az+side*bias,ay,x);
      const rest=cub?mark.map((v,j)=>j%2 && j<=5?v-.12*Math.min(v,.5):v):mark;
      legs.push({upper,knee,foot,front,side,cub,mark:rest});
    }
    xyz.forEach(([x,y,z],i)=>{
      const [foot,legMix]=limb?limb(i):[];
      if(lip&&z>.665&&y>.592&&x>.01){
        weight(i,jaw,lip(i),head);
        return;
      }
      if(id==='common-warthog'&&z<-.696&&y>.3&&abs(x)<.035&&!legMix){
        const tether=smoothstep(-z,.703,.744);
        weight(i,tip,1-smoothstep(y,.465,.591),tail,tether);
        return;
      }
      if(isElephant&&z>.317&&y<.707&&!legMix){
        bindTrunk(i,x,y,z,trunk,head,weight,jointIndices);
        return;
      }
      let tailMix=tail?smoothstep(tz-z,-.028,stride ? .092 : .23):0;
      if(id==='thomsons-gazelle'&&y>.41&&z<-.34&&abs(x-.003)<.032){
        // The short tuft lies between the hocks, close to the hind legs.
        const tuft=smoothstep(-z,.34,.364)*smoothstep(y,.41,.46);
        weight(i,tip,1-smoothstep(y,.48,.557),tail,tuft);
        return;
      }
      if(id==='african-buffalo') tailMix*=1-smoothstep(abs(x),.012,.065);
      if(id==='banded-mongoose')tailMix=smoothstep(-z,.634,.817);
      if(id==='olive-baboon')tailMix*=smoothstep(-z,.437,.542);
      if(id==='meerkat')tailMix*=1-smoothstep(y,.281,.425);
      if(!stride && y<.37) tailMix*=smoothstep(y,.018,.36);
      if(!legMix && tailMix>0){
        const w=id==='banded-mongoose'?smoothstep(-z,.953,1.362):smoothstep((tz-z)+(ty-y),.22,.48);
        weight(i,tip,w,tail,tailMix);
        return;
      }
      if(legMix>0){
        const leg=legs[foot];
        const {mark,upper,knee}=leg;
        const ky=mark[3], ay=mark[5];
        if(y<(ay+ky)*.5) weight(i,leg.foot,1-smoothstep(y,ay-(cub?.034:.012),ay+(cub?.081:.055)),knee,legMix);
        else weight(i,knee,1-smoothstep(y,ky-(cub?.073:.042),ky+(cub?.095:.066)),upper,legMix);
        return;
      }
      if(id==='meerkat'){
        // The standing sentry has a vertical neck. Keep the rear of its
        // skull and both ears attached when it scans from side to side.
        weight(i,head,smoothstep(y,.813,.883),neck,smoothstep(y,.67,.797));
        return;
      }
      if(id==='thomsons-gazelle'){
        // Both horns and ears belong to the rigid skull, including the
        // tips sweeping back past the neck. Only the throat should bend.
        const u=y+.36*(z-.17);
        const neckBase=smoothstep(u,.475,.658)*smoothstep(z,-.04,.139);
        const skull=Math.max(smoothstep(y,.695,.774),smoothstep(z,.249,.284));
        if(skull>0)weight(i,head,skull,upperNeck,neckBase);
        else weight(i,upperNeck,smoothstep(u,.581,.703),neck,neckBase);
        return;
      }
      if(id==='spotted-hyena'){
        const skull=Math.max(smoothstep(z,.393,.514),smoothstep(y,.721,.805)*smoothstep(z,.291,.393));
        weight(i,head,skull,neck,smoothstep(z,.156,.373)*smoothstep(y,.387,.613));
        return;
      }
      if(id==='olive-baboon'||id==='banded-mongoose'){
        const base=smoothstep(y,.404,.625)*smoothstep(z,nz-.12,nz+.127);
        const skull=Math.max(smoothstep(z,hz-.079,hz+.083),smoothstep(y,.797,.91)*smoothstep(z,nz,hz));
        weight(i,head,skull,neck,base);
        return;
      }
      if(id==='vervet-monkey'){
        const base=smoothstep(z,.59,.949)*smoothstep(y,.376,.607);
        weight(i,head,smoothstep(z,.851,1.068),neck,base);
        return;
      }
      if(bird){
        const beak=bill[id];
        if(beak&&z>beak[0]&&y>beak[1]){
          weight(i,head);
          return;
        }
      }
      // Folded wings move only across the outer flanks. Leave a soft
      // transition to the breast, legs and the base of the neck.
      if(wings&&z<nz){
        const cover=smoothstep(abs(x)/halfWidth,.37,.88)*smoothstep(y,.25,ny-.03)*
          (1-smoothstep(z,nz-.15,nz))*(1-smoothstep(y,ny,ny+.12));
        if(cover>0){
          weight(i,wings[Number(x>0)],cover);
          return;
        }
      }
      if(upperNeck&&y>ny){
        const u=(y-ny)/(hy-ny);
        const blend=smoothstep(y,ny,ny+.115)*smoothstep(z,nz-.18,nz+.007);
        if(u<.72)weight(i,upperNeck,smoothstep(u,.28,.7),neck,blend);
        else weight(i,head,smoothstep(u,.73,1.03),upperNeck,blend);
        return;
      }
      const fox=id==='bat-eared-fox';
      const neckBlend=fox?smoothstep(z,.203,.385)*smoothstep(y,.419,.655):
        lip?smoothstep(y,.30,.65)*smoothstep(z,.14,.52):
        bird?smoothstep(y,ny+.013,hy-.01)*smoothstep(z,nz-.19,nz+.02):
        smoothstep(z+.19*(y-ny),nz-.077,nz+.14);
      const skull=fox?Math.max(smoothstep(y,.664,.788),smoothstep(z,.484,.565)):
        bird?smoothstep(y,hy-.052,hy+.056):smoothstep(z,hz-.07,hz+.074);
      weight(i,head,skull,neck,neckBlend*smoothstep(y,.09,.34));
      if(ears){
        const amount=isElephant?smoothstep(abs(x),.127,.221)*smoothstep(y,.604,.715)*smoothstep(z,.09,.19)
          :id==='zebra'?smoothstep(y,.886,.94)*smoothstep(abs(x),.026,.05)*smoothstep(z,.41,.48)
          :smoothstep(y,.818,.89)*smoothstep(abs(x-.014),.009,.041);
        if(amount>0){
          const ear=ears[Number(x>(id==='bat-eared-fox'?.014:0))];
          const j=i*4;
          jointIndices[j+3]=ear.slot;
          weights[j+3]=amount;
          for(let k=0;k<3;k++) weights[j+k]*=1-amount;
        }
      }
    });
  }

  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(jointIndices,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  skin.bind(new T.Skeleton(bones));
  original.parent.add(skin);
  original.removeFromParent();
  if(id==='lion'||id==='common-warthog')guardHairs(skin,id,xyz,H,high);
  if(high)shortCoat(skin,id,xyz,H);
  const blink=high&&head?eyes(id,head,H,head.pivot.clone().sub(origin)):null;
  const restY=spine.position.y;
  const joints={wings,neck,head,upperNeck,tail,tip,ears,trunk,tongue,openMouth,sprig};
  function update(t,walkAmount=0,s=-1,day='sunrise',gaitClock=t){
    if(winged){
      const flutter=id==='african-monarch' ? .56 : 1.2;
      const open=Math.max(emphasis(id,s),smoothstep(cos(t*(day==='sunset'?1.15:1.6)),-.74,.42));
      const flap=.09+.18*open+open*(.6*sin(t*TAU*5.4*flutter)+.1*sin(t*TAU*10.8*flutter));
      left.rotation.z=flap;
      right.rotation.z=-flap;
      return;
    }
    const walk=clamp(walkAmount,0,1);
    const cycle=gaitClock/period;
    const pulse=sin(cycle*TAU*2);
    const run=id==='common-warthog'?sprint(s)*walk:0;
    const length=stride+(1.04-stride)*run;
    const bob=walk*stride*(-.04+.014*pulse)+run*(.018+.027*sin(TAU*cycle-.51));
    spine.position.y=restY+H*bob;
    spine.scale.x=1+.009*sin(t*(bird?4.1:2.05));
    for(const leg of legs) step(leg,cycle,length,walk,H,bob,run);
    const look=sin(.83*t+.5*sin(t*.53));
    const scan=bird?Math.tanh(4*look)*.41:look*.16;
    const nod=.05*sin(1.32*t)+.026*sin(.31*t);
    neck.rotation.y=.34*scan;
    head.rotation.y=.73*scan+.032*sin(t*2.13);
    neck.rotation.x=nod+.051*walk*sin(cycle*TAU*2+.88);
    head.rotation.x=bird ? .1*Math.tanh(4*sin(1.77*t)):.026*cos(1.41*t);
    if(tail){
      const flick=sin(t*2.3)*(.101+.135*Math.pow(cos(t*.63),10));
      tail.rotation.y=flick*.55;
      tail.rotation.z=flick;
      tip.rotation.z=.16*sin(t*2.3-.9);
      tip.rotation.y=.124*sin(t*2.3-.9);
    }
    if(ears) for(let n=0;n<ears.length;n++){
      const side=n?1:-1;
      const twitch=sin(t*15.7+side)*Math.pow(cos(t*.92+side*.41),18);
      if(isElephant){
        ears[n].rotation.y=side*.34*sin(2.54*t+side*.18)*(.55+.45*cos(t*.65));
      }else {
        ears[n].rotation.y=0;
        ears[n].rotation.z=side*(.21*twitch+.065*sin(2.21*t+n));
        ears[n].rotation.x=.096*sin(t*1.73+n)+.32*twitch;
      }
    }
    gesture(id,t,walk,joints);
    perform(id,s,t,joints,day);
    blink?.(t,id==='lion'?emphasis(id,s):0);
  }
  return {stride,period,heading:0,update};
}
