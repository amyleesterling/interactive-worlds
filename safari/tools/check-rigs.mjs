// node safari/tools/check-rigs.mjs /path/to/the-animal-game/public/models
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {Vector3} from '../../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {rigAnimal} from '../motion.js';
import {roster,animalFile} from '../roster.js';
import {encounterDetail} from '../detail.js';

// Texture decoding is covered by the browser. Keep this test GPU-free.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const loader=new GLTFLoader(),point=new Vector3();
for(const id of roster){
  const bytes=await readFile(join(process.argv[2],animalFile(id)));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const rig=rigAnimal(scene,id),skins=[];
  scene.traverse(o=>{if(o.isSkinnedMesh)skins.push(o);});
  assert.equal(skins.length,id==='cape-porcupine'?6:1,id);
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
    const {min,max}=o.geometry.boundingBox,height=max.y-min.y;
    const feet=[];
    for(let i=0;i<position.count;i++)if(position.getY(i)<min.y+.01*height)feet.push(i);
    for(let frame=0;frame<48;frame++){
      const moving=rig.stride&&frame>=32;
      rig.update(moving?rig.period*(frame-32)/16:frame*.37,moving?1:0);
      scene.updateMatrixWorld(true);
      for(const b of o.skeleton.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite),id);
      if(!moving&&o===skins[0])for(const i of feet){
        o.getVertexPosition(i,point);
        drift=Math.max(drift,Math.abs(point.y-position.getY(i))/height);
      }
    }
  }
  const unused=skins[0].skeleton.bones.filter((_,i)=>!used.has(i));
  assert.deepEqual(unused.map(b=>b.name),[],id+' unused joints');
  if(!flying)assert.ok(drift<.002,id+' sliding');
  assert.ok(triangles>=60000,id);
  console.log(id,triangles,skins[0].skeleton.bones.length,'bones',flying?'wing motion':drift.toFixed(4)+' idle vertical drift');
  await detail(false);
}
