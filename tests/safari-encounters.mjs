import test from 'node:test';
import assert from 'node:assert/strict';
import {Bone,Color,FogExp2,Group,HemisphereLight,DirectionalLight,Vector3} from '../vendor/three.module.min.js';
import {roster,animalFile,localModels} from '../safari/roster.js';
import {emphasis,windows,sprint,rattle,hornbill,liftTrunk} from '../safari/encounters.js';
import {trunkChain,trunkPose} from '../safari/trunk.js';
import {createDrive,warthogRun} from '../safari/drive.js';
import {fieldJournal} from '../safari/journal.js';
import {breaks,booms,withSound} from '../safari/sound-cues.js';
import {times,daylight} from '../safari/daylight.js';
import {readFile} from 'node:fs/promises';

test('all 35 stops have a timed action with a quiet start, peak and release',()=>{
  assert.deepEqual(new Set(Object.keys(windows)),new Set(roster));
  for(const id of roster){
    const [a,b,c]=windows[id];
    assert.ok(0<a&&a<b&&b<c,id);
    for(const s of [-1,a,b,c,c+1])assert.equal(emphasis(id,s),s===b?1:0,id);
    for(let s=0;s<c;s+=.05)assert.ok(emphasis(id,s)>=0&&emphasis(id,s)<=1,id);
  }
});

test('hornbill and porcupine respond within the inserted field sound',()=>{
  assert.equal(booms.length,4);
  const p=breaks['cape-porcupine'],h=breaks['southern-ground-hornbill'];
  assert.equal(rattle(p.at),0);
  assert.equal(rattle(p.at+.66),1);
  assert.equal(rattle(p.at+p.duration),0);
  for(const t of booms){
    assert.ok(t>h.at&&t<h.at+h.duration);
    assert.equal(hornbill(t+.116),1);
  }
  assert.equal(hornbill(h.at),0);
  assert.equal(hornbill(h.at+h.duration),0);
});

test('a field sound stays between the two phrases, with no loss of the second sentence',()=>{
  const sampleRate=1000;
  function buffer(numberOfChannels,length){
    const channels=Array.from({length:numberOfChannels},()=>new Float32Array(length));
    return {numberOfChannels,length,duration:length/sampleRate,sampleRate,getChannelData:i=>channels[i]};
  }
  const ctx={createBuffer:buffer},voice=buffer(1,7800),fx=buffer(2,1820);
  const cue=breaks['cape-porcupine'];
  voice.getChannelData(0).fill(.5,0,2405).fill(-.5,2405);
  fx.getChannelData(0).fill(.25);fx.getChannelData(1).fill(-.25);
  const sound=withSound(ctx,voice,fx,cue);
  assert.equal(sound.length,9620);
  for(const c of [0,1]){
    const track=sound.getChannelData(c);
    assert.equal(track[2222],.5);
    assert.equal(track[3000],c?-.25:.25);
    assert.equal(track.at(-1),-.5);
  }
  assert.equal(withSound(ctx,voice,null,cue),voice);
  assert.equal(withSound(ctx,voice,fx,{at:9,duration:1.82}),voice);
  assert.equal(withSound(ctx,voice,{...fx,sampleRate:48000},cue),voice);
});

test('the warthog crosses once with continuous travel and plants its feet at each end',()=>{
  for(const limit of [.57,1.54]){
    const pose=s=>warthogRun(s,limit,.82,.62,.93);
    assert.equal(pose(0).cross,limit);
    assert.equal(pose(0).weight,0);
    assert.ok(Math.abs(pose(8).cross+limit)<1e-9);
    assert.equal(pose(8).weight,0);
    let before=pose(0);
    for(let i=1;i<=760;i++){
      const time=i/100,now=pose(time);
      assert.ok(now.cross<=before.cross+1e-6&&before.cross-now.cross<.022);
      assert.ok(now.gaitClock>=before.gaitClock-1e-6);
      assert.equal(now.running,sprint(time));
      before=now;
    }
  }
});

test('the warthog waits at the roadside until the note starts',()=>{
  const road=createDrive(new Group());
  let amount=0;
  const model={
    id:'common-warthog',height:.82,extent:new Vector3(.43,.82,1.31),
    parent:new Group(),display:new Group(),pool:new Group(),
    rig:{stride:.62,period:.93,update(t,weight){amount=weight;}},
    stand(x,z,yaw){this.parent.position.set(x,0,z);this.parent.rotation.y=yaw;}
  };
  road.start(null,model,{instant:true});
  const step=s=>road.update(.05,5,model,{cue:s});
  step(-1);
  const start=model.parent.position.clone();
  for(let i=0;i<180;i++){
    step(-1);
    assert.equal(amount,0);
    assert.ok(start.distanceTo(model.parent.position)<1e-6);
  }
  step(5.2);
  assert.ok(amount>.92&&start.distanceTo(model.parent.position)>1);
  step(0);
  assert.ok(start.distanceTo(model.parent.position)<1e-6);
});

