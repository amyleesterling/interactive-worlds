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

test('the route moves, brakes on release, resumes automatically and parks at the next animal',()=>{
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
  drive.start(first,next,{manual:true});
  let t=0;
  function tick(frames,throttle=0,steering=0){
    let state;
    for(let i=0;i<frames;i++)state=drive.update(.02,t+=.02,first,{vr:true,throttle,steering});
    return state;
  }
  assert.equal(tick(30).progress,0);
  assert(tick(85,1,.9).progress>0);
  const stopped=tick(60);
  assert.equal(stopped.speed,0);
  assert.equal(tick(30).progress,stopped.progress);
  drive.resume();
  const end=tick(400);
  assert.equal(end.speed,0);
  assert.equal(end.progress,1);
  assert.equal(drive.driving,false);
  assert(Math.abs(world.position.length()-15)<.01);
  const parked=world.position.clone();
  tick(30,1);
  assert(world.position.equals(parked),'a new leg needs a deliberate start');
});
