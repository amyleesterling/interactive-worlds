// node safari/tools/check-rigs.mjs /path/to/the-animal-game/public/models
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {Vector3} from '../../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {rigAnimal} from '../motion.js';
import {roster,animalFile,localModels} from '../roster.js';
import {encounterDetail} from '../detail.js';
import {warthogRun} from '../drive.js';

// Texture decoding is covered by the browser. Keep this test GPU-free.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
// The WebP extension probes a 1x1 data URL before loading a texture.
globalThis.Image=class {
  set src(url){this.height=1;queueMicrotask(()=>this.onload());}
};
const loader=new GLTFLoader(),point=new Vector3();
// Pick landmarks from the bill tips rather than the neck bands used to
// bind them. They should be rigid through both the call and preen cycles.
const billTip={
  'marabou-stork':.254,'southern-ground-hornbill':.503,
  'grey-crowned-crane':.286,secretarybird:.413,
  'common-ostrich':.277,'red-billed-oxpecker':.575
};
function checkLandmarks(id,skin){
  if(!(id in billTip)&&id!=='thomsons-gazelle')return;
  const {position:p,skinIndex:j,skinWeight:w}=skin.geometry.attributes;
  const {min,max}=skin.geometry.boundingBox,H=max.y-min.y;
  const head=skin.skeleton.bones.findIndex(b=>b.name==='head');
  let sampled=0;
  for(let i=0;i<p.count;i++){
    const y=(p.getY(i)-min.y)/H,z=(p.getZ(i)-(max.z+min.z)*.5)/H;
    if(id==='thomsons-gazelle' ? y<.9 : z<billTip[id]||y<.606)continue;
    let weight=0;
    for(let k=4*i;k<4*i+4;k++)if(j.array[k]===head)weight+=w.array[k];
    assert.ok(weight>.999,id+' rigid head landmarks');
    sampled++;
  }
  assert.ok(sampled>8,id+' missing head landmarks');
}
// Check one complete walk. Each foot must have a patch of skin near the
// ground. On its supporting half-step the vertical position is constant
// and the foot's motion relative to the body cancels forward travel.
function checkWalk(id,rig,skin,scene){
  if(!rig.stride)return;
  // The rig's stride is in bind-pose units. Subdivision can extend a
  // curved hoof or ear past the limits of that original bounding box.
  const {min,max}=skin.boundingBox,H=max.y-min.y;
  const {position:p,skinIndex:j,skinWeight:w}=skin.geometry.attributes;
  const feet=skin.skeleton.bones.filter(b=>b.name.endsWith(' foot'));
  assert.equal(feet.length,4,id);
  for(const foot of feet){
    const slot=skin.skeleton.bones.indexOf(foot),contact=[];
    for(let i=0;i<p.count;i++){
      if(p.getY(i)>min.y+.035*H)continue;
      for(let k=4*i;k<4*i+4;k++)if(j.array[k]===slot&&w.array[k]>.99)contact.push(i);
    }
    assert.ok(contact.length>=4,id+' missing sole on '+foot.name);
    const offset=(foot.name.startsWith('fore')?.76:0)+(foot.name.includes(' left')?.5:0);
    const i=contact.reduce((a,b)=>p.getY(a)<p.getY(b)?a:b);
    let stance,lift=0;
    for(let frame=0;frame<48;frame++){
      const phase=frame/48;
      rig.update((phase+2-offset)*rig.period,1);
      scene.updateMatrixWorld(true);
      skin.getVertexPosition(i,point);
      if(phase<.60){
        stance??=point.z;
        const drift=Math.abs((point.z-stance)/H+phase*rig.stride);
        assert.ok(drift<.00002,id+' '+foot.name+' slide '+drift);
        assert.ok(Math.abs(point.y-p.getY(i))/H<.00002,id+' planting '+foot.name);
      }
      lift=Math.max(lift,(point.y-p.getY(i))/H);
    }
    assert.ok(lift>.025,id+' recovery '+foot.name);
  }
}
for(const id of roster){
  const file=animalFile(id);
  const bytes=await readFile(localModels.has(id)?new URL('../'+file,import.meta.url):join(process.argv[2],file));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const rig=rigAnimal(scene,id),skins=[];
  scene.traverse(o=>{if(o.isSkinnedMesh)skins.push(o);});
  assert.equal(skins.filter(o=>!o.userData.strands).length,1,id);
  if(id==='cape-porcupine')assert.equal(skins.length,3,id);
  const detail=encounterDetail(scene,id);
  await detail(true,false);
  const flying=['african-monarch','mopane-emperor-moth'].includes(id);
  let triangles=0,drift=0;
  const used=new Set();
  for(const o of skins){
    const {position,skinIndex,skinWeight}=o.geometry.attributes;
    triangles+=o.geometry.index.count/3;
    assert.equal(position.count,skinWeight.count);
    for(let i=0;i<position.count;i++){
      let sum=0;
      for(let k=i*4;k<i*4+4;k++){
        assert.ok(skinIndex.array[k]<o.skeleton.bones.length,id);
        assert.ok(skinWeight.array[k]>=0,id);
        if(skinWeight.array[k]>.001)used.add(skinIndex.array[k]);
        sum+=skinWeight.array[k];
      }
      assert.ok(Math.abs(sum-1)<1e-5,id+' weights '+sum);
    }
    o.geometry.computeBoundingBox();
    if(!o.userData.strands){
      checkLandmarks(id,o);
      checkWalk(id,rig,o,scene);
    }
    const {min,max}=o.geometry.boundingBox,height=max.y-min.y;
    const feet=[];
    for(let i=0;i<position.count;i++)if(position.getY(i)<min.y+.01*height)feet.push(i);
    for(let frame=0;frame<93;frame++){
      const s=frame<48?-1:(frame-48)*.25;
      const run=id==='common-warthog'&&s>=0?warthogRun(s,1.54,.76,rig.stride,rig.period):null;
      const moving=rig.stride&&frame>=32&&frame<48;
      rig.update(moving?rig.period*(frame-32)/16:frame*.37,run?.weight??(moving?1:0),
        s,'sunset',run?.gaitClock);
      scene.updateMatrixWorld(true);
      for(const b of o.skeleton.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite),id);
      if(!moving&&!run?.weight&&o===skins[0])for(const i of feet){
        o.getVertexPosition(i,point);
        drift=Math.max(drift,Math.abs(point.y-position.getY(i))/height);
      }
    }
    // Replaying the same frame must not inherit the last ear or tail
    // angle from the previous playback.
    const pose=s=>{
      rig.update(4.17,0,s,'sunrise');
      scene.updateMatrixWorld(true);
      return o.skeleton.bones.flatMap(b=>b.matrixWorld.elements);
    };
    const rest=pose(-1),turn=pose(3.12);
    pose(3.85);
    assert.deepEqual(pose(-1),rest,id+' did not return to rest');
    assert.deepEqual(pose(3.12),turn,id+' replay changed pose');
  }
  const unused=skins[0].skeleton.bones.filter((_,i)=>!used.has(i));
  assert.deepEqual(unused.map(b=>b.name),[],id+' unused joints');
  if(!flying)assert.ok(drift<.002,id+' sliding');
  assert.ok(triangles>=60000,id);
  console.log(id,triangles,skins[0].skeleton.bones.length,'bones',flying?'wing motion':drift.toFixed(4)+' idle vertical drift');
  await detail(false);
}
