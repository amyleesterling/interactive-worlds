import { MathUtils } from '../vendor/three.module.min.js';

const {smoothstep,clamp,lerp,damp} = MathUtils;
const {PI,cos,sin,atan2,hypot,min,max} = Math;
const radius = 15;             // Track centre at (15,0), see ground.js.
const legAngle = PI / 3;
const length = radius*legAngle;
const eye = 1.85;

// Put the animal just off the outside of the bend. The crosswalk is
// perpendicular to the sight line, keeping a walking animal in profile.
function stop(model,angle,width) {
  const {height,extent,rig}=model;
  const size=max(extent.z,extent.x);
  const range=min(13.5,max(4.9,height*2.52,size/(1.27*max(.26,width))));
  const limit=rig.stride ? min(.84,.16*range*width) : 0;
  // Leave room on the outside of the bend for feet, tails and mirrors.
  const outer=radius+1.24+limit+.5*hypot(extent.x,extent.z);
  const bearing=Math.asin(clamp((outer*outer-radius*radius-range*range)/(2*range*radius),.105,.56));
  return {model,angle,range,limit,bearing,width,age:0};
}

function walk(entry,dt) {
  const {rig,height}=entry.model;
  entry.age += dt;
  const speed=rig.stride*height/rig.period;
  if(!speed || !entry.limit) return {cross:0,heading:-1.19,weight:0};
  const crossing=2*entry.limit/speed;
  const ramp=min(.46,.21*crossing);
  const half=crossing+6.8;
  const phase=(entry.age+.5*(crossing+ramp))%(2*half);
  const sign=phase<half?1:-1, u=phase%half;
  // Integrated smoothstep is a distance curve whose derivative is
  // exactly the gait weight, including during acceleration and braking.
  const integral=x=>x*x*x*(1-.5*x);
  const time=min(u,crossing+ramp);
  const distance=time<ramp ? ramp*integral(time/ramp) : time<crossing ?
    time-ramp*.5 : crossing-ramp*integral((crossing+ramp-time)/ramp);
  const turn=smoothstep(u,half-2.6,half-.2);
  const weight=smoothstep(time,0,ramp)*(1-smoothstep(time,crossing,crossing+ramp));
  return {
    cross:sign*(entry.limit-distance*speed),
    heading:-sign*1.54*(1-2*turn),
    weight:weight+.45*sin(turn*PI)
  };
}

// Fade only the incoming model. Safari animals of the same species share
// materials, so opacity on a herd member must never change the entire herd.
function reveal(entry,opacity) {
  const {model}=entry;
  if(opacity<1 && !entry.fade){
    entry.fade=[];
    model.parent.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const source=mesh.material;
      const m=source.clone();
      m.transparent=true;
      mesh.material=m;
      entry.fade.push({mesh,source,m});
    });
  }
  if(!entry.fade)return;
  for(const {mesh,source,m} of entry.fade){
    m.opacity=opacity*source.opacity;
    if(mesh.isSkinnedMesh)mesh.castShadow=opacity>.7;
    if(opacity===1){
      mesh.material=source;
      m.dispose();
    }
  }
  if(opacity===1)entry.fade=null;
}

function place(entry,dt,time) {
  const {model,bearing,range,angle}=entry;
  const {cross,heading,weight}=walk(entry,dt);
  const a=bearing-angle;
  // Transform from a stop's local frame into the track's fixed frame.
  const x=radius*(1-cos(angle))-range*sin(a)+cross*cos(a);
  const z=-radius*sin(angle)-range*cos(a)-cross*sin(a);
  model.stand(x,z,heading+a);
  model.rig.update(time,weight);
}

