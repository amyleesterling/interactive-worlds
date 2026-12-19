// node --test tests/cheetahs.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {playCats} from '../safari/play.js';
import {loadCats} from '../safari/cats.js';
import {GLTFLoader} from '../safari/vendor/GLTFLoader.js';
import {Group,Vector3} from '../vendor/three.module.min.js';

test('Paws plant through all four paths, including the pivots on the rock and fork',async t=>{
  // Use the shipped bones and weights. The renderer alone needs the decoded fur maps.
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
  globalThis.ProgressEvent=class{ constructor(_,fields){Object.assign(this,fields)} };
  t.mock.method(GLTFLoader.prototype,'loadAsync',async function(src){
    const data=await readFile(new URL(src,new URL('../safari/',import.meta.url)));
    return this.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  });
  const group=new Group(),family=await loadCats(group);
  const paws=family.map(({copy})=>['frontL','frontR','backL','backR'].map(k=>copy.getObjectByName(k+'3')));
  assert.equal(new Set(paws.flat()).size,16);
  const fps=60,flights=[
    [[4.25,4.84],[14.25,14.85]],[[2.44,2.88],[7.39,7.75]],
    [[7.82,8.10],[15.33,15.7]],[[8.15,8.74]]
  ];
  const turns=[[4.84,6.62],[9.5,11.13],[4.1,6.1],[7,8.15]];
  const lifts=paws.map(()=>new Set());
  let last;
  for(let frame=0;frame<=fps*24;frame++){
    const time=frame/fps;
    playCats(family,time);
    group.updateMatrixWorld(true);
    const p=paws.map(legs=>legs.map(b=>b.getWorldPosition(new Vector3())));
    for(let i=0;i<family.length;i++){
      for(const point of p[i])assert.ok(point.toArray().every(Number.isFinite));
      if(!last||flights[i].some(([a,b])=>time>=a&&time<=b+1/fps))continue;
      const speeds=p[i].map((point,j)=>point.distanceTo(last[i][j])*fps);
      assert.ok(Math.min(...speeds)<.01,'No stationary paw on animal '+i+' at '+time+'s');
      if(time>turns[i][0]&&time<turns[i][1]){
        speeds.forEach((v,j)=>{if(v>.065)lifts[i].add(j)});
      }
    }
    last=p;
  }
  for(const moving of lifts)assert.equal(moving.size,4,'A paw stayed locked throughout a turn');
});
