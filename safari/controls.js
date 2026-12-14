import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Metres in the headset's local reference space, relative to the driver's eyes.
// The seat can travel and turn in world space without moving either grab point.
const wheel = new T.Vector3(-.08,-.36,-.45);
const lever = new T.Vector3(.21,-.37,-.31);
const radius=.164, tilt=-.64, travel=.134, reverseTravel=.09, maxTurn=.83;
const pushDeadZone=.008, pullDeadZone=.03;
const {clamp}=T.MathUtils;
const pi=Math.PI;
const rubber=0x24221f, leather=0x7e4827, paint=0x474934, alloy=0xb5b2a1, brass=0xdea855;
const mint=0x86ffe2, ivory=0xf8ead0, amber=0xffc064;

// Batch moving parts separately. The indicator bands follow each grip.
function mechanism(parent){
  const items=[];
  function add(g,color,x=0,y=0,z=0){
    g.translate(x,y,z);
    const rgb=new T.Color(color);
    const count=g.attributes.position.count, colors=new Float32Array(3*count);
    for(let i=0;i<count;i++) rgb.toArray(colors,3*i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    items.push(g);
  }
  function finish(){
    const mesh=new T.Mesh(mergeGeometries(items),new T.MeshStandardMaterial({
      vertexColors:true,metalness:.12,roughness:.55
    }));
    for(const g of items)g.dispose();
    parent.add(mesh);
  }
  return {add,finish};
}

function band(parent,geometry,x,y,z){
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:ivory}));
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}

function makeWheel(group){
  const axis=new T.Group(), rim=new T.Group();
  axis.position.copy(wheel);
  axis.rotation.x=tilt;
  group.add(axis);
  axis.add(rim);
  rim.name='Steering wheel';
  const {add,finish}=mechanism(rim);
  const cylinder=(r1,r2,h)=>new T.CylinderGeometry(r1,r2,h,32).rotateX(pi/2);
  add(cylinder(.03,.048,.33),rubber,0,0,-.19);
  add(cylinder(.037,.037,.012),alloy,0,0,-.071);
  add(new T.TorusGeometry(radius,.016,12,72),rubber);
  for(const a of [0,pi]){
    add(new T.TorusGeometry(radius,.017,12,18,1.14).rotateZ(a-.57),leather);
    for(const side of [-1,1])
      add(new T.TorusGeometry(radius,.0175,12,3,.045).rotateZ(a+side*.57-.022),brass);
  }
  for(const a of [.08,pi-.08,-pi/2]){
    const bar=new T.CylinderGeometry(.013,.025,.132,8)
      .scale(1,1,.49).rotateX(.21).translate(0,.091,-.014).rotateZ(a-pi/2);
    add(bar,alloy);
    for(let j=0;j<3;j++){
      const r=.078+.021*j;
      add(cylinder(.0046,.0046,.004).rotateX(.17).rotateZ(a-pi/2),rubber,
          Math.cos(a)*r,Math.sin(a)*r,-.006+j*.0035);
    }
  }
  add(cylinder(.054,.044,.057),rubber,0,0,-.008);
  add(cylinder(.049,.051,.008),brass,0,0,.023);
  add(cylinder(.046,.046,.006),0x162926,0,0,.029);
  // Double chevron on the horn and a straight-ahead reference stripe.
  for(const sign of [-1,1])
    add(new T.BoxGeometry(.025,.005,.003).rotateZ(.44*sign),brass,sign*.011,0,.033);
  add(new T.TorusGeometry(radius,.017,12,5,.11).rotateZ(pi/2-.055),ivory);
  finish();
  const indicator=band(rim,new T.TorusGeometry(radius,.0185,12,12,.33).rotateZ(pi-.165),0,0,0);
  return {axis,rim,indicator};
}

