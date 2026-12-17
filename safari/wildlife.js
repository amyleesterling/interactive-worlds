import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {animalFile} from './roster.js';
import {species} from './species.js';
import {rigAnimal} from './motion.js';
import {rollingBeetle} from './beetle.js';
import {ground} from './ground.js';

const main='https://amyleesterling.github.io/the-animal-game/models/';
const backup='https://raw.githubusercontent.com/amyleesterling/the-animal-game/bf658e85ca4287780415f7618c3e171666f4af13/public/models/';
const loader=new GLTFLoader();
const library=new Map(), users=new Map();
function load(id) {
  if(!library.has(id)){
    const task=(async()=>{
      const file=animalFile(id);
      for(const prefix of [main,backup]){
        try {
          const r=await fetch(prefix+file,{signal:AbortSignal.timeout(18000)});
          if(!r.ok)throw Error(r.status);
          return (await loader.parseAsync(await r.arrayBuffer(),'')).scene;
        } catch (e) { if(prefix===backup){library.delete(id);throw e;} }
      }
    })();
    library.set(id,task);
  }
  return library.get(id);
}
const occlusion=document.createElement('canvas');
occlusion.width=occlusion.height=128;
const ctx=occlusion.getContext('2d');
const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
gradient.addColorStop(0,'#220e08b3');gradient.addColorStop(.56,'#2415086a');gradient.addColorStop(1,'#20140700');
ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(occlusion),transparent:true,depthWrite:false});
const patch=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);

export async function animal(id,ratio=1) {
  const source=await load(id), copy=source.clone(true);
  users.set(id,1+(users.get(id)||0));
  const parent=new T.Group(), display=new T.Group();
  const beetle=id==='lamarcks-dung-beetle';
  let rig=beetle?null:rigAnimal(copy,id,id==='cheetah' && ratio<.6);
  const bounds=new T.Box3().setFromObject(copy,true);
  const size=bounds.getSize(new T.Vector3());
  const center=bounds.getCenter(new T.Vector3());
  const width=id==='african-monarch'?.08:id==='mopane-emperor-moth'?.12:0;
  const height=width?width*size.y/size.x:species[id].height*ratio;
  copy.position.set(-center.x,-bounds.min.y,-center.z);
  display.add(copy);
  display.scale.setScalar(height/size.y);
  copy.traverse(obj=>{
    if(!obj.isMesh)return;
    obj.castShadow=true;
    obj.material.roughness=.89;
    obj.material.metalness=0;
    obj.material.side=T.DoubleSide;
  });
  const extent=size.clone().multiplyScalar(height/size.y);
  if(beetle){
    // Measure standing height before posing the beetle against its ball.
    rig=rollingBeetle(copy,patch,shadow);
    copy.position.set(0,0,0);
    extent.copy(rig.study.size).multiplyScalar(display.scale.x);
  }
  const pool=new T.Mesh(patch,shadow);
  // The beetle carries its own contact shadows as it moves across the soil.
  if(!beetle){
    pool.scale.set(Math.max(extent.x*2.2,height*.75),1,extent.z*1.24);
    pool.renderOrder=2;
    parent.add(pool);
  }
  parent.add(display);
  return {
    id,rig,height,extent,parent,display,pool,
    stand(x,z,heading){
      parent.rotation.set(0,heading,0);
      parent.position.set(x,ground(x,z),z);
      pool.position.y=.017;
    },
    dispose(){
      parent.removeFromParent();
      rig.dispose?.();
      copy.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.dispose();o.geometry.dispose();}});
      // Models reused in the background stay resident. Release large texture
      // allocations for species the visitor has moved past.
      users.set(id,users.get(id)-1);
      if(!users.get(id) && !herd.has(id) && library.get(id)){
        library.delete(id);
        source.traverse(o=>{
          if(!o.isMesh)return;
          for(const map of new Set(Object.values(o.material).filter(v=>v?.isTexture))){
            map.dispose();map.image?.close?.();
          }
          o.material.dispose();o.geometry.dispose();
        });
      }
    }
  };
}

// Keep the road clear all the way around the loop.
const cast=[
 ['giraffe',-9,-20,1.1,1],['giraffe',-13,-22,.65,.75],
 ['african-elephant',9,-26,-1.41,1],['african-elephant',13,-28,-1.42,.67],
 ['zebra',-7,-12,1.07,.96],['zebra',-9,-14,1.35,.72],
 ['thomsons-gazelle',8,-4,-1.14,1],['thomsons-gazelle',10,-6,1.8,.84],
 ['zebra',26,-24,1.48,.91],['zebra',38,-12,-1.1,.9],['zebra',-8,13,.9,1],
 ['giraffe',37,17,-1.8,.85],['giraffe',19,25,2.6,.9],
 ['african-elephant',17,7,2.62,.95],['african-elephant',8,24,1.3,.83],
 // Family groups and solitary animals beyond the tour. Leave open runs
 // on both sides of the water and gaps between the western rock outcrops.
 ['african-elephant',53,-26,1.44,1],['african-elephant',54,-30,1.21,.64],
 ['giraffe',73,-14,1.2,1],['thomsons-gazelle',54,-12,1.96,1],
 ['zebra',-12,-37,.36,1],['zebra',-16,-35,.65,.86],
 ['common-ostrich',-22,27,1.6,1],['common-ostrich',-19,32,-1.27,.94],
 ['lion',-33,-3,1.84,1],['lion',-30,-5,1.14,.83],
 ['common-warthog',19,43,-.87,1],['common-warthog',16,46,-.97,.78],
 ['african-buffalo',54,35,-1.76,1],['african-buffalo',56,39,-1.36,.96],
 ['giraffe',32,-49,-1.32,1],['thomsons-gazelle',-28,8,-.7,.92],
];
const herd=new Set(cast.map(row=>row[0]));
export function populate(group) {
  const others=[];
  (async()=>{
    for(const [id,x,z,yaw,scale] of cast){
      try {
        const model=await animal(id,scale);
        model.stand(x,z,yaw);
        group.add(model.parent);
        others.push(model);
      } catch { /* A missing background animal cannot block a visit. */ }
    }
  })();
  return {others,update(t,pose){
    for(let i=0;i<others.length;i++){
      const a=others[i],p=a.parent.position;
      const distance=Math.hypot(p.x-(pose?.x||0),p.z-(pose?.z||0));
      a.parent.visible=distance<69;
      if(!a.parent.visible)continue;
      // Far animals use a lower pose update rate. Their movement is sub-pixel.
      const clock=t*(.8+i*.032)+i*6.88;
      if(distance>22 && Math.floor(clock*8)===a.tick)continue;
      a.tick=Math.floor(clock*8);
      a.rig.update(clock,0);
    }
  }};
}
