import * as T from '../vendor/three.module.min.js';
const {sin,cos,PI,hypot,abs}=Math;
const {smoothstep}=T.MathUtils;

// Centres and angles were measured on each model's own skull in its
// resting pose. The lion faces slightly to his left, so the two orbital
// surfaces have quite different angles.
const orbits={
  lion:{
    center:[[.0567,.820,.7487,-.096],[.1599,.8192,.6988,.961]],
    span:[.0178,.0096,.0047],iris:0xa4723c,skin:0xb08253,period:6.8
  },
  'common-warthog':{
    center:[[-.107,.698,.579,-.81],[.106,.698,.579,.81]],
    span:[.0175,.011,.0067],iris:0x5d3b2a,skin:0x716052,period:5.3
  },
  'african-elephant':{
    center:[[-.086,.769,.418,-.94],[.082,.769,.419,.94]],
    span:[.012,.0072,.0058],iris:0x694d30,skin:0x72675a,period:7.1
  },
  'cape-porcupine':{
    center:[[-.118,.384,.522,-.96],[.118,.384,.522,.96]],
    span:[.019,.014,.008],iris:0x583622,skin:0x60442f,period:5.9
  }
};

// The cornea and both lids share their edges. One morph draws the lids
// together, following the bulge instead of moving through it.
export function eyes(id,head,H,offset){
  const orbit=orbits[id];
  if(!orbit)return;
  const {center,span:[w,h,depth]}=orbit;
  const pos=[],closed=[],rgb=[],ix=[];
  const dark=new T.Color(0x110f0c),tawny=new T.Color(orbit.iris);
  const rim=new T.Color(0x271c18),fur=new T.Color(orbit.skin);
  const sky=new T.Color(0xcbd7db),tone=new T.Color();
  for(const [x,y,z,yaw] of center){
    const side=x===center[0][0]?-1:1;
    const point=(u,v,verts)=>{
      const r=Math.min(1.25,u*u+v*v*.77);
      const lift=depth*(1-r)-.16*depth*smoothstep(r,1,1.25);
      verts.push((x+cos(yaw)*w*u+sin(yaw)*lift)*H-offset.x,
        (y+h*(v+.18*side*u))*H-offset.y,
        (z-sin(yaw)*w*u+cos(yaw)*lift)*H-offset.z);
    };
    const cols=36;
    for(const [kind,rows] of [[-1,6],[0,19],[1,8]]){
      for(let j=0;j<=rows;j++){
        for(let k=0;k<=cols;k++){
          const u=k/cols*2-1;
          const fall=Math.pow(Math.max(0,1-u*u),.64);
          const t=j/rows;
          const v=kind===0?(2*t-1)*fall:kind*(1+t*.49)*fall;
          const shut=kind===0?(.105*(2*t-1)-.28)*fall:
            ((-.28+kind*.105)*(1-t)+1.49*t*kind)*fall;
          point(u,v,pos);
          point(u,shut,closed);
          if(kind===0){
            const a=u*w/h,b=v-.05,r=hypot(a,b);
            const grain=.82+.17*sin(23*Math.atan2(b,a)+.77*sin(13*r));
            tone.copy(tawny).multiplyScalar(grain);
            tone.lerp(dark,smoothstep(r,.68,1.02));
            tone.lerp(dark,1-smoothstep(r,id==='lion'?.34:.46,.61));
            tone.multiplyScalar(.7-.33*b);
            tone.lerp(sky,.125*smoothstep(v,.04,.7)*(1-smoothstep(abs(u),.23,.84)));
            tone.lerp(sky,1-smoothstep(hypot(a+.23,b-.31),.036,.205));
          }else{
            tone.copy(rim).lerp(fur,smoothstep(t,.18,.88));
            tone.multiplyScalar(.865+.13*sin(31*u+t*3.5));
          }
          tone.toArray(rgb,rgb.length);
          const i=pos.length/3-1;
          if(k&&j){
            ix.push(i-cols-2,i-1,i,i-cols-2,i,i-cols-1);
          }
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.morphAttributes.position=[new T.Float32BufferAttribute(closed,3)];
  g.setIndex(ix);g.computeVertexNormals();
  const eyes=new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.34}));
  eyes.name='Eyes and lids';
  eyes.userData.privateMaterial=true;
  head.add(eyes);
  return (t,squint=0)=>{
    const blink=1-smoothstep(abs((t+.43*sin(.72*t))%orbit.period-1.6),.017,.152);
    eyes.morphTargetInfluences[0]=Math.max(blink,smoothstep(squint,.16,.89));
  };
}
