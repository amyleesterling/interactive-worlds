import {createCoast} from './coast.js';
import { createFlight } from './flight.js';
import * as T from './vendor/three.module.min.js';
import { tropicbird } from './bird.js';
import { chapters } from './chapters.js';

const get = id => document.getElementById(id);
const canvas = get('sky');
function notice(text) {
  get('help').textContent = text;
  document.querySelector('dialog').showModal();
}
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(65,1,.06,6000);
const rig = new T.Group();
rig.add(camera);
scene.add(rig);
let renderer;
try {
  renderer = new T.WebGLRenderer({canvas,antialias:true});
} catch (error) {
  document.querySelector('dialog h2').textContent = 'Graphics unavailable';
  notice('This flight needs WebGL 2. Enable hardware acceleration or use a WebGL browser.');
  throw error;
}
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
function resize(){
  if(renderer.xr.isPresenting) return;
  camera.aspect = innerWidth/innerHeight;
  camera.fov = camera.aspect<1 ? 82 : 68;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight,false);
}
resize();
window.addEventListener('resize',resize);
const map = new T.TextureLoader().load('assets/pacific.webp',undefined,undefined,()=>{
  notice('The panorama could not load. Check your connection and reload.');
});
map.colorSpace = T.SRGBColorSpace;
// Fade the back seam to a common strip of open sky and sea.
const sphere = new T.SphereGeometry(120,160,80);
sphere.scale(-1,1,1);
const environment = new T.ShaderMaterial({
  uniforms:{panorama:{value:map}},
  vertexShader:`
    varying vec2 coords;
    void main(){
      coords = uv;
      coords.y += .043 * sin(3.141593 * uv.y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    }`,
  fragmentShader:`
    varying vec2 coords;
    uniform sampler2D panorama;
    void main(){
      float edge = min(coords.x,1.-coords.x);
      vec4 ocean = texture2D(panorama,vec2(.24,coords.y));
      gl_FragColor = mix(ocean,texture2D(panorama,coords),smoothstep(.0,.075,edge));
      #include <colorspace_fragment>
    }`
});
const sky = new T.Mesh(sphere,environment);
sky.rotation.y = -Math.PI/2+.04;
scene.add(sky);
scene.add(new T.HemisphereLight(0xfffaff,0x93c8ff,1.65));
const sun = new T.DirectionalLight(0xfff0d3,2.15);
sun.position.set(-4,6,2);
scene.add(sun);
const birds = Array.from({length:4},()=>{
  const bird = tropicbird();
  scene.add(bird);
  return bird;
});

const coast = createCoast(scene,map);
const flight = createFlight(scene);
let view = 'intro';
let yaw = 0, pitch = 0;
let drag = null;
const touches = new Map();
let pinchWidth = 0;
const inspection = {azimuth:0, elevation:0, zoom:1, slow:false};
const ray = new T.Raycaster();

function center(){
  yaw = 0;
  pitch = 0;
  flight.orient();
}

function cancelGesture(){
  touches.clear();
  drag = null;
  flight.release();
}

function zoomBy(scale){
  inspection.zoom = T.MathUtils.clamp(inspection.zoom*scale,.65,2.6);
  get('smaller').disabled = inspection.zoom <= .65;
  get('larger').disabled = inspection.zoom >= 2.6;
}

function pinchDistance(){
  const [a,b] = touches.values();
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
}

function hitsBird(x,y){
  const point = new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight);
  ray.setFromCamera(point,camera);
  if(ray.intersectObject(birds[0]).length) return true;
  // Broaden the hit area near the body for a fingertip.
  const center = birds[0].position.clone().project(camera);
  return Math.hypot((point.x-center.x)*innerWidth/2,(point.y-center.y)*innerHeight/2)<36 && center.z<1;
}