test('the trunk curls into a smooth arc and returns to its original reach',()=>{
  const head=new Group();
  const bones=trunkChain(head,(name,parent,z,y)=>{
    const bone=new Bone();bone.name=name;
    bone.pivot=new Vector3(0,y,z);
    bone.position.copy(bone.pivot);
    if(parent.pivot)bone.position.sub(parent.pivot);
    parent.add(bone);return bone;
  });
  assert.equal(bones.length,12);
  function end(s){
    trunkPose(bones,1,liftTrunk(s),s);
    head.updateMatrixWorld(true);
    return bones.at(-1).localToWorld(new Vector3(-.001,-.001,-.039));
  }
  const low=end(1.5),raised=end(6.5),rest=end(9.5);
  assert.ok(raised.y-low.y>.39);
  assert.ok(low.distanceTo(rest)<1e-6);
  let last=low;
  for(let i=160;i<900;i++){
    const next=end(i/100);
    assert.ok(next.distanceTo(last)<.018);
    last=next;
  }
});

test('the rebuilt skins form closed surfaces across UV seams',async()=>{
  assert.deepEqual(localModels,new Set(['african-elephant','common-warthog','cape-porcupine','lion']));
  for(const id of localModels){
    const glb=await readFile(new URL('../safari/'+animalFile(id),import.meta.url));
    assert.equal(glb.toString('ascii',0,4),'glTF');
    assert.equal(glb.readUInt32LE(8),glb.length);
    const json=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    const primitive=json.meshes[0].primitives[0];
    assert.ok(json.accessors[primitive.indices].count>=3*30000,id);
    assert.ok('NORMAL' in primitive.attributes);
    // All three GLBs store contiguous uncompressed positions and indices.
    // Weld coincident UV splits. Each edge needs two opposing windings.
    const start=28+glb.readUInt32LE(12);
    function accessor(i){
      const a=json.accessors[i],view=json.bufferViews[a.bufferView];
      return {...a,offset:start+(view.byteOffset||0)+(a.byteOffset||0)};
    }
    const p=accessor(primitive.attributes.POSITION),f=accessor(primitive.indices);
    assert.equal(p.componentType,5126);
    const positions=new Map(),weld=[];
    for(let i=0;i<p.count;i++){
      const key=[0,4,8].map(k=>glb.readFloatLE(p.offset+12*i+k)).join(',');
      if(!positions.has(key))positions.set(key,positions.size);
      weld.push(positions.get(key));
    }
    const at=i=>weld[f.componentType===5123?
      glb.readUInt16LE(f.offset+2*i):glb.readUInt32LE(f.offset+4*i)];
    const edges=new Set();
    for(let i=0;i<f.count;i+=3)for(let k=0;k<3;k++){
      const a=at(i+k),b=at(i+(k+1)%3);
      assert.ok(a!==undefined&&b!==undefined&&a!==b,id);
      const edge=a*p.count+b;
      assert.ok(!edges.has(edge),id+' repeated directed edge');
      edges.add(edge);
    }
    for(const edge of edges)assert.ok(edges.has((edge%p.count)*p.count+Math.floor(edge/p.count)),id+' open seam');
  }
});

test('a manual shutter press supersedes an automatic photo even if it encodes first',t=>{
  const elements=new Map();
  const previous=globalThis.document,image=globalThis.Image;
  globalThis.document={getElementById(id){
    if(!elements.has(id))elements.set(id,{});
    return elements.get(id);
  }};
  globalThis.Image=class {};
  t.after(()=>{
    if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
    if(image===undefined)delete globalThis.Image;else globalThis.Image=image;
  });
  const journal=fieldJournal(),encode=[],messages=[];
  const canvas={toBlob:cb=>encode.push(cb)};
  journal.mark('zebra','sunrise');
  journal.save('zebra',canvas,'sunrise',false,()=>{});
  journal.save('zebra',canvas,'sunset',true,msg=>messages.push(msg));
  assert.equal(encode.length,2);
  encode[1](new Blob(['manual'],{type:'image/jpeg'}));
  encode[0](new Blob(['auto'],{type:'image/jpeg'}));
  const photo=journal.photos.get('zebra');
  assert.equal(photo.day,'sunset');
  assert.equal(messages.length,1);
  URL.revokeObjectURL(photo.url);
});

test('changing the hour blends the same daylight weights across scene, sky and terrain',()=>{
  const scene={fog:new FogExp2(new Color())},shade={};
  const light=new HemisphereLight(),sun=new DirectionalLight();
  const day=daylight(scene,light,sun,new DirectionalLight(),new DirectionalLight(),shade);
  const colors=new Set();
  for(const time of times){
    day.set(time,true);day.update(0);
    colors.add(sun.color.getHex());
    assert.ok(day.value.x+day.value.y<=1);
    assert.ok(shade.opacity>0&&light.intensity>0);
  }
  assert.equal(colors.size,3);
  day.set('sunrise',false);day.update(.1);
  assert.ok(day.value.y>0&&day.value.y<1);
  for(let i=0;i<180;i++)day.update(.02);
  assert.equal(day.value.y,0);
});
