import {ground} from './ground.js';
import {sprint} from './encounters.js';
import {barriers, driveFreely, createReturn} from './navigation.js';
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
  const pair=!!model.companion;
  const fit=min(13.5,max(4.9,height*2.52,(pair?size*2.12:size)/(1.27*max(.26,width))));
  const runner=model.id==='common-warthog';
  const limit=runner?min(1.54,.47*fit*width):pair?1.12:rig.stride?min(.68,.16*fit*width):0;
  // Leave the entire straight exit clear, even at the closest point of a walk.
  const lateral=2.15+limit+.5*hypot(extent.x,extent.z);
  const range=max(fit,lateral/.61);
  const bearing=Math.asin(lateral/range);
  return {model,angle,range,limit,bearing,width,age:0};
}

// Distance and gait are functions of the same narration time, including
// replay, pause, muted playback and a change between the two views.
export function warthogRun(s,limit,height,stride,period){
  const ramp=.44,span=1.83,duration=span-ramp;
  const x=clamp(s-4.14,0,span);
  const integral=u=>u*u*u*(1-.5*u);
  const distance=x<ramp?ramp*integral(x/ramp):x<duration?x-ramp*.5:
    duration-ramp*integral((span-x)/ramp);
  const amble=limit*.36*smoothstep(s,.12,3.67);
  const run=limit*1.64*distance/duration;
  const footfalls=(amble/stride+run/1.04)/height;
  const walking=smoothstep(s,.12,.98)*(1-smoothstep(s,2.94,3.67));
  const running=sprint(s);
  return {cross:limit-amble-run,heading:-1.39-.12*running,
    weight:Math.max(walking,running),gaitClock:footfalls*period,running};
}

