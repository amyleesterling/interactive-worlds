import * as T from './vendor/three.module.min.js';
import {createRoute} from './wing-route.js';
import {floorAhead, elevation} from './island.js';

const {damp,clamp} = T.MathUtils;
const wrap = angle => Math.atan2(Math.sin(angle),Math.cos(angle));

// The whole local tracking space travels. Never overwrite the headset pose,
// tilt the horizon or put the lead bird on the viewer's head.
export function wingFlight(rig, birds) {
  const loop = createRoute();
  const length = loop.getLength();
  const ahead = new T.Vector3(), behind = new T.Vector3();
  const forward = new T.Vector3(), steering = new T.Vector3();
  const next = new T.Vector3();
  let course, pitch, bank, distance, speed, seconds, free, state, note;

  function guidedPose(dt) {
    distance = (distance+speed*dt)%length;
    loop.getPointAt(distance/length,rig.position);
    // Smooth the heading across knots and the join at the start of the loop.
    loop.getPointAt(((distance+8)%length)/length,ahead);
    loop.getPointAt(((distance-8+length)%length)/length,behind);
    forward.subVectors(ahead,behind).normalize();
    const heading = Math.atan2(-forward.x,-forward.z);
    const yaw = wrap(heading-course);
    if (dt) bank = damp(bank,clamp(yaw/dt*1.6,-.48,.48),3,dt);
    course = heading;
    pitch = Math.asin(forward.y);
    rig.rotation.set(0,course,0);
  }

  function reset() {
    state = 'ready';
    distance = speed = seconds = course = bank = note = 0;
    free = false;
    guidedPose(0);
  }
  reset();

  function freePose(dt, look) {
    // Freeze the tracking space's yaw in steering mode. Looking changes
    // travel direction in the world without steering the headset itself.
    steering.copy(look).applyQuaternion(rig.quaternion);
    const yaw = wrap(Math.atan2(-steering.x,-steering.z)-course);
    const turn = clamp(yaw*2.8,-1.25,1.25);
    course += turn*dt;
    bank = damp(bank,turn*.36,4,dt);
    const climb = Math.asin(clamp(steering.y,-1,1));
    const command = Math.sign(climb)*Math.max(0,Math.abs(climb)-.065);
    const ground = floorAhead(rig.position,course);
    const safe = clamp((ground+4-rig.position.y)*.13,-.88,1.15);
    pitch = damp(pitch,clamp(Math.max(command,safe),-.85,1.15),4,dt);
    const step = speed*dt, horizontal = step*Math.cos(pitch);
    next.copy(rig.position);
    next.x -= horizontal*Math.sin(course);
    next.z -= horizontal*Math.cos(course);
    const floor = floorAhead(next,course);
    // Slow before a cliff, gaining height without a vertical teleport.
    const height = rig.position.y;
    if (floor <= height + step) {
      rig.position.copy(next);
      rig.position.y = clamp(height+step*Math.sin(pitch),floor,350);
    } else {
      rig.position.y = Math.min(350,height+step);
    }
  }

  function toggle(){
    if (state==='flying') {
      state = 'paused';
      speed = 0;
    } else state = 'flying';
  }
  function switchMode() {
    if (free) reset();
    else free = true;
  }
  function update(dt,look) {
    if (state!=='flying') return;
    seconds += dt;
    speed = damp(speed, free?11:11.5,1.9,dt);
    if (free) freePose(dt,look);
    else guidedPose(dt);
  }

  function flock(t){
    // The red-tailed tropicbird flies forward on its model's local +X axis.
    // Let it float across the flight line, dip ahead and bank into turns.
    const launch = T.MathUtils.smoothstep(seconds,0,1.35);
    const tilt = launch*clamp(pitch*.52,-.28,.22);
    for (let i=0;i<birds.length;i++){
      const bird = birds[i];
      const phase = .46*t+i*1.3;
      const span = i ? (i%2?-1:1)*(3+i+.9*Math.sin(phase)) : .68+.44*Math.sin(phase);
      const depth = i ? 7+i*2+1.3*Math.cos(phase) : 2.13+.25*Math.cos(.6*t);
      const height = i ? .68*i+.35*Math.sin(phase) : -.12+.095*Math.sin(t*1.7);
      bird.position.set(span,height+depth*tilt,-depth);
      bird.position.applyAxisAngle(up,course).add(rig.position);
      if (i) bird.position.y = Math.max(bird.position.y,elevation(bird.position.x,bird.position.z)+4);
      const bearing = i ? .12*Math.cos(phase) : .08*Math.sin(phase);
      const heading = course + Math.PI/2 + bearing + (i ? 0 : (1-launch)*1.61);
      bird.rotation.set(-bank+.054*Math.cos(t+i),heading,tilt+.06,'YZX');
      bird.userData.fly(t+i*1.3);
    }
  }
  const up = new T.Vector3(0,1,0);
  return {
    update, flock, reset, toggle, switchMode,
    get state(){return state;}, get free(){return free;},
    get seconds(){return seconds;}, get distance(){return distance;},
    get note(){return note;}, nextNote(count){note = (note+1)%count;}
  };
}
