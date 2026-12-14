import * as T from './vendor/three.module.min.js';
import {chapters} from './chapters.js';
import {wingInput} from './wing-input.js';
import {wingFlight} from './wing-flight.js';

const up = new T.Vector3(0,1,0);

export function createWingVR(rig,birds,narrate){
  // The panel, fingertips and head pointer share the XR local reference frame.
  const sheet = document.createElement('canvas');
  sheet.width = 1280;
  sheet.height = 420;
  const ink = sheet.getContext('2d');
  const captionMap = new T.CanvasTexture(sheet);
  captionMap.colorSpace = T.SRGBColorSpace;
  const panelUnit = 1.78/sheet.width;
  const card = new T.Mesh(new T.PlaneGeometry(1.78, sheet.height*panelUnit),
    new T.MeshBasicMaterial({map:captionMap,transparent:true,depthTest:false,depthWrite:false}));
  card.visible = false;
  card.renderOrder = 10;
  card.position.set(0,-.68,-1.84);
  card.rotation.x = -.32;
  rig.add(card);
  let input, pinching = false;
  const arrowX = 1196, arrowY = 345;
  const arc = new T.Mesh(new T.RingGeometry(51*panelUnit, 59*panelUnit, 96, 1, Math.PI/2),
    new T.MeshBasicMaterial({color:0xa8f9e2, transparent:true, depthTest:false, depthWrite:false}));
  arc.position.set((arrowX-640)*panelUnit,(210-arrowY)*panelUnit,.002);
  arc.renderOrder = 11;
  arc.geometry.setDrawRange(0,0);
  card.add(arc);
  const pointer = new T.Mesh(new T.CircleGeometry(.008,16),
    new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthTest:false,depthWrite:false}));
  pointer.renderOrder = 12;
  pointer.visible = false;
  card.add(pointer);
  const tipGeometry = new T.SphereGeometry(.006,12,8);
  const tips = ['left','right'].map(()=>{
    const material = new T.MeshBasicMaterial({color:0xa8f9e2,transparent:true,opacity:.88,depthWrite:false});
    const pair = [new T.Mesh(tipGeometry,material),new T.Mesh(tipGeometry,material)];
    for (const tip of pair) {tip.visible=false;tip.renderOrder=13;rig.add(tip);}
    return pair;
  });
  function hideTips(){
    for (const pair of tips) for (const tip of pair) tip.visible = false;
  }
  function drawTips(side, thumb, index, closed){
    const [a,b] = tips[side==='left'?0:1];
    a.visible = b.visible = true;
    a.position.copy(thumb);
    b.position.copy(index);
    a.material.color.setHex(closed ? 0xffd488 : 0xa8f9e2);
  }
  const origin = new T.Vector3(), direction = new T.Vector3();
  const orientation = new T.Quaternion();
  const inversePanel = new T.Matrix4();
  card.updateMatrix();
  inversePanel.copy(card.matrix).invert();
  const look = new T.Vector3(0,0,-1);
  const positions = {main:arrowX,mode:204,note:579,pause:640};
  let air, session, elapsed = 0;
  const flying = () => air.state === 'flying';
  function movePanel(){
    // A compact pause target sits low in the scene. On pause bring the
    // controls around to the viewer, even if they were looking off to one side.
    const yaw = air.state==='ready' || (flying() && !air.free) ? 0 : Math.atan2(-look.x,-look.z);
    card.position.set(0,flying()?-1.08:-.68,-1.84);
    card.rotation.set(flying()?-.52:-.32,yaw,0,'YXZ');
    card.position.applyAxisAngle(up,yaw);
    card.updateMatrix();
    inversePanel.copy(card.matrix).invert();
  }
  function aim(head){
    pointer.visible = false;
    if (!head) return null;
    origin.copy(head.position).applyMatrix4(inversePanel);
    direction.copy(look).transformDirection(inversePanel);
    if (direction.z >= -.01 || origin.z <= 0) return null;
    origin.addScaledVector(direction,-origin.z/direction.z);
    const controls = flying()?['pause']:air.state==='paused'?['main','mode','note']:['main','mode'];
    for (const id of controls){
      const x = (positions[id]-640)*panelUnit;
      const dx = Math.abs(origin.x-x), dy = Math.abs(origin.y-arc.position.y);
      if (dx < .26 && dy < .16){
        pointer.visible = true;
        pointer.position.set(origin.x,origin.y,.004);
      }
      if (dx < (id==='main'?.105:.215) && dy < .096){
        arc.position.x = x;
        return id;
      }
    }
    return null;
  }

  function pill(center, width, text, shade){
    ink.beginPath();
    ink.roundRect(center-width/2,298,width,94,47);
    ink.fillStyle = shade;
    ink.fill();
    ink.font = 'bold 32px sans-serif';
    ink.fillStyle = '#ecfff9';
    ink.textAlign = 'center';
    ink.fillText(text,center,356,width-42);
    ink.textAlign = 'left';
  }
  function writeCard(){
    document.body.dataset.xrFlight = air.state;
    document.body.dataset.xrMode = air.free?'free':'tour';
    ink.clearRect(0,0,1280,420);
    captionMap.needsUpdate = true;
    if (flying()){
      pill(640,350,'Ⅱ   Pinch to pause','#03263dd9');
      return;
    }
    const ready = air.state==='ready';
    const [title,copy] = ready ?
      [air.free?'Steer with your head':'On the Wing',air.free?
        'Face the direction you want to fly. Look up to climb or down to dive. Pinch again to pause.':
        'Dive to the surf, skim past the falls and climb over the island. Pinch again to pause and open field notes.'] :
      chapters[air.note];
    ink.fillStyle = '#04243bf2';
    ink.beginPath();
    ink.roundRect(0,0,1280,420,38);
    ink.fill();
    ink.fillStyle = 'white';
    ink.font = '54px Georgia';
    ink.fillText(title,45,70,785);
    ink.fillStyle = '#a8f9e2';
    ink.font = 'bold 27px sans-serif';
    ink.textAlign = 'right';
    const mode = air.free?'FREE FLIGHT':'COASTAL TOUR';
    ink.fillText(ready?mode:mode+'  ·  '+(air.note+1)+' / '+chapters.length,1230,63);
    ink.textAlign = 'left';
    ink.fillStyle = 'white';
    ink.font = '35px sans-serif';
    let line = '', y = 125;
    for(const word of copy.split(' ')){
      if(ink.measureText(line+word).width>1180){
        ink.fillText(line,45,y);
        line = '';
        y+=41;
      }
      line+=word+' ';
    }
    ink.fillText(line,45,y);
    ink.fillStyle = '#a8f9e2';
    ink.font = 'bold 34px sans-serif';
    const action = ready?'fly':'resume';
    ink.fillText(pinching?'Open your fingers to pinch again':'Pinch thumb and index finger to '+action,45,264);
    pill(positions.mode,326,air.free?'Restart tour':'Steer myself','#245571');
    if(!ready) pill(positions.note,310,'Next field note','#245571');
    ink.fillStyle = '#d5e8f5';
    ink.font = '29px sans-serif';
    ink.fillText('Or face a button for 2s',775,355,343);
    ink.beginPath();
    ink.arc(arrowX,arrowY,47,0,Math.PI*2);
    ink.fillStyle = '#a8f9e2';
    ink.fill();
    ink.beginPath();
    ink.moveTo(arrowX-11,arrowY-21);
    ink.lineTo(arrowX+18,arrowY);
    ink.lineTo(arrowX-11,arrowY+21);
    ink.fillStyle = '#082e40';
    ink.fill();
  }

  function activate(target){
    if (!flying() && target==='note') {
      air.nextNote(chapters.length);
    } else if (!flying() && target==='mode') {
      air.switchMode();
    } else {
      air.toggle();
    }
    movePanel();
    writeCard();
    narrate(air.state==='paused'?air.note:-1);
  }
  function visibility(){
    hideTips();
    if (session.visibilityState!=='visible' && flying()) activate('pause');
  }
  function begin(xrSession){
    session = xrSession;
    air ??= wingFlight(rig,birds);
    air.reset();
    elapsed = 0;
    look.set(0,0,-1);
    input = wingInput(session,activate);
    session.addEventListener('visibilitychange',visibility);
    movePanel();
    writeCard();
    narrate(-1);
    card.visible = true;
  }
  function end(){
    session?.removeEventListener('visibilitychange',visibility);
    session = null;
    input?.dispose();
    input = null;
    pinching = false;
    hideTips();
    pointer.visible = card.visible = false;
    arc.geometry.setDrawRange(0,0);
    delete document.body.dataset.xrFlight;
    delete document.body.dataset.xrMode;
    narrate(-1);
  }
  function update(frame,space,dt){
    if (!input || !frame) return;
    hideTips();
    const head = space && frame.getViewerPose(space)?.transform;
    if (head) {
      orientation.copy(head.orientation);
      look.set(0,0,-1).applyQuaternion(orientation);
    }
    const result = input.update(frame,space,aim(head),drawTips);
    arc.geometry.setDrawRange(0,Math.floor(96*result.progress)*6);
    if (pinching !== result.pinching) {
      pinching = result.pinching;
      if (!flying()) writeCard();
    }
    if (head && air.state!=='paused') {
      elapsed += dt;
      air.update(dt,look);
    }
    air.flock(elapsed);
  }
  return {begin, end, update, get time(){return elapsed;}};
}
