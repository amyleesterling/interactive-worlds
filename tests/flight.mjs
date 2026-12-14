import assert from 'node:assert/strict';
const {buildIsland,elevation}=await import(process.cwd()+'/island.js')
const T=await import(process.cwd()+'/vendor/three.module.min.js')
const {wingFlight}=await import(process.cwd()+'/wing-flight.js')
const {tropicbird}=await import(process.cwd()+'/bird.js')
buildIsland()
const dt=1/72,birds=[tropicbird()],rig=new T.Group(),path=wingFlight(rig,birds), look=new T.Vector3(0,0,-1), b=birds[0];
let prevAngle=rig.rotation.y, prevPos=rig.position.clone(),last=0;
let min=1e6, water=1e6, clearance=1e6, max=0, turn=0,motion=0, time=0, dose=0,firstsea=0,dUnder=0,peak=0, wingtips=1e6;
const p=new T.Vector3();
path.toggle()
while(time<400){
  time+=dt; path.update(dt,look); path.flock(time);
  b.updateMatrixWorld();
  const terrain=elevation(b.position.x,b.position.z);
  const y=b.position.y;
  for(const wing of b.children.slice(2)) {
     wing.getVertexPosition(wing.geometry.attributes.position.count-1,p).applyMatrix4(wing.matrixWorld);
     wingtips=Math.min(wingtips,p.y-Math.max(0,elevation(p.x,p.z)));
  }
  if(terrain>0){clearance=Math.min(clearance,y-terrain);peak=Math.max(peak,terrain)}
  min=Math.min(min,y);max=Math.max(max,y);
  if(y<4){
    if(!firstsea)firstsea=time;
    dose+=dt;dUnder+=rig.position.distanceTo(prevPos);
  }
  const delta=rig.rotation.y-prevAngle;
  turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))*180/Math.PI/dt);
  prevAngle=rig.rotation.y;motion=Math.max(motion,rig.position.distanceTo(prevPos));prevPos.copy(rig.position);
  if(path.distance<last)break;
  last=path.distance;
}
console.log({time,min,clearance,wingtips,max,turn,motion,dose,firstsea,dUnder,peak})
assert(min>1 && min<2 && wingtips>.55 && clearance>10 && peak>175 && turn<14 && motion<.17 && dose>40 && firstsea<16)
