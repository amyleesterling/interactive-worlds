import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from '../vendor/three.module.min.js';
import {createControls} from '../safari/controls.js';

test('reverse starts behind neutral, follows the grip and brakes on release',t=>{
  const context=new Proxy({}, {get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>context})};
  t.after(()=>{delete globalThis.document;});
  const seat=new Group();
  const controls=createControls(seat);
  controls.show(true);
  const arm=seat.getObjectByName('Hand throttle');
  const hand=new Map([['thumb-tip',{}],['index-finger-tip',{}]]);
  const frame={session:{inputSources:[{hand}]},getJointPose:j=>j};
  function move(z,pinched=true){
    for(const [name,tip] of hand){
      const x=.21+(name==='thumb-tip'?-1:1)*(pinched?.008:.03);
      tip.transform={position:{x,y:-.37,z}};
    }
    return controls.update(frame,{},true,.016).throttle;
  }
  const neutral=arm.rotation.x;
  move(-.31,false);
  assert.equal(move(-.31),0);
  assert.equal(move(-.45),1);
  assert(arm.rotation.x<neutral);
  assert.equal(move(-.285),0,'a small overshoot while slowing down is neutral');
  assert(Math.abs(move(-.25)+.5)<1e-6);
  assert.equal(move(-.21),-1);
  assert(arm.rotation.x>neutral);
  assert.equal(move(-.21,false),0);
  assert.equal(arm.rotation.x,neutral);
  assert.equal(move(-.27),0,'a new grip resets the starting position');
  assert.equal(move(-.17),-1);
  frame.session.inputSources=[];
  assert.equal(controls.update(frame,{},true,.016).throttle,0);
  assert.equal(arm.rotation.x,neutral);
});
