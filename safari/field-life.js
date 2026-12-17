import * as T from '../vendor/three.module.min.js';
import {ground} from './ground.js';
const {sin,cos,PI,hypot}=Math;
const {smoothstep,lerp}=T.MathUtils;
const tau=PI*2;

function flights(landscape){
  // Small ground birds on the verge, with staggered take-offs. A wing has
  // a wrist and trailing primaries. The tips lag during the downstroke.
  const spots=[[1.8,-11],[16,-17],[30.8,-6],[29,10],[11,17],[-1.8,4],
    [54,-17],[43,13],[-26,-10],[37,-42],[-15,17],[6,-28]];
  const birds=spots.flatMap(([x,z],n)=>Array.from({length:4},(_,i)=>({
    x:x+.53*sin(i*4+n)+i*.3,z:z+.6*cos(i+n)-i*.49,i,n,
    start:null,angle:0,cooldown:0,far:false
  })));
  const shapes=new T.IcosahedronGeometry(1,0).attributes.position;
  const pos=[],col=[];
  function vertex(x,y,z,r,g,b){pos.push(x,y,z);col.push(r,g,b);}
  for(const [width,height,length,y,z] of [[.048,.052,.118,0,0],[.036,.039,.044,.031,.095]]){
    for(let i=0;i<shapes.count;i++)vertex(width*shapes.getX(i),y+height*shapes.getY(i),
      z+length*shapes.getZ(i),.079,.058,.054);
  }
  for(const k of [-1,1]){
    vertex(0,0,-.04,.03,.021,.015);vertex(k*.058,.012,-.204,.066,.048,.039);
    vertex(-k*.016,.023,-.18,.033,.024,.015);
    vertex(k*.016,.019,.112,.18,.1,.031);vertex(0,.012,.178,.29,.18,.043);vertex(0,.044,.104,.18,.1,.031);
  }
  const bodyCount=pos.length/3;
  for(const side of [-1,1]){
    const wing=[[0,.054,-.056],[.098,.088,-.073],[.168,.081,-.102],[.22,.021,-.119],[.258,-.016,-.102],[.294,-.056,-.061]];
    for(let i=1;i<wing.length;i++){
      for(const [j,b] of [[i-1,1],[i,1],[i,2],[i-1,1],[i,2],[i-1,2]]){
        const [x,front,rear]=wing[j];
        const c=j>=4?.035:j===2?.64:.12;
        vertex(side*x,0,b===1?front:rear,c,c*.83,c*.68);
      }
    }
  }
  const count=birds.length+4,len=pos.length/3,mesh=new T.BufferGeometry();
  const vertices=new T.BufferAttribute(new Float32Array(count*pos.length),3).setUsage(T.DynamicDrawUsage);
  mesh.setAttribute('position',vertices);
  mesh.setAttribute('color',new T.Float32BufferAttribute(Array(count).fill(col).flat(),3));
  const flock=new T.Mesh(mesh,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  flock.name='Skylarks on the verge';flock.frustumCulled=false;landscape.add(flock);
  let used;
  function draw(x,y,z,heading,roll,beat,tuck,k){
    const cy=cos(heading),sy=sin(heading),cr=cos(roll),sr=sin(roll);
    for(let i=0;i<len;i++){
      let u=pos[3*i],v=pos[3*i+1],w=pos[3*i+2];
      if(i>=bodyCount){
        const tip=Math.max(0,Math.abs(u)-.15),arm=Math.abs(u)-tip;
        const a=.14+beat,b=1.11*beat-.14;
        w-=tuck*.41*Math.abs(u);
        u=Math.sign(u)*(arm*cos(a)+tip*cos(b))*(1-.86*tuck);
        v=(arm*sin(a)+tip*sin(b))*(1-tuck)+.028*tuck;
      }
      const side=u*cr-v*sr,up=u*sr+v*cr;
      vertices.setXYZ(used++,x+k*(side*cy+w*sy),y+k*up,z+k*(w*cy-side*sy));
    }
  }
  return (t,p,day)=>{
    used=0;
    for(const b of birds){
      const d=hypot(b.x-p.x,b.z-p.z);
      if(d>24&&t>b.cooldown)b.far=true;
      if(b.start!==null&&t>b.start+9){
        b.start=null;b.far=false;b.cooldown=t+20;
      }
      if(b.start===null&&b.far&&d>17)b.cooldown=0;
      if(d>32&&b.start===null||t<b.cooldown)continue;
      if(b.start===null&&d<(day==='midday'?7.5:9.6)&&Math.abs(p.speed)>.37){
        b.start=t+.084*b.i;
        b.angle=Math.atan2(b.x-p.x,b.z-p.z)+.23*(b.i-1.5);
      }
      const age=b.start===null?0:Math.max(0,t-b.start);
      const f=smoothstep(age,0,.16),curve=sin(b.i+b.n)*.155;
      const dist=6.9*age*(1-Math.exp(-age*4)),heading=b.angle+curve*age*.5;
      const x=b.x+sin(heading)*dist,z=b.z+cos(heading)*dist;
      if(hypot(x-p.x,z-p.z)>47)continue;
      const flap=sin(age*37+b.i)*(.74-.21*smoothstep(age,1,3));
      const y=ground(b.x,b.z)+.16+3.5*Math.log(1+age*1.56)+.044*flap*f;
      draw(x,y,z,lerp(b.i*2+sin(t*.83+b.n)*.31,b.angle+curve*age,f),
        curve*1.9*f,f*flap,1-f,1.27*(1-smoothstep(age,7,9)));
    }
    // Soaring birds ride the midday air and bank in both eyes.
    for(let i=0;i<(day==='midday'?4:2);i++){
      const a=t*.182+i*1.76,r=13+3*i;
      draw(15+sin(a)*r,10+i*1.7+1.12*sin(a*.62),-7+cos(a)*r,a+PI*.5,-.26,
        .1+.16*sin(t*6.55+i)*Math.pow(cos(t*.3+i),12),0,2.47);
    }
    mesh.setDrawRange(0,used);
    vertices.needsUpdate=true;
  };
}

function butterflies(field){
  // Articulated fore- and hindwings on occasional passes at safe distance.
  const group=new T.Group();
  field.add(group);
  const wings=[];
  const pos=[],colors=[],idx=[];
  for(let lobe=0;lobe<2;lobe++){
    const rows=8,cols=36,start=pos.length/3;
    for(let row=0;row<=rows;row++){
      for(let i=0;i<=cols;i++){
        const r=row/rows,a=tau*i/cols;
        const x=lobe?.026+.026*r*cos(a):.033+.031*r*cos(a)+.011*r*sin(a);
        const z=lobe?-.019+.023*r*sin(a):.017+.024*r*sin(a)+.01*r*cos(a);
        const color=row===rows-1&&i%5<2?0xffefd1:row===rows||row===rows-1||i%6===0?0x241c19:lobe?0xd56613:0xff9a21;
        const c=new T.Color(color);
        colors.push(c.r,c.g,c.b);
        pos.push(x,.005*r*r+(lobe?-.002:0),z);
        if(i&&row){
          const j=start+row*(cols+1)+i;
          idx.push(j-cols-2,j-cols-1,j,j-cols-2,j,j-1);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  for(const side of [1,-1]){
    const mesh=new T.Mesh(geo,material);mesh.scale.x=side;
    wings.push(mesh);group.add(mesh);
  }
  const body=new T.Mesh(new T.SphereGeometry(1,9,7),new T.MeshBasicMaterial({color:0x271916}));
  body.scale.set(.004,.005,.033);group.add(body);
  group.name='Butterfly crossing';
  return (t,p,day)=>{
    const period=day==='midday'?12:day==='sunset'?35:18;
    const pass=Math.floor(t/period),sec=t%period;
    if(sec<1.4||sec>7.4||Math.abs(p.speed)>2){group.visible=false;return;}
    group.visible=true;
    const u=(sec-1.4)/6,k=pass%2?-1:1;
    group.position.set(k*(u*11-5.5)+.31*cos(t*4.2),
      1.82+.33*sin(2.06*t)+.096*sin(t*5.1),-2.85-.39*sin(t*2.69));
    group.rotation.set(.22*sin(t*3),k*1.34+.27*sin(t*3.8),.26*cos(t*3.7));
    group.scale.setScalar(smoothstep(u,0,.12)*(1-smoothstep(u,.85,1))*(1-smoothstep(Math.abs(p.speed),.5,2)));
    const flap=.34+.74*sin(51*t+.48*sin(t*6))+.11*cos(87*t);
    wings[0].rotation.z=flap;wings[1].rotation.z=-flap;
  };
}

function raisedDust(landscape){
  const count=100,grain=[];
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(3*count),3).setUsage(T.DynamicDrawUsage);
  const fade=new T.BufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);geometry.setAttribute('age',fade);
  fade.array.fill(1);
  const points=new T.Points(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float age;
      varying float v;
      void main(){
        v=age;
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp((101.+age*310.)/max(.25,-p.z),2.,116.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float v;
      void main(){
        vec2 xy=gl_PointCoord-.5;
        float a=(1.-smoothstep(.055,.49,length(xy)))*(1.-v)*smoothstep(0.,.085,v);
        gl_FragColor=vec4(.74,.39,.13,a*.228);
        #include <colorspace_fragment>
      }`
  }));
  points.frustumCulled=false;points.name='Dust from running hooves';landscape.add(points);
  let next=0;
  return (t,dt,current,herd)=>{
    for(const m of [current,...herd]){
      if(!m||m.running<.12||!m.running||!m.parent.visible||!dt)continue;
      if(t-(m.puff??-1)<.044)continue;
      m.puff=t;
      const {x,y,z}=m.parent.position,a=m.parent.rotation.y;
      const d=m.extent.z*.41;
      grain[next]={x:x-d*sin(a)+.088*sin(next*19),y:y+.092,z:z-d*cos(a)+.09*cos(next*9),
        birth:t,life:.68+.47*Math.abs(sin(next))};
      next=(next+1)%count;
    }
    let live=false;
    grain.forEach((g,i)=>{
      const a=Math.min(1,(t-g.birth)/g.life);
      fade.array[i]=a;
      if(a>=1)return;
      live=true;
      pos.setXYZ(i,g.x+.27*a,g.y+(.23+.12*sin(i))*Math.sqrt(a),g.z+.18*a*sin(i*4));
    });
    points.visible=live;fade.needsUpdate=pos.needsUpdate=live;
  };
}

export function fieldLife(landscape,field){
  const fly=flights(landscape),flutter=butterflies(field),dust=raisedDust(landscape);
  return (t,dt,pose,day,current,herd)=>{
    if(!Number.isFinite(pose.x))return;
    fly(t,pose,day);flutter(t,pose,day);dust(t,dt,current,herd);
  };
}
