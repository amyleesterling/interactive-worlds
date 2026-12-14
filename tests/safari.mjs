// Run with node --test tests/safari.mjs on Node 22.12 or later.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Vector3} from '../vendor/three.module.min.js';
import {createControls} from '../safari/controls.js';
import {createDrive} from '../safari/drive.js';

function hands() {
  // Only the instruction labels need a canvas. Use real 3D geometry and poses.
  const context=new Proxy({}, {get:()=>()=>{}});
  const seat=new Group();
  let controls;
  try {
    globalThis.document={createElement:()=>({getContext:()=>context})};
    controls=createControls(seat);
  } finally {
    delete globalThis.document;
  }
  controls.show(true);
  const source=()=>({hand:new Map([['thumb-tip',{}],['index-finger-tip',{}]])});
  const left=source(), right=source();
  const session={inputSources:[left,right],visibilityState:'visible'};
  const frame={session,getJointPose:j=>j.transform?j:null};
  function set(hand,x,y,z,gap) {
    for (const [joint,tip] of hand.hand) {
      const offset=(joint==='thumb-tip'?-1:1)*gap/2;
      tip.transform={position:{x:x+offset,y,z}};
    }
  }
  const steer=(gap=.06,x=-.24,y=-.36,z=-.45)=>set(left,x,y,z,gap);
  const gas=(gap=.06,z=-.31)=>set(right,.21,-.37,z,gap);
  const step=(enabled=true)=>controls.update(frame,{},enabled,.02);
  return {left,session,steer,gas,step};
}

test('open, grip, turn both ways, push, then release',()=>{
  const {steer,gas,step}=hands();
  steer(.015);gas(.015);step();
  gas(.015,-.445);
  assert.equal(step().throttle,0,'closed on entry');
  steer();gas();step();
  steer(.016);gas(.016);
  const grip=step();
  assert.equal(grip.steering,0);
  assert.equal(grip.throttle,0);
  assert(grip.active);
  steer(.016,-.20,-.27,-.51);gas(.016,-.445);
  const right=step();
  assert(right.steering>.7);
  assert.equal(right.throttle,1);
  steer(.016,-.20,-.45,-.39);gas(.031,-.38);
  const left=step();
  assert(left.steering<-.7);
  assert(left.throttle<.6 && left.throttle>.4);
  steer();gas();
  const release=step();
  assert.equal(release.steering,0);
  assert.equal(release.throttle,0);
  assert(release.active,'suppress a late select event from the same pinch');
});

for(const reason of ['lost joint','lost hand','menu','blur']){
  test(reason+' stops acceleration until a fresh grip',()=>{
    const {left,session,steer,gas,step}=hands();
    steer();gas();step();
    steer(.016);gas(.016);step();
    gas(.016,-.445);
    assert.equal(step().throttle,1);
    const original=session.inputSources;
    if(reason==='lost joint')delete left.hand.get('index-finger-tip').transform;
    if(reason==='lost hand')session.inputSources=[left];
    if(reason==='blur')session.visibilityState='visible-blurred';
    assert.equal(step(reason!=='menu').throttle,0);
    session.inputSources=original;
    session.visibilityState='visible';
    steer(.016);gas(.016,-.445);step();
    gas(.016,-.491);
    assert.equal(step().throttle,0);
    steer();gas();step();gas(.016);step();gas(.016,-.445);
    assert.equal(step().throttle,1);
  });
}

test('leave the road, brake, reverse, steer, and request a ride back to the next animal',()=>{
  const world=new Group();
  const drive=createDrive(world);
  function animal(){
    const parent=new Group();
    return {
      parent,display:new Group(),pool:new Group(),height:1.4,extent:new Vector3(2,1.4,.6),
      rig:{stride:0,update(){}},stand(x,z){parent.position.set(x,0,z);},dispose(){parent.removeFromParent();}
    };
  }
  const first=animal(), next=animal();
  drive.start(null,first,{instant:true});
  drive.takeOver();
  let t=0;
  function tick(frames,throttle=0,steering=0){
    let state;
    for(let i=0;i<frames;i++)state=drive.update(.02,t+=.02,first,{vr:true,throttle,steering});
    return state;
  }
  assert.equal(tick(30).speed,0);
  const beyond=tick(250,1);
  assert(beyond.z<-25 && Math.abs(beyond.x)<.01 && drive.manual);
  const stopped=tick(70);
  assert.equal(stopped.speed,0);
  assert.equal(tick(30).z,stopped.z);
  const reversed=tick(90,-1);
  assert(reversed.z>stopped.z+3);
  tick(40);
  const turned=tick(64,1,.85);
  assert(turned.heading>.15 && turned.x>.1);
  const before=tick(50);
  drive.start(first,next);
  assert.equal(drive.manual,false);
  const after=tick(1);
  assert(Math.hypot(before.x-after.x,before.z-after.z)<.1);
  const end=tick(1700);
  assert.equal(end.speed,0);
  assert.equal(end.progress,1);
  assert.equal(drive.driving,false);
  assert(Math.abs(Math.hypot(end.x-15,end.z)-15)<.01);
  const parked=world.position.clone();
  tick(30,1);
  assert(world.position.distanceTo(parked)<.001);
});

import {driveFreely,createReturn,barriers,reserve} from '../safari/navigation.js';

test('a stopped jeep can back away from trees, animals and the edge',()=>{
  for(const obstacle of [{x:0,z:-6,r:3},{x:0,z:-6,r:3,animal:'lion'},null]){
    const p={x:0,z:0,heading:0,wheel:0,speed:0,mileage:0};
    const blocks=obstacle?[obstacle]:[];
    for(let i=0;i<420;i++)driveFreely(p,.05,1,0,blocks,false);
    assert.equal(p.speed,0);
    assert(p.warning);
    assert(Math.hypot(p.x-reserve.x,p.z)<=80);
    if(obstacle)assert(p.z>=-3);
    const z=p.z;
    for(let i=0;i<25;i++)driveFreely(p,.05,-1,0,blocks,false);
    assert(p.z>z+1);
  }
});

test('the guide finds clear paths from across the reserve',()=>{
  const blocks=barriers([]);
  const clear=p=>blocks.every(b=>Math.hypot(b.x-p.x,b.z-p.z)>=b.r-.01);
  let count=0;
  for(let i=0;i<52;i++){
    const p={x:15+78*Math.cos(i*2),z:78*Math.sin(i*2),heading:i};
    if(!clear(p))continue;
    const end={x:0,z:0,heading:0};
    const path=createReturn(p,end,blocks);
    assert(path);
    let finished=false;
    for(let j=0;j<1200&&!finished;j++){
      finished=path.step(.05,true);
      assert(clear(p));
    }
    assert(finished);
    assert(Math.hypot(p.x,p.z)<.001);
    count++;
  }
  assert(count>=35);
});
