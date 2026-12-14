// Physical coordinates in metres. North is -Z. The lane is a landmark,
// never a steering constraint. Only the outer reserve and solid objects limit travel.
import {obstacles} from './trees.js';
export const reserve={x:15,z:0,r:80};
const {hypot,cos,sin,abs,min,max,round,atan2}=Math;
const clamp=(x,lo,hi)=>max(lo,min(hi,x));
const delta=a=>atan2(sin(a),cos(a));
const clearance=1.65;
const fixed=obstacles.map(p=>({...p,r:p.r+clearance}));
const range=(a,b)=>hypot(a.x-b.x,a.z-b.z);

export function barriers(animals) {
  const blocks=fixed.slice();
  for(const model of animals){
    if(!model?.parent)continue;
    const {x,z}=model.parent.position;
    const d=model.extent;
    blocks.push({x,z,r:2.05+.5*hypot(d.x,d.z),animal:model.id});
  }
  return blocks;
}

// Reject only motion into a barrier, so reverse always backs out. Collision
// checks use short substeps even after a stall. A parked driver can turn away.
function contact(p,q,blocks) {
  if(range(q,reserve)>reserve.r && range(q,reserve)>range(p,reserve))return 'Reserve edge';
  for(const b of blocks){
    if(abs(q.x-b.x)>b.r || abs(q.z-b.z)>b.r)continue;
    if(range(q,b)<b.r && range(q,b)<range(p,b))return b.animal?'Animal nearby':'Path blocked';
  }
  return '';
}

export function driveFreely(p,dt,throttle,steering,blocks,vr) {
  if(!dt)return;
  const power=clamp(throttle,-1,1);
  const top=power<0?3.3:vr?7:9;
  const limit=(!power || p.speed*power<0?7.8:4.2)*dt;
  const old=p.speed;
  p.speed+=clamp(power*top-p.speed,-limit,limit);
  p.wheel+=(clamp(steering,-1,1)-p.wheel)*(1-Math.exp(-7*dt));
  const travel=(old+p.speed)*.5*dt;
  const steps=max(1,Math.ceil(abs(travel)/.18));
  const step=travel/steps;
  // Bicycle steering. Reverse changes the sign of the turn. Limit angular
  // velocity at cruising speed to keep a stable, level view in the headset.
  const turn=clamp(travel*Math.tan(.58*p.wheel)/2.7,-dt*(vr?.79:1.28),dt*(vr?.79:1.28))/steps;
  if(!power && !p.speed)return;
  p.warning='';
  for(let i=0;i<steps;i++){
    const mid=p.heading+turn*.5;
    const q={x:p.x+sin(mid)*step,z:p.z-cos(mid)*step};
    p.warning=contact(p,q,blocks);
    if(p.warning){p.blockedReverse=step<0;p.speed=0;break;}
    p.heading=delta(p.heading+turn);
    p.x=q.x;p.z=q.z;
    p.mileage+=abs(step);
  }
}

function clear(a,b,blocks) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const dd=dx*dx+dz*dz||1;
  for(const k of blocks){
    const t=clamp(((k.x-a.x)*dx+(k.z-a.z)*dz)/dd,0,1);
    if(t>0 && hypot(k.x-a.x-dx*t,k.z-a.z-dz*t)<k.r-.001)return false;
  }
  return true;
}

// Plan only when the driver asks for a guided ride from the grass. Flood
// backwards from the turnout, then skip every waypoint with a clear sightline.
export function pathTo(start,end,blocks) {
  if(clear(start,end,blocks))return [end];
  const r=reserve.r,n=r*2+1,ox=reserve.x-r,oz=-r;
  const prev=new Int32Array(n*n).fill(-1),queue=new Int32Array(n*n);
  const point=i=>({x:i%n+ox,z:Math.floor(i/n)+oz});
  const root=round(end.x-ox)+round(end.z-oz)*n;
  for(const b of blocks){
    const rad=b.r+.38;
    for(let j=max(0,Math.floor(b.z-oz-rad));j<=min(n-1,b.z-oz+rad);j++){
      for(let i=max(0,Math.floor(b.x-ox-rad));i<=min(n-1,b.x-ox+rad);i++){
        if(hypot(i+ox-b.x,j+oz-b.z)<rad)prev[j*n+i]=-2;
      }
    }
  }
  let front=0,back=0,nearest=-1,best=Infinity;
  // The precise tyre position can fall between blocked grid cells.
  // Seed from visible cells around the destination instead of rounding into a tree.
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
    const k=root+i+n*j;
    if(prev[k]===-1 && clear(point(k),end,blocks)){
      queue[back++]=k;
      prev[k]=k;
    }
  }
  const offsets=[1,-1,n,-n,n+1,n-1,-n-1,-n+1];
  while(front<back){
    const k=queue[front++], p=point(k), d=range(p,start);
    if(d<best && clear(start,p,blocks)){
      best=d;nearest=k;
      if(best<1.4)break;
    }
    for(const diff of offsets){
      const id=k+diff;
      if(prev[id]!==-1)continue;
      const q=point(id);
      if(abs(q.x-p.x)>1 || range(q,reserve)>r-.15)continue;
      prev[id]=k;
      queue[back++]=id;
    }
  }
  if(nearest<0)return null;
  const raw=[];
  for(let k=nearest;;k=prev[k]){
    raw.push(point(k));
    if(k===prev[k])break;
  }
  raw.push(end);
  const route=[];
  for(let i=0;i<raw.length;){
    let next=raw.length-1;
    while(next>i && !clear(route.at(-1)||start,raw[next],blocks))next--;
    route.push(raw[next]);
    i=next+1;
  }
  return route;
}

export function createReturn(p,end,blocks) {
  const points=pathTo(p,end,blocks);
  if(!points)return null;
  let remaining=points.reduce((d,q,i)=>d+range(q,points[i-1]||p),0);
  const total=max(.001,remaining);
  let index=0;
  p.speed=0;p.wheel=0;p.warning='';
  return {
    get distance(){return remaining;},
    get progress(){return clamp(1-remaining/total,0,1);},
    step(dt,vr){
      if(!dt)return false;
      const q=points[index];
      const dist=q?range(p,q):0;
      const goal=dist>.001?atan2(q.x-p.x,p.z-q.z):end.heading;
      const turn=delta(goal-p.heading);
      const rate=vr?.84:1.45;
      p.heading=delta(p.heading+clamp(turn,-rate*dt,rate*dt));
      if(!q){
        p.speed=0;
        return abs(turn)<.002;
      }
      const wanted=min(vr?5:7,Math.sqrt(dist*7))*clamp(1-abs(turn)*1.9,0,1);
      p.speed+=clamp(wanted-p.speed,-dt*6,dt*3.6);
      const step=min(dist,dt*p.speed);
      if(dist>.00001){
        p.x+=(q.x-p.x)*step/dist;
        p.z+=(q.z-p.z)*step/dist;
      }
      remaining=max(0,remaining-step);
      if(dist-step<.001){
        p.x=q.x;p.z=q.z;
        index++;p.speed=0;
      }
      return false;
    }
  };
}