get('center').onclick = center;
get('smaller').onclick = ()=>zoomBy(.8);
get('larger').onclick = ()=>zoomBy(1.25);
get('slow').onclick = ()=>{
  inspection.slow = !inspection.slow;
  get('slow').setAttribute('aria-pressed',inspection.slow);
};
canvas.onwheel = event=>{
  if(view!=='study') return;
  event.preventDefault();
  zoomBy(Math.exp(-event.deltaY*.0015));
};
canvas.onpointerdown = e=>{
  if(e.button!==0) return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size>1){
    drag = null;
    flight.release();
    pinchWidth = pinchDistance();
    return;
  }
  drag = {x:e.clientX,y:e.clientY,yaw,pitch,moved:false,
    elevation:inspection.elevation,azimuth:inspection.azimuth};
};
canvas.onpointermove = e=>{
  if(!touches.has(e.pointerId)) return;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size===2 && view==='study'){
    const width = pinchDistance();
    zoomBy(width/pinchWidth);
    pinchWidth = width;
  }
  if(!drag) return;
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
  if(Math.hypot(dx,dy)>6) drag.moved = true;
  if(!drag.moved) return;
  if(view==='flight'){
    flight.point(drag.x,drag.y,dx,dy);
  } else if(view==='study'){
    inspection.azimuth = drag.azimuth+dx*.009;
    inspection.elevation = T.MathUtils.clamp(drag.elevation+dy*.009,-1.57,1.57);
  } else {
    yaw = drag.yaw+dx*.004;
    pitch = drag.pitch+dy*.004;
  }
};
canvas.onpointerup = e=>{
  if(drag && !drag.moved && view!=='study' && hitsBird(e.clientX,e.clientY)) show(0);
};
canvas.onlostpointercapture = e=>{
  touches.delete(e.pointerId);
  drag = null;
  flight.release();
};
window.addEventListener('blur',cancelGesture);
window.addEventListener('keyup',e=>flight.keys.delete(e.key));
window.addEventListener('keydown',e=>{
  if(document.querySelector('dialog').open || renderer.xr.isPresenting) return;
  if(e.key.startsWith('Arrow')){
    const dx = Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
    const dy = Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown');
    if(view==='flight') flight.keys.add(e.key);
    if(view==='study'){
      inspection.azimuth += dx*.13;
      inspection.elevation = T.MathUtils.clamp(inspection.elevation+dy*.13,-1.57,1.57);
    }
    if(view==='intro'){
      yaw -= dx*.1;
      pitch += dy*.1;
    }
  } else if(e.key==='Home') center();
  else if(e.key==='Escape') show(-1,view==='study'?'flight':'intro');
  else if(e.code==='Space' && view==='flight' && e.target.tagName!=='BUTTON') get('swoop').click();
  else return;
  e.preventDefault();
});
get('full').hidden = !document.fullscreenEnabled;
get('full').onclick = async ()=>{
  if(document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};

let audio, audible = false, step = -1;
function narrate(){
  if(!window.speechSynthesis) return;
  speechSynthesis.cancel();
  if(!audible || step<0) return;
  const voice = new SpeechSynthesisUtterance(chapters[step][1]);
  voice.lang = 'en-US';
  voice.rate = .93;
  speechSynthesis.speak(voice);
}
get('audio').onclick = ()=>{
  if(!audio && window.AudioContext){
    audio = new AudioContext();
    const buffer = audio.createBuffer(1,audio.sampleRate*6,audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
    const wind = audio.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const filter = audio.createBiquadFilter();
    filter.frequency.value = 460;
    const gain = audio.createGain();
    gain.gain.value = .18;
    wind.connect(filter).connect(gain).connect(audio.destination);
    wind.start();
  }
  audible = !audible;
  if(audible) audio?.resume();
  else audio?.suspend();
  get('audio').setAttribute('aria-pressed',audible);
  get('audio').setAttribute('aria-label',audible?'Mute sound and narration':'Enable sound and narration');
  narrate();
};

// Render captions into the XR scene because browser controls disappear in VR.
const sheet = document.createElement('canvas');
sheet.width = 1200;
sheet.height = 380;
const ink = sheet.getContext('2d');
const captionMap = new T.CanvasTexture(sheet);
captionMap.colorSpace = T.SRGBColorSpace;
const card = new T.Mesh(new T.PlaneGeometry(1.74,.551),
  new T.MeshBasicMaterial({map:captionMap,transparent:true,depthTest:false}));
card.visible = false;
card.renderOrder = 10;
card.position.set(0,-.68,-1.84);
card.rotation.x = -.32;
scene.add(card);
function writeCard(){
  const [title,copy] = chapters[step] || ['On the Wing','Fly alongside the red-tailed tropicbird.'];
  ink.fillStyle = '#04243beb';
  ink.fillRect(0,0,1200,380);
  ink.fillStyle = 'white';
  ink.font = '56px Georgia';
  ink.fillText(title,45,75);
  ink.font = '38px sans-serif';
  let line = '', y = 143;
  for(const word of copy.split(' ')){
    if(ink.measureText(line+word).width>1100){
      ink.fillText(line,45,y);
      line = '';
      y+=48;
    }
    line+=word+' ';
  }
  ink.fillText(line,45,y);
  ink.font = '32px sans-serif';
  ink.fillStyle = '#a8f9e2';
  ink.fillText('Trigger to '+(step<0?'start':step===chapters.length-1?'finish':'continue'),45,345);
  captionMap.needsUpdate = true;
}
function show(index, destination='intro'){
  cancelGesture();
  step = index>=chapters.length ? -1 : index;
  view = step>=0 ? 'study' : destination;
  document.body.dataset.view = view;
  get('intro').hidden = view!=='intro';
  get('flight').hidden = view!=='flight';
  get('story').hidden = view!=='study';
  get('home').hidden = view==='intro';
  if(view==='intro'){
    yaw = pitch = 0;
    flight.reset();
  }
  if(view==='study'){
    get('step').textContent = 'Field note '+(step+1)+' / '+chapters.length;
    get('title').textContent = chapters[step][0];
    get('caption').textContent = chapters[step][1];
    get('back').disabled = step===0;
    get('next').textContent = step===chapters.length-1 ? 'Done' : 'Next';
    // Show a different aspect of the animal for each field note.
    const poses = [[3.24,-.55],[1.65,-.84],[3.42,.12],[2.9,.72],[3.5,-.36]];
    [inspection.azimuth,inspection.elevation] = poses[step];
    inspection.zoom = 1;
    zoomBy(1);
    placeStudy();
  }
  const directions = {
    intro:'Drag or use arrow keys to look around the Pacific sky.',
    study:'Drag or use arrow keys to rotate the bird. Pinch or scroll to zoom.',
    flight:'Drag left or right to turn. Swipe up or down to set a climb or descent. Select Level to level off. Tap the bird to study it.'
  };
  canvas.setAttribute('aria-label',directions[view]);
  writeCard();
  narrate();
}
get('start').onclick = ()=>show(-1,'flight');
get('study').onclick = ()=>show(0);
get('back').onclick = ()=>show(step-1);
get('next').onclick = ()=>show(step+1,'flight');
get('close').onclick = ()=>show(-1,'flight');
get('home').onclick = ()=>show(-1);
if(navigator.xr){
  navigator.xr.isSessionSupported('immersive-vr').then(supported=>{
    get('vr').hidden = !supported;
  }).catch(()=>{ get('vr').hidden = true; });
}
function exitVR(){
  renderer.xr.removeEventListener('sessionend',exitVR);
  camera.position.set(0,0,0);
  card.visible = false;
  rig.position.set(0,0,0);
  center();
  resize();
  placeStudy();
}
get('vr').onclick = async ()=>{
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-vr');
    session.addEventListener('select',()=>show(step+1));
    renderer.xr.addEventListener('sessionend',exitVR);
    cancelGesture();
    camera.position.set(0,0,0);
    camera.rotation.set(0,0,0);
    writeCard();
    rig.position.set(-40,85,0);
    card.position.set(-40,85-.68,-1.84);
    card.visible = true;
    await renderer.xr.setSession(session);
  } catch(error){
    if(session) await session.end().catch(()=>{});
    exitVR();
    notice('VR could not start. Check headset permissions and try again.');
  }
};

// Fit the model into the clear area above or beside the notes, even when
// a phone rotates or a translated caption wraps to another line.
const studyPosition = new T.Vector3();
const studyRotation = new T.Quaternion();
function placeStudy(){
  if(view!=='study') return;
  const story = get('story').getBoundingClientRect();
  const tools = get('inspection').getBoundingClientRect();
  const header = document.querySelector('header').getBoundingClientRect();
  const stacked = story.width>innerWidth*.6;
  const left = stacked ? 0 : story.right;
  const width = innerWidth-left;
  const height = Math.max(60,tools.top-header.bottom);
  const unit = 2*Math.tan(T.MathUtils.degToRad(camera.fov/2))/innerHeight;
  const depth = 1.68/(Math.min(width,height)*unit);
  studyPosition.set(left/2*unit*depth,(innerHeight/2-header.bottom-height/2)*unit*depth,-depth);
  studyRotation.setFromUnitVectors(new T.Vector3(0,0,1),studyPosition.clone().normalize().negate());
}
new ResizeObserver(placeStudy).observe(get('story'));
window.addEventListener('resize',placeStudy);

function inspectBird(lead,time){
  camera.position.set(0,0,0);
  camera.rotation.set(0,0,0);
  lead.position.copy(studyPosition).divideScalar(inspection.zoom);
  lead.quaternion.copy(studyRotation);
  lead.rotateZ(-.12);
  lead.rotateX(inspection.elevation);
  lead.rotateY(inspection.azimuth);
  lead.translateX(.2);
  lead.userData.fly(time);
}

function flyPast(time){
  // Flying companions follow a broad, shallow arc around the lead bird.
  for(let i=1;i<birds.length;i++){
    const angle = time*.12+i*.27-1.2;
    const radius = 8+i*3;
    const bird = birds[i];
    bird.position.set(radius*Math.sin(angle),i*.88+.42*Math.sin(time+i),-radius*Math.cos(angle));
    bird.position.add(renderer.xr.isPresenting ? rig.position : camera.position);
    bird.rotation.set(.23,-angle,0,'YXZ');
    bird.userData.fly(time+i*1.7);
  }
}

let time = 0, previous = 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(now=>{
  const vr = renderer.xr.isPresenting;
  const dt = Math.min(.05,Math.max(0,(now-previous)/1000));
  previous = now;
  const isFlying = !vr && view==='flight';
  const studying = !vr && view==='study';
  const stopped = isFlying ? flight.paused : step<0 && reduced.matches;
  if(!stopped) time += dt*(studying && inspection.slow ? .25 : 1);
  const lead = birds[0];
  flight.clouds.group.visible = isFlying;
  if(isFlying){
    yaw = flight.update(dt,camera,lead);
  } else if(studying){
    inspectBird(lead,time);
  } else {
    if(!vr){
      pitch = T.MathUtils.clamp(pitch,-1.5,1.5);
      camera.position.set(0,0,0);
      camera.rotation.set(pitch,yaw,0,'YXZ');
    }
    const narrow = !vr && camera.aspect<1;
    const x = vr ? 0 : narrow ? -.30 : .65;
    lead.position.set(x+.16*Math.sin(time*.51),.14+.09*Math.cos(time*.83),(narrow ? -2.35 : -1.98)-.13*Math.sin(time*.68));
    lead.rotation.set(-.56+.18*Math.sin(time*.74),3.32+.14*Math.cos(time*.62),.05,'YXZ');
    lead.userData.fly(time);
  }
  if(vr) lead.position.add(rig.position);
  coast.group.visible = vr || isFlying;
  sky.visible = !coast.group.visible;
  if(coast.group.visible) coast.update(vr ? rig.position : camera.position,time);
  get('needle').setAttribute('transform','rotate('+T.MathUtils.radToDeg(yaw)+' 20 20)');
  flyPast(time);
  renderer.render(scene,camera);
});