// Keep the headset and jeep anchored. Instead, apply the inverse of the
// driver's pose to the terrain, acacias, herds and active encounters.
export function createDrive(landscape) {
  let at=null, target=null, manual=false, angle=0, travelled=0;
  let speed=0, wheel=0, lane=0, turn=0, approach=0;
  let width=.72, portrait=false;
  const history=[];
  function resetModel(model) {
    const {parent,display,pool}=model;
    display.position.set(0,0,0);
    display.rotation.set(0,0,0);
    parent.scale.setScalar(1);
    pool.visible=true;
    if(parent.parent!==landscape)landscape.add(parent);
  }
  function activate(model,station) {
    resetModel(model);
    return stop(model,station,width);
  }
  function release(entry) {
    reveal(entry,1);
    entry.model.dispose();
  }
  function arrive() {
    if(at)history.push(at);
    if(history.length>2)release(history.shift());
    at=target;
    target=null;
    travelled=length;
    angle=at.angle;
    speed=wheel=lane=turn=0;
    manual=false;
  }
  function start(previous,next,options={}) {
    if(options.viewingWidth)width=options.viewingWidth;
    else if(options.portrait)width=.335;
    if(target)release(target);
    travelled=approach=0;
    if(options.instant||!previous){
      if(at&&at.model!==next)release(at);
      for(const entry of history)release(entry);
      history.length=0;
      angle=wheel=lane=turn=speed=0;
      manual=false;
      target=null;
      at=activate(next,angle);
      landscape.position.set(0,0,0);
      landscape.rotation.y=0;
      return;
    }
    if(!at||at.model!==previous)at=activate(previous,angle);
    // In study mode main.js re-parents the learner's animal to the scene.
    // Restore the original world scale before pulling away.
    resetModel(previous);
    manual=!!options.manual;
    target=activate(next,angle+legAngle);
    reveal(target,0);
  }
  function retarget(model) {
    if(!target)return;
    release(target);
    target=activate(model,angle+legAngle);
    approach=0;
    reveal(target,0);
    manual=false;
  }
  function update(dt,time,current,options={}) {
    width=options.viewingWidth||width;
    portrait=!!options.portrait;
    const {home=false,vr=false,throttle=0,steering=0}=options;
    let arrived=false, theta=angle;
    if(!at && current)at=activate(current,angle);
    if(at && at.model.parent.parent!==landscape)resetModel(at.model);
    // A phone can rotate at any stop. Recompose the shot once on a
    // substantial change of aspect ratio, keeping the animation phase.
    for(const entry of [at,target]){
      if(!entry || Math.abs(entry.width-width)<.035) continue;
      const fit=stop(entry.model,entry.angle,width);
      entry.width=width;
      entry.bearing=fit.bearing;
      entry.limit=fit.limit;
      entry.range=fit.range;
    }
    if(target){
      const remaining=length-travelled;
      const power=manual?clamp(throttle,0,1):1;
      const desired=min((vr?3.1:4)*power,Math.sqrt(2*3.1*remaining));
      const oldSpeed=speed;
      speed+=clamp(desired-speed,-(power?3.4:5.6)*dt,2.85*dt);
      const step=.5*(speed+oldSpeed)*dt;
      travelled=min(length,travelled+step);
      theta=angle+travelled/radius;
      // Steer between the wheel tracks. The final metres converge to the
      // turnout even if the driver keeps holding the wheel at full lock.
      const steer=manual?clamp(steering,-1,1):0;
      wheel=damp(wheel,steer,5,dt);
      const follow=smoothstep(length-travelled,0,4.8);
      if(step>0){
        const pos=at.model.parent.position, size=at.model.extent;
        const clearance=hypot(pos.x-radius,pos.z)-radius-.5*hypot(size.x,size.z)-.92;
        const safeLeft=lerp(clamp(clearance,.1,1.25),1.25,smoothstep(travelled,at.range,at.range+2));
        lane=clamp(lane+wheel*step*.24,-safeLeft,1.25);
        if(!manual)lane=damp(lane,0,.75,step);
      }
      turn=damp(turn,wheel*(vr?.10:.16),1.4,step);
      const yaw=turn*follow;
      const x=radius*(1-cos(theta))-lane*follow, z=radius*sin(theta);
      landscape.rotation.y=theta+yaw;
      landscape.position.set(x*cos(yaw)+z*sin(yaw),0,z*cos(yaw)-x*sin(yaw));
      approach=min(1,approach+dt*1.15);
      reveal(target,smoothstep(approach,0,1));
      place(target,dt,time);
      if(length-travelled<.002){
        reveal(target,1);
        arrive();
        arrived=true;
      }
    }
    for(const entry of history)entry.model.rig.update(time,0);
    if(!at)return {yaw:0,pitch:0,driving:false,arrived:false,progress:0};
    if(!arrived)place(at,dt,time);
    // Terminal pose is calculated in the stop frame. Use a level, forward
    // road view during transit. Headsets use their own tracking instead.
    const frame=entry=>{
      const pitch=atan2(entry.model.height*.5-eye,entry.range);
      const title=home&&!portrait&& !vr;
      return {
        yaw:entry.bearing+(title?Math.atan(.33*width):0),
        pitch:clamp(pitch+(portrait?-.119:title?.085:.01),-.5,.26)
      };
    };
    let {yaw,pitch}=frame(at);
    const p=travelled/length;
    if(target){
      const to=frame(target);
      const launch=smoothstep(p,0,.27);
      const pullIn=smoothstep(p,.58,1);
      const forward=-.13;
      yaw=lerp(lerp(yaw,forward,launch),to.yaw,pullIn);
      pitch=lerp(lerp(pitch,-.14,launch),to.pitch,pullIn);
    }
    return {yaw,pitch,arrived,manual,driving:!!target,progress:p,speed,wheel,distance:length-travelled};
  }
  return {start,retarget,update,resume(){manual=false;},takeOver(){manual=!!target;},
    get driving(){return !!target;},get manual(){return manual;}};
}
