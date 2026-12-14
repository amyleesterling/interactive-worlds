import * as T from './vendor/three.module.min.js';
import {createClouds} from './clouds.js';

const {clamp, damp} = T.MathUtils;
const turnSpeed = 1.18;
const swoopSeconds = 4.6;
const stick = document.querySelector('#stick');

// The camera travels in metres through the local clouds. Keep the remote
// coastline at infinity and keep the horizon level even when the bird banks.
export function createFlight(scene) {
  const clouds = createClouds(scene);
  const position = new T.Vector3();
  const steer = new T.Vector2();
  const keys = new Set();
  let heading = 0, pitch = 0, bank = 0, elapsed = 0;
  let swoopTime = 0;
  let paused = false;
  const pause = document.querySelector('#pause');
  const swoop = document.querySelector('#swoop');
  const guide = document.querySelector('#guide');

  function release() {
    keys.clear();
    steer.set(0,0);
    stick.hidden = true;
  }

  function setPaused(value) {
    paused = value;
    pause.setAttribute('aria-pressed', paused);
    pause.title = paused ? 'Resume flight' : 'Pause flight';
    pause.setAttribute('aria-label', pause.title);
    guide.textContent = paused ? 'Flight paused · Tap the bird to study it' : 'Drag to steer · Tap the bird to study it';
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
    steer.set(dx/72, dy/72).clampLength(0,1);
    stick.hidden = false;
    stick.style.left = x+'px';
    stick.style.top = y+'px';
    stick.firstElementChild.style.transform = 'translate('+steer.x*36+'px,'+steer.y*36+'px)';
  }

  function orient() {
    heading = 0;
    bank = 0;
    pitch = 0;
    swoopTime = 0;
    swoop.disabled = paused;
    release();
  }

  function reset() {
    orient();
    elapsed = 0;
    position.set(0,0,0);
    setPaused(false);
  }

  function update(dt, camera, lead) {
    if(paused) dt = 0;
    elapsed += dt;
    const turn = steer.x + Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const rise = -steer.y + Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
    bank = damp(bank,clamp(turn,-1,1),5,dt);
    heading -= turnSpeed * bank * dt;
    swoopTime = Math.max(0,swoopTime-dt);
    const phase = 1 - swoopTime/swoopSeconds;
    const dive = swoopTime ? -Math.sin(2*Math.PI*phase) : 0;
    const boost = Math.max(0, -dive);
    if (!paused && !swoopTime && swoop.disabled) swoop.disabled = false;
    pitch = damp(pitch,clamp(rise*.62+dive*.93,-1,.78),6,dt);
    const distance = (8+boost*8)*dt;
    position.x -= Math.sin(heading)*Math.cos(pitch)*distance;
    position.z -= Math.cos(heading)*Math.cos(pitch)*distance;
    position.y += Math.sin(pitch)*distance;
    camera.position.copy(position);
    camera.rotation.set(pitch-.14,heading,0,'YXZ');
    clouds.update(position);

    // The trailing camera follows the turn but the bird leads into the bank.
    const halfWidth = Math.tan(T.MathUtils.degToRad(camera.fov/2))*camera.aspect;
    const followDistance = Math.max(1.62, .97/halfWidth);
    lead.position.set(.12*bank,.025*Math.sin(elapsed*2.4),-followDistance);
    lead.position.applyQuaternion(camera.quaternion).add(position);
    lead.rotation.set(.61*bank+.035*Math.sin(elapsed),Math.PI/2-.22*bank,.31+dive*.10,'YZX');
    lead.quaternion.premultiply(camera.quaternion);
    lead.userData.fly(elapsed);
    return heading;
  }

  return {clouds, keys, point, update, release, reset, orient, get paused(){return paused;}};
}
