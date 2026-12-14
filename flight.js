import * as T from './vendor/three.module.min.js';
import {createClouds} from './clouds.js';
import {falls} from './coast.js';
import {elevation} from './island.js';

const {clamp,damp} = T.MathUtils;
const turnSpeed = 1.18;
const swoopSeconds = 4.6;
const stick = document.querySelector('#stick');
const altitude = document.querySelector('#altitude');
const destination = document.querySelector('#destination');
const direction = document.querySelector('#bearing');

// Sample the same surface used for rendering. Anticipate steep slopes so
// that the chase camera and both wingtips clear the ridge before it arrives.
function floorAhead(position, heading) {
  const dx = -Math.sin(heading), dz = -Math.cos(heading);
  let floor = 5;
  for(let d=0;d<=75;d+=2){
    const x = position.x+dx*d, z = position.z+dz*d;
    const ridge = Math.max(elevation(x,z),elevation(x+dz*2,z-dx*2),elevation(x-dz*2,z+dx*2));
    floor = Math.max(floor,ridge+7-.87*d);
  }
  return floor;
}

export function createFlight(scene) {
  const clouds = createClouds(scene);
  const position = new T.Vector3();
  const keys = new Set();
  let heading, pitch, targetPitch, bank, elapsed;
  let turn = 0, startPitch = null, swoopTime = 0;
  let paused = false;
  const pause = document.querySelector('#pause');
  const swoop = document.querySelector('#swoop');
  const guide = document.querySelector('#guide');

  // Sideways input turns while held. A vertical swipe sets a persistent
  // climb or descent angle, even when the finger leaves the screen.
  function release() {
    keys.clear();
    turn = 0;
    startPitch = null;
    stick.hidden = true;
  }

  function setPaused(value) {
    paused = value;
    pause.setAttribute('aria-pressed', paused);
    pause.title = paused ? 'Resume flight' : 'Pause flight';
    pause.setAttribute('aria-label', pause.title);
    guide.textContent = paused ? 'Flight paused · Tap the bird to study it' : 'Drag to steer · Swipe down to descend';
    swoop.disabled = paused || swoopTime > 0;
    release();
  }

  pause.onclick = () => setPaused(!paused);
  swoop.onclick = () => {
    swoopTime = swoopSeconds;
    swoop.disabled = true;
  };

  function point(x, y, dx, dy) {
    if(paused) return;
    if(startPitch===null) startPitch = targetPitch;
    const steer = new T.Vector2(dx/72, dy/72).clampLength(0,1);
    turn = Math.abs(dx)>8 ? steer.x : 0;
    const vertical = Math.sign(dy)*Math.max(0,Math.abs(dy)-9);
    targetPitch = clamp(startPitch-vertical/154,-1.12,.9);
    stick.hidden = false;
    stick.style.left = x+'px';
    stick.style.top = y+'px';
    stick.firstElementChild.style.transform = 'translate('+steer.x*36+'px,'+steer.y*36+'px)';
  }

  function bearing(){
    return Math.atan2(position.x-falls.x,position.z-falls.z);
  }

  function level(){
    targetPitch = 0;
    swoopTime = 0;
    swoop.disabled = paused;
    release();
  }
  document.querySelector('#level').onclick = level;

  function orient() {
    level();
    heading = bearing();
    bank = 0;
    const range = Math.hypot(position.x-falls.x,position.z-falls.z);
    targetPitch = clamp(Math.atan2(falls.y-position.y,range),-.85,.55);
  }
  destination.onclick = orient;

  function reset() {
    elapsed = 0;
    position.set(-40,85,0);
    orient();
    // Approach the cove above the beach with the falls in front.
    pitch = targetPitch = -.21;
    setPaused(false);
  }
  reset();

  function update(dt, camera, lead) {
    if(paused) dt = 0;
    elapsed += dt;
    const yawInput = turn + Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const rise = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
    targetPitch = clamp(targetPitch+rise*dt*.9,-1.12,.9);
    bank = damp(bank,clamp(yawInput,-1,1),5,dt);
    heading -= turnSpeed * bank * dt;
    swoopTime = Math.max(0,swoopTime-dt);
    const phase = 1 - swoopTime/swoopSeconds;
    const dive = swoopTime ? -Math.sin(2*Math.PI*phase) : 0;
    const boost = Math.max(0, -dive);
    if (!paused && !swoopTime && swoop.disabled) swoop.disabled = false;

    const floor = floorAhead(position,heading);
    const clearance = position.y-floor;
    const descent = clamp(targetPitch+dive*.82,-1.22,1.05);
    const safePitch = clamp((5-clearance)*.095,-1.22,.82);
    const goal = Math.min(Math.max(descent,safePitch),clamp((340-position.y)/35,0,1.05));
    if(!paused){
      let hint = 'Drag to steer · Swipe down to descend';
      if(safePitch>descent+.04 && clearance<9){
        hint = floor>10 ? 'Climbing to clear the terrain' : 'Skimming the water · Swipe up to climb';
      } else if(targetPitch<-.28){
        hint = 'Descending · Tap Level to glide';
      } else if(targetPitch>.05){
        hint = position.y>=339 ? 'At flight ceiling · Swipe down to descend' : 'Climbing · Tap Level to glide';
      }
      if(guide.textContent!==hint) guide.textContent = hint;
    }
    pitch = damp(pitch,goal,5,dt);
    const distance = (14+boost*7)*dt;
    position.x -= Math.sin(heading)*Math.cos(pitch)*distance;
    position.z -= Math.cos(heading)*Math.cos(pitch)*distance;
    position.y = clamp(position.y+Math.sin(pitch)*distance,floorAhead(position,heading),342);
    camera.position.copy(position);
    camera.rotation.set(pitch-.12,heading,0,'YXZ');
    clouds.update(position);

    // Show straight-line distance and height, not distance flown.
    const metres = Math.round(position.distanceTo(falls));
    const height = Math.round(position.y);
    if(altitude.textContent!==height+' m') altitude.textContent = height+' m';
    const label = 'Falls · '+metres+' m';
    if(destination.lastElementChild.textContent!==label) destination.lastElementChild.textContent = label;
    direction.style.transform = 'rotate('+(heading-bearing())+'rad)';

    const halfWidth = Math.tan(T.MathUtils.degToRad(camera.fov/2))*camera.aspect;
    const followDistance = Math.max(1.62, .97/halfWidth);
    lead.position.set(.12*bank,.025*Math.sin(elapsed*2.4),-followDistance);
    lead.position.applyQuaternion(camera.quaternion).add(position);
    lead.rotation.set(.61*bank+.035*Math.sin(elapsed),Math.PI/2-.22*bank,.27+dive*.1,'YZX');
    lead.quaternion.premultiply(camera.quaternion);
    lead.userData.fly(elapsed);
    return heading;
  }

  return {clouds, keys, point, update, release, reset, orient, get paused(){return paused;}};
}
