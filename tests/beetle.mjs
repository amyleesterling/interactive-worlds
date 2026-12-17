// Run with node --test tests/beetle.mjs. No model downloads or WebGL required.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {rollingBeetle} from '../safari/beetle.js';

function specimen(){
  // Bind the actual rig to markers at the six claws in the source GLB.
  const copy=new T.Group(),geo=new T.BufferGeometry();
  const left=[[.536,-.426,.914],[.777,-.426,.061],[.622,-.429,-.936]];
  const right=left.map(([x,y,z])=>[-x,y,z]);
  geo.setAttribute('position',new T.Float32BufferAttribute([...left,...right].flat(),3));
  copy.add(new T.Mesh(geo,new T.MeshStandardMaterial()));
  const shadow=new T.MeshBasicMaterial(),patch=new T.PlaneGeometry();
  // Stub only the two canvas textures. Joint matrices and skinning are real.
  const pixels=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
  const context=new Proxy({createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h)},
    {get:(obj,key)=>obj[key]??(()=>{})});
  globalThis.document={createElement:()=>({getContext:()=>context})};
  let rig;
  try{rig=rollingBeetle(copy,patch,shadow);}
  finally{delete globalThis.document;}
  const skin=copy.getObjectByProperty('isSkinnedMesh',true);
  const ball=copy.getObjectByName('Dung ball'),sand=copy.getObjectByName('Savanna sand');
  function frame(time,close=true){
    rig.update(time,0,close);
    copy.updateMatrixWorld(true);
    return ball.getWorldPosition(new T.Vector3());
  }
  return {skin,ball,sand,frame,rig,shadow,patch};
}

test('the beetle plants two feet on the ground and four on the rotating ball in alternation',()=>{
  const {skin,ball,sand,frame}=specimen();
  const radius=ball.geometry.parameters.radius;
  const lifts=Array(6).fill(0),last=Array(6).fill(null);
  for(let i=0;i<=360;i++){
    const center=frame(i/60);
    const distance=-ball.rotation.x*radius;
    const offset=(distance+center.z-ball.position.z)*sand.material.map.repeat.y/sand.geometry.parameters.height;
    assert.ok(sand.visible && Math.abs(offset%1-sand.material.map.offset.y)<1e-8);
    const planted=[];
    for(let j=0;j<6;j++){
      const tip=skin.localToWorld(skin.getVertexPosition(j,new T.Vector3()));
      const front=j%3===0;
      const gap=front ? tip.y-.003 : tip.distanceTo(center)-radius;
      assert.ok(gap>-.00001,'claws stay outside the ball and above ground');
      // Exclude the very first and last fractions of the return stroke.
      planted[j]=gap<.000001;
      if(!planted[j]){
        if(last[j])lifts[j]++;
        last[j]=null;
        continue;
      }
      // A planted claw stays on one grain of sand or one patch of dung.
      if(front)tip.z-=distance+center.z-ball.position.z;
      else ball.worldToLocal(tip);
      if(last[j])assert.ok(tip.distanceTo(last[j])<.00001,'no sliding through stance');
      last[j]=tip;
    }
    for(let j=0;j<3;j++)assert.ok(planted[j]||planted[j+3]);
    assert.equal(planted[1],planted[5]);
    assert.equal(planted[2],planted[4]);
  }
  assert.ok(lifts.every(n=>n>=13),'every leg takes repeated steps');
  assert.ok(ball.rotation.x < -2*Math.PI,'more than one complete turn');
});

test('Jeep travel matches ball rotation, pausing and changing views preserve the pose',()=>{
  const {frame,ball,sand,rig,skin,shadow,patch}=specimen();
  const radius=ball.geometry.parameters.radius;
  const start=frame(0,false);
  let previous=start,travel=0;
  for(let i=1;i<=240;i++){
    const center=frame(i/60,false);
    assert.equal(sand.visible,false);
    travel+=previous.distanceTo(center);
    previous=center;
  }
  assert.ok(start.distanceTo(previous)>radius*4);
  assert.ok(Math.abs(travel+radius*ball.rotation.x)<.02);
  const pose=skin.skeleton.bones.map(b=>b.matrix.clone()),angle=ball.rotation.x;
  frame(4,true);
  assert.ok(sand.visible);
  assert.equal(ball.rotation.x,angle);
  assert.deepEqual(frame(4,false),previous);
  assert.deepEqual(skin.skeleton.bones.map(b=>b.matrix),pose);
  let disposed=0;
  for(const mesh of [ball,sand])for(const resource of [mesh.geometry,mesh.material,mesh.material.map]){
    resource.addEventListener('dispose',()=>disposed++);
  }
  for(const resource of [shadow,patch])resource.addEventListener('dispose',()=>assert.fail('shared shadows'));
  rig.dispose();
  assert.equal(disposed,6);
});