function makeThrottle(group){
  const leverArm=new T.Group();
  leverArm.name='Hand throttle';
  const offset=travel/2, rise=.31, length=Math.hypot(offset,rise);
  leverArm.position.copy(lever).sub(new T.Vector3(0,rise,offset));
  group.add(leverArm);
  const base=mechanism(group), {add,finish}=mechanism(leverArm);
  const {x,y,z}=leverArm.position;
  base.add(new T.BoxGeometry(.147,.52,.188),paint,x,y-.26,z);
  base.add(new T.BoxGeometry(.15,.022,.19),rubber,x,y,z);
  base.add(new T.BoxGeometry(.084,.024,.148),alloy,x,y,z);
  base.add(new T.BoxGeometry(.068,.025,.133),rubber,x,y,z);
  base.finish();
  add(new T.CylinderGeometry(.017,.036,.08,20),rubber,0,.047);
  for(let j=0;j<4;j++)add(new T.CylinderGeometry(.037-.004*j,.037-.004*j,.009,16),0x171614,0,.031+.016*j);
  add(new T.CylinderGeometry(.011,.013,length-.1,16),alloy,0,length/2+.02);
  add(new T.CylinderGeometry(.029,.022,.049,24),rubber,0,length-.036);
  add(new T.SphereGeometry(.04,28,16).scale(1.15,1,1),leather,0,length);
  for(let j=-1;j<2;j++)
    add(new T.TorusGeometry(j?.0385:.04,.0013,6,32).rotateY(pi/2),brass,.012*j,length);
  finish();
  const indicator=band(leverArm,new T.TorusGeometry(.039,.0038,8,32).rotateX(pi/2),0,length-.011,0);
  return {leverArm,indicator,offset,length};
}

function hint(group,heading,action,w,x,y,z){
  const canvas=document.createElement('canvas');
  canvas.width=480;canvas.height=150;
  const c=canvas.getContext('2d');
  c.fillStyle='rgba(9,30,32,.91)';
  c.beginPath(); c.roundRect(0,0,480,150,35);c.fill();
  c.textAlign='center';
  c.fillStyle='#b1f3df';c.font='bold 34px sans-serif';
  c.fillText(heading,240,49);
  c.fillStyle='white';c.font='bold 44px sans-serif';
  c.fillText(action,240,109,446);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const label=new T.Mesh(new T.PlaneGeometry(w,w*150/480),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  label.position.set(x,y,z);
  label.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),label.position.clone().normalize().negate());
  group.add(label);
  return label;
}

// Mark the two tips and the pinch midpoint. Leave the road visible between
// them. The color changes to amber in range, then mint on contact.
function markers(parent){
  const tips=new T.InstancedMesh(new T.SphereGeometry(1,10,8),
    new T.MeshBasicMaterial({transparent:true,opacity:.88,depthWrite:false}),6);
  tips.frustumCulled=false;
  tips.renderOrder=8;
  parent.add(tips);
  const matrix=new T.Matrix4(), color=new T.Color();
  function put(position,r,tint){
    matrix.makeScale(r,r,r).setPosition(position.x,position.y,position.z);
    tips.setMatrixAt(tips.count,matrix);
    tips.setColorAt(tips.count++,color.setHex(tint));
  }
  return {
    clear(){tips.count=0;},
    full(){return tips.count>3;},
    draw(a,b,mid,tint){
      put(a,.008,tint); put(b,.008,tint);
      if(tint!==ivory)put(mid,.006,tint);
      tips.instanceMatrix.needsUpdate=tips.instanceColor.needsUpdate=true;
    }
  };
}

