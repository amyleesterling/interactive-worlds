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
const camera = new T.PerspectiveCamera(65,1,.02,250);
scene.add(camera);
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

let yaw = 0, pitch = 0, drag;
function center(){
  yaw = 0;
  pitch = 0;
}
get('center').onclick = center;
canvas.onpointerdown = event => {
  canvas.setPointerCapture(event.pointerId);
  drag = {x:event.clientX,y:event.clientY,yaw,pitch};
};
canvas.onlostpointercapture = () => drag = null;
canvas.onpointermove = event => {
  if(!drag) return;
  yaw = drag.yaw+(event.clientX-drag.x)*.004;
  pitch = drag.pitch+(event.clientY-drag.y)*.004;
};
window.addEventListener('keydown',e=>{
  if(document.querySelector('dialog').open) return;
  switch(e.key){
    case 'ArrowLeft': yaw+=.1; break;
    case 'ArrowRight': yaw-=.1; break;
    case 'ArrowUp': pitch+=.1; break;
    case 'ArrowDown': pitch-=.1; break;
    case 'Home': center(); break;
    case 'Escape': show(-1); break;
    default: return;
  }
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
function show(index){
  step = index>=chapters.length ? -1 : index;
  get('intro').hidden = step>=0;
  get('story').hidden = step<0;
  if(step>=0){
    get('step').textContent = 'Field note '+(step+1)+' / '+chapters.length;
    get('title').textContent = chapters[step][0];
    get('caption').textContent = chapters[step][1];
    get('next').textContent = step===chapters.length-1 ? 'Finish flight' : 'Next';
  }
  center();
  writeCard();
  narrate();
}
get('start').onclick = ()=>show(0);
get('back').onclick = ()=>show(step-1);
get('next').onclick = ()=>show(step+1);
get('close').onclick = ()=>show(-1);
get('vr').onclick = async ()=>{
  let session;
  try {
    if(!navigator.xr || !await navigator.xr.isSessionSupported('immersive-vr')){
      notice('Open this page over HTTPS in a WebXR headset browser, such as Meta Quest Browser. On this screen, drag to look around and select Start flight.');
      return;
    }
    session = await navigator.xr.requestSession('immersive-vr');
    session.addEventListener('select',()=>show(step+1));
    session.addEventListener('end',()=>{
      camera.position.set(0,0,0);
      card.visible = false;
      center();
      resize();
    });
    camera.rotation.set(0,0,0);
    writeCard();
    card.visible = true;
    await renderer.xr.setSession(session);
  } catch(error){
    if(session) await session.end().catch(()=>{});
    card.visible = false;
    notice('VR could not start. Check headset permissions and try again.');
  }
};

let time = 0, previous = 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(now=>{
  const vr = renderer.xr.isPresenting;
  if(step>=0 || !reduced.matches) time+=Math.min(.05,(now-previous)/1000);
  previous = now;
  if(!vr){
    pitch = T.MathUtils.clamp(pitch,-1.5,1.5);
    camera.rotation.set(pitch,yaw,0,'YXZ');
    get('needle').setAttribute('transform','rotate('+T.MathUtils.radToDeg(yaw)+' 20 20)');
  }
  const narrow = !vr && camera.aspect<1;
  const lead = birds[0];
  const x = vr ? 0 : narrow ? -.30 : .65;
  lead.position.set(x+.16*Math.sin(time*.51),.14+.09*Math.cos(time*.83),(narrow ? -2.35 : -1.98)-.13*Math.sin(time*.68));
  lead.rotation.set(-.56+.18*Math.sin(time*.74),3.32+.14*Math.cos(time*.62),.05,'YXZ');
  lead.userData.fly(time);
  for(let i=1;i<birds.length;i++){
    const angle = time*.12+i*.27-1.2;
    const radius = 8+i*3;
    const bird = birds[i];
    bird.position.set(radius*Math.sin(angle),i*.88+.42*Math.sin(time+i),-radius*Math.cos(angle));
    bird.rotation.set(.23,-angle,0,'YXZ');
    bird.userData.fly(time+i*1.7);
  }
  renderer.render(scene,camera);
});