function walk(entry,dt,s) {
  const {rig,height}=entry.model;
  entry.age += dt;
  if(entry.model.companion)return {cross:1.04,heading:-1.17,weight:0};
  if(entry.model.id==='african-elephant'&&s>=0&&s<10.5){
    const still=smoothstep(s,0,.86)*(1-smoothstep(s,9.8,10.5));
    if(still===1)return {cross:0,heading:-1.14,weight:0};
    const move=walk(entry,0,-1);
    return {cross:lerp(move.cross,0,still),heading:lerp(move.heading,-1.14,still),weight:move.weight*(1-still)};
  }
  if(entry.model.id==='common-warthog'){
    // If the visitor leaves midway, finish the current pass without
    // starting a new narrated sprint beside a moving vehicle.
    if(s<0&&entry.lastRun===undefined)return warthogRun(0,entry.limit,height,rig.stride,rig.period);
    if(s<0)s=entry.lastRun+dt;
    entry.lastRun=s;
    if(s<8.55){
      entry.age=entry.limit/(rig.stride*height)*rig.period+1;
      return warthogRun(s,entry.limit,height,rig.stride,rig.period);
    }
  }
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
    for(const root of [model.parent,model.companion?.parent])root?.traverse(mesh=>{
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

function place(entry,dt,time,s=-1,day='sunrise') {
  const {model,bearing,range,angle}=entry;
  const {cross,heading,weight,gaitClock,running}=walk(entry,dt,s);
  const a=bearing-angle;
  // Transform from a stop's local frame into the track's fixed frame.
  const x=radius*(1-cos(angle))-range*sin(a)+cross*cos(a);
  const z=-radius*sin(angle)-range*cos(a)-cross*sin(a);
  model.stand(x,z,heading+a);
  model.rig.update(time,weight,s,day,gaitClock);
  model.running=running||0;
  if(model.companion){
    const mate=model.companion;
    mate.stand(x-2.16*cos(a)-.88*sin(a),z+2.16*sin(a)-.88*cos(a),.99+a);
    mate.rig.update(time+.91,0,s-1.58,day);
  }
}

// Keep the headset and jeep anchored. Instead, apply the inverse of the
// driver's pose to the terrain, acacias, herds and active encounters.
export function createDrive(landscape,herd=()=>[]) {
  let at=null, target=null, angle=0, travelled=0, approach=0;
  let width=.72, portrait=false, manual=false, returning=null;
  const history=[];
  const pose={x:0,z:0,heading:0,wheel:0,speed:0,mileage:0,warning:''};
  const station=a=>({x:radius*(1-cos(a)),z:-radius*sin(a),heading:a});
  let rideHeight=0;
  function position(dt) {
    const {x,z,heading}=pose;
    const c=cos(heading),s=sin(heading);
    rideHeight=damp(rideHeight,ground(x,z),9,dt);
    landscape.rotation.y=heading;
    landscape.position.set(-c*x-s*z,-rideHeight,s*x-c*z);
  }
  function resetModel(model) {
    const {parent,display,pool}=model;
    display.position.set(0,0,0);
    display.rotation.set(0,0,0);
    parent.scale.setScalar(1);
    pool.visible=true;
    pool.position.z=0;
    if(parent.parent!==landscape)landscape.add(parent);
    if(model.companion&&model.companion.parent.parent!==landscape)landscape.add(model.companion.parent);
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
    Object.assign(pose,station(angle),{speed:0,wheel:0,warning:''});
    returning=null;
    manual=false;
  }
  function nearby(){
    return [...herd(),...history.map(e=>e.model),at?.model].filter(Boolean)
      .flatMap(model=>model.companion?[model,model.companion]:[model]);
  }
  function takeOver(){
    if(target){release(target);target=null;}
    returning=null;
    manual=true;
    pose.mileage=0;
    pose.warning='';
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
      angle=rideHeight=0;
      manual=false;
      target=returning=null;
      at=activate(next,angle);
      Object.assign(pose,station(0),{wheel:0,speed:0,mileage:0,warning:''});
      position(0);
      return;
    }
    if(!at||at.model!==previous)at=activate(previous,angle);
    resetModel(previous);
    let destination=angle+legAngle;
    if(manual){
      // Prefer a clear turnout ahead. Never teleport the jeep to rejoin a tour.
      // Include the incoming animal in the route plan so the final approach
      // passes around it, even when the jeep is returning from behind the stop.
      const blocks=barriers(nearby());
      const candidate=activate(next,destination);
      const scores=[];
      for(let i=1;i<=6;i++){
        const a=angle+i*legAngle;
        if([at,...history].some(e=>cos(a-e.angle)>.999))continue;
        const q=station(a),dx=q.x-pose.x,dz=q.z-pose.z,d=hypot(dx,dz);
        const turn=atan2(dx,-dz)-pose.heading;
        const cost=d+(1-cos(turn))*9+(1-cos(a-atan2(dx,-dz)))*4+(d<7?27:0);
        scores.push({a,cost,q});
      }
      for(const {a,q} of scores.sort((a,b)=>a.cost-b.cost)){
        candidate.angle=a;
        place(candidate,0,0);
        const p=next.parent.position;
        const targetBlock={x:p.x,z:p.z,r:1.8+.5*hypot(next.extent.x,next.extent.z)+candidate.limit};
        if(hypot(pose.x-p.x,pose.z-p.z)<targetBlock.r)continue;
        returning=createReturn(pose,q,[...blocks,targetBlock]);
        if(returning){destination=a;break;}
      }
      if(!returning){
        // A moving herd can temporarily surround the vehicle. Plan an escape
        // around the fixed scenery even if all adjacent grid cells are occupied.
        returning=createReturn(pose,station(destination),barriers([]));
      }
      if(!returning){next.dispose();throw Error('Turn away from the obstruction and try again');}
    }
    manual=false;
    target=activate(next,destination);
    reveal(target,0);
  }
  function retarget(model) {
    if(!target)return;
    const goal=target.angle;
    release(target);
    target=activate(model,goal);
    approach=0;
    reveal(target,0);
  }
  function update(dt,time,current,options={}) {
    width=options.viewingWidth||width;
    portrait=!!options.portrait;
    const {home=false,vr=false,throttle=0,steering=0}=options;
    let arrived=false;
    if(!at && current)at=activate(current,angle);
    if(at && at.model.parent.parent!==landscape)resetModel(at.model);
    for(const entry of [at,target]){
      if(!entry || manual || Math.abs(entry.width-width)<.035)continue;
      Object.assign(entry,stop(entry.model,entry.angle,width),{age:entry.age});
    }
    const s=options.cue??-1;
    if(at)place(at,dt,time,s,options.day);
    if(manual){
      driveFreely(pose,dt,throttle,steering,barriers(nearby()),vr);
    }else if(target){
      let done;
      if(returning)done=returning.step(dt,vr);
      else{
        const desired=min(vr?3.1:4,Math.sqrt(2*3.1*(length-travelled)));
        const old=pose.speed;
        pose.speed+=clamp(desired-old,-3.4*dt,2.85*dt);
        travelled=min(length,travelled+.5*(pose.speed+old)*dt);
        Object.assign(pose,station(angle+travelled/radius));
        done=length-travelled<.002;
      }
      approach=min(1,approach+dt*1.15);
      reveal(target,smoothstep(approach,0,1));
      place(target,dt,time,-1,options.day);
      if(done){
        reveal(target,1);
        arrive();
        arrived=true;
      }
    }
    position(dt);
    for(const entry of history){
      entry.model.rig.update(time,0,-1,options.day);
      entry.model.companion?.rig.update(time+.91,0,-1,options.day);
    }
    if(!at)return {yaw:0,pitch:0,driving:false,arrived:false,progress:0};
    const frame=entry=>{
      const pitch=atan2(entry.model.height*.5-eye,entry.range);
      const title=home&&!portrait&&!vr;
      return {
        yaw:entry.bearing+(title?Math.atan(.33*width):0),
        pitch:clamp(pitch+(portrait?-.119:title?.085:vr?.01:-.041),-.5,.26)
      };
    };
    let {yaw,pitch}=frame(at);
    const p=returning?returning.progress:travelled/length;
    if(target){
      const to=frame(target);
      const launch=returning?1:smoothstep(p,0,.27);
      const pullIn=smoothstep(p,.58,1);
      yaw=lerp(lerp(yaw,returning?0:-.13,launch),to.yaw,pullIn);
      pitch=lerp(lerp(pitch,-.14,launch),to.pitch,pullIn);
    }
    let closest=null, range=Infinity;
    if(manual)for(const model of nearby()){
      const {x,z}=model.parent.position;
      const d=hypot(x-pose.x,z-pose.z);
      if(d<range){closest=model;range=d;}
    }
    return {yaw,pitch,arrived,manual,driving:!!target,progress:p,...pose,closest,range,
      distance:returning?returning.distance:length-travelled};
  }
  return {start,retarget,update,takeOver,nearby,brake(){pose.speed=0;pose.wheel=0;},
    get driving(){return !!target;},get manual(){return manual;}};
}