export function createControls(seat){
  const group=new T.Group();
  group.name='Driver controls';
  group.visible=false;
  seat.add(group);
  const {axis,rim,indicator:left}=makeWheel(group);
  const {leverArm,offset,length,indicator:right}=makeThrottle(group);
  const direction=hint(group,'LEFT   /   STEER','Pinch rim & turn',.147,-.08,-.303,-.398);
  const power=hint(group,'RIGHT   /   PINCH','Push · Pull to reverse',.179,.22,-.296,-.394);
  const backing=hint(group,'REVERSE','Release to brake',.153,.22,-.296,-.394);
  const tips=markers(group);
  const hands=new Map();
  const point=new T.Vector3(), local=new T.Vector3();
  const inverse=axis.quaternion.clone().invert();
  let grace=0;

  function move(steering,throttle){
    rim.rotation.z=-clamp(steering,-1,1)*maxTurn;
    // Convert displacement into a hinge angle so the handle follows the
    // hand along the shorter pull stroke as well as the full push stroke.
    const stroke=throttle<0?reverseTravel:travel;
    leverArm.rotation.x=Math.asin((offset-stroke*clamp(throttle,-1,1))/length);
  }
  function clear(){
    hands.clear();
    tips.clear();
    direction.visible=power.visible=backing.visible=false;
    left.material.color.setHex(ivory);
    right.material.color.setHex(ivory);
    grace=0;
    move(0,0);
  }
  function show(visible){
    if(visible===group.visible)return;
    group.visible=visible;
    clear();
  }
  function pose(steering,throttle){
    if(hands.size)clear();
    // In the narrower flat-screen field of view keep the rim below the road.
    group.position.y=-.065;
    direction.visible=power.visible=backing.visible=false;
    move(steering,throttle);
  }
  function update(frame,space,enabled,dt){
    group.position.y=0;
    const session=frame?.session;
    const stopped={steering:0,throttle:0,active:false};
    if(!enabled||!group.visible||!space||!frame?.getJointPose||!session||
       (session.visibilityState && session.visibilityState!=='visible')){
      clear();
      return stopped;
    }
    tips.clear();
    let steering=0,throttle=0,steeringHeld=false,throttleHeld=false;
    let leftColor=ivory,rightColor=ivory;
    let active=false, lost=false;
    for(const h of hands.values()) h.tracked=false;
    for(const source of session.inputSources){
      if(tips.full())break;
      if(!source.hand)continue;
      const thumb=source.hand.get('thumb-tip'), index=source.hand.get('index-finger-tip');
      if(!thumb||!index)continue;
      const a=frame.getJointPose(thumb,space)?.transform.position;
      const b=frame.getJointPose(index,space)?.transform.position;
      if(!a||!b)continue;
      const gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
      if(!Number.isFinite(gap))continue;
      point.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
      local.copy(point).sub(wheel).applyQuaternion(inverse);
      const d=Math.hypot(local.x,local.y);
      const wheelDistance=Math.hypot(d-radius,local.z);
      const leverDistance=point.distanceTo(lever);
      const nearWheel=wheelDistance<.09 && d>.065;
      const nearLever=leverDistance<.103;
      const target=nearWheel && (!nearLever||wheelDistance<leverDistance)?'rim':nearLever?'lever':null;
      let h=hands.get(source);
      if(!h){
        h={armed:false,held:null,closed:false};
        hands.set(source,h);
      }
      h.tracked=true;
      // A hand which entered the session already pinching, or which went
      // out of view, must open before it can accelerate the jeep.
      if(gap>.038){
        h.closed=false;
        h.held=null;
        h.armed=true;
      }else if(gap<.025 || source.gamepad?.buttons?.[0]?.pressed) h.closed=true;
      if(h.closed && target)active=true;
      const theta=Math.atan2(local.y,local.x);
      if(h.armed && h.closed && target && !h.held){
        if(![...hands.values()].some(other=>other.held===target)){
          h.held=target;
          h.startAngle=theta;
          h.startZ=point.z;
          h.armed=false;
        }
      }
      if(h.held==='rim'){
        // A signed angle keeps steering continuous over the left edge at ±π.
        if(wheelDistance>.19 || d<.046)lost=true;
        const delta=h.startAngle-theta;
        steering=clamp(Math.atan2(Math.sin(delta),Math.cos(delta))/maxTurn,-1,1);
        steeringHeld=true;
      }else if(h.held==='lever'){
        // Each fresh grip defines neutral. Leave a wider dead zone behind it
        // so drawing the hand back to slow down won't engage reverse by accident.
        const push=h.startZ-point.z;
        if(Math.hypot(point.x-lever.x,point.y-lever.y)>.16 ||
           push>.30 || push<-.16)lost=true;
        throttle=push<0 ? clamp((push+pullDeadZone)/(reverseTravel-pullDeadZone),-1,0)
                        : clamp((push-pushDeadZone)/(travel-pushDeadZone),0,1);
        throttleHeld=true;
      }
      if(nearWheel)leftColor=amber;
      if(nearLever)rightColor=amber;
      tips.draw(a,b,point,h.held?mint:target?amber:ivory);
    }
    for(const [source,h] of hands){
      if(!h.tracked){
        if(h.held)lost=true;
        hands.delete(source);
      }
    }
    if(lost){
      clear();
      return stopped;
    }
    direction.visible=!steeringHeld;
    power.visible=!throttleHeld;
    backing.visible=throttle<0;
    left.material.color.setHex(steeringHeld?mint:leftColor);
    right.material.color.setHex(throttleHeld?mint:rightColor);
    move(steering,throttle);
    // A platform can send select *after* physical release. Suppress it
    // without keeping any pressure on the throttle or wheel.
    grace=(active||steeringHeld||throttleHeld) ? .26 : Math.max(0,grace-dt);
    return {steering,throttle,active:grace>0};
  }
  clear();
  return {show,pose,update};
}
