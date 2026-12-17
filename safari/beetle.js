// Scarabaeus lamarcki. The front pair walks backwards on the sand. Each middle
// leg reaches with the opposite hind leg. See doi:10.1038/s41598-020-66248-7.
import * as T from '../vendor/three.module.min.js';

const {sin,cos,sqrt,PI,abs}=Math;
const {smoothstep,clamp}=T.MathUtils;
const V=T.Vector3, Q=T.Quaternion;
const tau=2*PI;
// Native coordinates of the safari GLB, +Z towards the head. At the animal's
// 15 mm standing height, a ball with this radius measures 30.4 mm across.
const radius=.875, center=-.59, stride=.54;
const landmarks=[
  // coxa, knee, tarsus and claw on the positive X side
  [[.29,-.025,.39],[.50,.005,.44],[.467,-.286,.777],[.536,-.426,.914]],
  [[.29,-.064,.11],[.50,.012,.14],[.568,-.303,.04],[.777,-.426,.061]],
  [[.29,-.069,-.40],[.525,-.004,-.43],[.509,-.318,-.76],[.622,-.429,-.936]]
];

function bind(original){
  const geo=original.geometry.clone();
  const skin=new T.SkinnedMesh(geo,original.material);
  skin.material.roughness=.53;
  skin.material.metalness=.08;
  skin.castShadow=original.castShadow;
  skin.name='Lamarck’s dung beetle';
  const bones=[],legs=[];
  function joint(name,parent,where){
    const bone=new T.Bone();
    bone.name=name;
    bone.position.copy(where);
    bone.index=bones.length;
    bones.push(bone);
    parent.add(bone);
    return bone;
  }
  const body=joint('Thorax',skin,new V());
  for(const side of [1,-1])for(const [pair,points] of landmarks.entries()){
    const [root,knee,heel,toe]=points.map(([x,y,z])=>new V(x*side,y,z));
    const name=['Front','Middle','Hind'][pair]+(side>0?' left':' right');
    const upper=joint(name+' femur',body,root);
    const lower=joint(name+' tibia',upper,knee.clone().sub(root));
    const foot=joint(name+' tarsus',lower,heel.clone().sub(knee));
    const end=joint(name+' claw',foot,toe.clone().sub(heel));
    const links=[lower,foot,end].map(b=>b.position.clone().normalize());
    const kneePlane=links[0].clone().add(links[1]).normalize();
    const heelPlane=links[1].clone().add(links[2]).normalize();
    legs.push({root,knee,heel,upper,lower,foot,links,kneePlane,heelPlane,side,pair,
      a:lower.position.length(),b:foot.position.length(),c:end.position.length()});
  }
  // The legs are part of one continuous mesh. Blend the shoulder into the
  // shell and keep the antennae, spurs and outer wing cases on their own side.
  const pos=geo.attributes.position;
  const indices=new Uint16Array(pos.count*4),weights=new Float32Array(pos.count*4);
  const p=new V();
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i);
    const x=abs(p.x),y=p.y,z=p.z,j=4*i;
    weights[j]=1;
    if(x<.34 || y>.085 || (z>.70 && y>.023))continue;
    const pair=z>.26?0:z<-.25?2:1;
    if(pair===2 && (z>-.32 || y>.032))continue;
    if(pair===1 && ((z<.05 && y>-.04) || y>.061))continue;
    const leg=legs[pair+(p.x<0?3:0)];
    const shoulder=smoothstep(Math.max(x+.72*Math.max(0,-y-.078),z-.16),.34,.51);
    const shin=smoothstep(p.sub(leg.knee).dot(leg.kneePlane),-.081,.08);
    const claw=smoothstep(p.fromBufferAttribute(pos,i).sub(leg.heel).dot(leg.heelPlane),-.047,.067);
    indices[j+1]=leg.upper.index;indices[j+2]=leg.lower.index;indices[j+3]=leg.foot.index;
    weights[j]=1-shoulder;
    weights[j+1]=shoulder*(1-shin);
    weights[j+2]=shoulder*shin*(1-claw);
    weights[j+3]=shoulder*shin*claw;
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  skin.bind(new T.Skeleton(bones));
  skin.boundingSphere=new T.Sphere(new V(0,.88,.75),1.42);
  original.removeFromParent();
  return {skin,body,legs};
}

// Solve a pair of fixed-length links from the thorax to the ankle. The pole
// points outward to keep the spiny tibiae clear of the shell and the ball.
const hip=new V(),ankle=new V(),toe=new V(),tip=new V(),axis=new V(),knee=new V(),pole=new V(),direction=new V();
const rest=new V(),rotation=new Q(),parent=new Q();
function align(bone,link,goal,base){
  rest.copy(link).applyQuaternion(base);
  rotation.setFromUnitVectors(rest,goal.normalize()).multiply(base);
  bone.quaternion.copy(parent).invert().multiply(rotation);
  parent.copy(rotation);
}
function reach(leg,body,cycle){
  const {side,pair,root,upper,lower,foot,links,a,b,c}=leg;
  const phase=(cycle+(side<0 ? .5 : 0)+(pair===0 ? 0 : pair===1 ? .62 : .12))%1;
  const swing=clamp((phase-.60)/.40,0,1);
  const lift=sin(PI*swing)**2;
  // During stance the foot travels at ground speed, or follows the exact
  // angular velocity of its patch of dung. Only the return stroke slips.
  const step=stride*(phase-.30-smoothstep(swing,0,1));
  if(pair===0){
    toe.set(side*(.515+.022*lift),.003+.112*lift,1.08+step);
    tip.set(.038*side,-.16,.09-.06*lift);
  }else{
    const rear=pair===2;
    const x=rear ? .604 : .495;
    const angle=(rear ? .79 : -.105)+step/radius;
    const ring=sqrt(radius*radius-x*x)+.09*lift;
    toe.set(side*x,radius+sin(angle)*ring,center+cos(angle)*ring);
    tip.set(side*(rear ? -.05 : .024),rear ? .028 : -.025,-.23);
  }
  ankle.copy(toe).addScaledVector(tip.normalize(),-c);
  hip.copy(root).applyQuaternion(body.quaternion).add(body.position);
  axis.subVectors(ankle,hip);
  const d=clamp(axis.length(),abs(a-b)+.0001,a+b-.0001);
  axis.normalize();
  const along=(a*a-b*b+d*d)/(2*d);
  pole.set(side,pair===0 ? .12 : .28,pair===0 ? -.1 : 0);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  knee.copy(hip).addScaledVector(axis,along).addScaledVector(pole,sqrt(Math.max(0,a*a-along*along)));
  parent.copy(body.quaternion);
  align(upper,links[0],direction.subVectors(knee,hip),body.quaternion);
  align(lower,links[1],ankle.sub(knee),body.quaternion);
  align(foot,links[2],tip,body.quaternion);
}

// Generate the material once on arrival. Small, broken strands of grass and
// flecks of sand give the eye landmarks to follow, even on a small screen.
function grains(sand){
  const tile=document.createElement('canvas');
  tile.width=768;tile.height=384;
  const ctx=tile.getContext('2d'),w=tile.width,h=tile.height;
  let seed=sand?117:733;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pixels=ctx.createImageData(w,h);
  for(let i=0;i<pixels.data.length;i+=4){
    const n=(rnd()+rnd()-1)*(sand?58:83);
    pixels.data[i]=(sand?155:110)+n;
    pixels.data[i+1]=(sand?111:73)+n*.83;
    pixels.data[i+2]=(sand?68:42)+n*.57;
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const palette=sand?['#735038','#563a23','#f3c079','#fde6aa']:['#392115','#23160f','#e7b164','#be8552'];
  ctx.lineCap='round';
  for(let i=0;i<(sand?5500:9100);i++){
    const x=rnd()*w,y=rnd()*h,r=rnd(),length=.6+6*r**4;
    ctx.fillStyle=palette[Math.floor(rnd()*4)];
    ctx.globalAlpha=.13+.65*rnd();
    ctx.beginPath();
    ctx.ellipse(x,y,length,.37+length*.38,rnd()*PI,0,tau);ctx.fill();
  }
  for(let i=0;i<(sand?68:430);i++){
    const x=rnd()*w,y=rnd()*h,a=rnd()*tau,r=3+rnd()**2*16;
    const dx=r*cos(a),dy=r*sin(a);
    ctx.lineWidth=.59+rnd()*1.15;
    ctx.strokeStyle=palette[rnd()<.25?1:2];
    ctx.globalAlpha=.37+.50*rnd();
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+dx*.58-dy*.19,y+dy*.58+dx*.19,x+dx,y+dy);
    ctx.stroke();
  }
  if(!sand)wrapFibres(ctx,w,h);
  const map=new T.CanvasTexture(tile);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

// Bake three projections of the fibres into the sphere's UVs once. A direct
// wrap would pinch both ends into conspicuous starbursts on every revolution.
function wrapFibres(ctx,w,h){
  const src=ctx.getImageData(0,0,w,h).data,tex=ctx.createImageData(w,h);
  const s=new Float32Array(w),c=new Float32Array(w);
  for(let i=0;i<w;i++){s[i]=sin(tau*i/w);c[i]=cos(tau*i/w);}
  for(let j=0;j<h;j++){
    const lat=PI*j/(h-1),y=cos(lat),r=sin(lat);
    for(let i=0;i<w;i++){
      const x=r*c[i],z=r*s[i],u=Math.round(146*x),v=Math.round(146*y),k=Math.round(146*z);
      const a=4*((h/2+v)*w+w/4+k),b=4*((h/2+k)*w+3*w/4+u),d=4*((h/2+v)*w+w/2+u);
      const wx=x**4,wy=y**4,wz=z**4,n=4*(j*w+i);
      for(let ch=0;ch<3;ch++)tex.data[n+ch]=(src[a+ch]*wx+src[b+ch]*wy+src[d+ch]*wz)/(wx+wy+wz);
      tex.data[n+3]=255;
    }
  }
  ctx.putImageData(tex,0,0);
}

function dungBall(){
  const shell=new T.SphereGeometry(radius,112,72);
  const pos=shell.attributes.position,colors=new Float32Array(pos.count*3);
  const p=new V();
  for(let i=0;i<pos.count;i++){
    const {x,y,z}=p.fromBufferAttribute(pos,i).normalize();
    const lump=sin(7*x+2*y)*cos(8*y+z)*sin(7*z-3*x);
    const crumb=sin(23*x+8*z)*cos(19*y-7*z)*sin(27*z+9*y);
    const grit=sin(63*x+8*y)*cos(57*z-14*y);
    const r=radius+.018*lump+.011*crumb+.007*grit;
    pos.setXYZ(i,x*r,y*r,z*r);
    const tint=.69+.28*lump+.19*crumb+.16*grit+.11*cos(4*y-3*x);
    colors.set([tint,tint,tint],i*3);
  }
  shell.setAttribute('color',new T.BufferAttribute(colors,3));
  shell.computeVertexNormals();
  const map=grains(false);
  const ball=new T.Mesh(shell,new T.MeshStandardMaterial({
    map,vertexColors:true,roughness:1,bumpMap:map,bumpScale:.044
  }));
  ball.name='Dung ball';
  ball.position.set(0,radius,center);
  return ball;
}

// A softly edged strip of savanna soil moves under the close-up, like a
// tracking shot. The Jeep view already has real terrain and needs no strip.
const length=4.65;
function sandPatch(){
  const ground=new T.PlaneGeometry(2.65,length,22,38).rotateX(-PI/2);
  const pos=ground.attributes.position,rgba=new Float32Array(pos.count*4);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    const edge=(x/1.315)**2+(z/2.32)**2+.034*sin(12*z+7*x);
    const weight=1-smoothstep(edge,.27,1);
    const rut=1-.24*(1-smoothstep(abs(x),.09,.25))*smoothstep(z,center,center+.5);
    rgba.set([rut,rut,rut,.97*weight],4*i);
  }
  ground.setAttribute('color',new T.BufferAttribute(rgba,4));
  const map=grains(true);
  map.repeat.set(.47,1.5);
  const soil=new T.Mesh(ground,new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false}));
  soil.name='Savanna sand';
  return soil;
}

export function rollingBeetle(copy,patch,shadow){
  const original=copy.getObjectByProperty('isMesh',true);
  const {skin,body,legs}=bind(original);
  const pair=new T.Group(),ball=dungBall(),sand=sandPatch();
  const contact=shadow.clone();
  contact.color.setHex(0x371f15);
  pair.name='Ball roller';
  pair.add(skin,ball);
  for(const [x,z,w,d] of [[0,center,1.87,2.01],[0,center,.85,.94],[0,.81,1.82,1.73]]){
    const shade=new T.Mesh(patch,contact);
    shade.scale.set(w,1,d);
    shade.position.set(x,.006,z);
    shade.renderOrder=2;
    pair.add(shade);
  }
  copy.add(pair,sand);
  function update(t,weight,study=false){
    const cycle=t*2.38+.074*sin(2.07*t),beat=cycle*tau;
    const travel=cycle*stride;
    ball.rotation.x=-travel/radius;
    body.rotation.set(.862+.013*sin(2*beat),.015*sin(beat),.026*sin(beat+.4));
    body.position.set(.023*sin(beat),.912+.012*sin(2*beat+.7),.772+.018*cos(beat*2));
    for(const leg of legs)reach(leg,body,cycle);

    sand.visible=study;
    if(study){
      const lead=.14*sin(.56*cycle);
      pair.rotation.y=0;
      pair.position.set(0,0,lead);
      sand.material.map.offset.y=((travel+lead)*sand.material.map.repeat.y/length)%1;
    }else{
      // Stay inside the turnout in a broad, shallow arc, at actual scale.
      const turn=travel/8;
      pair.rotation.y=turn;
      pair.position.set(8*(cos(turn)-1),0,-8*sin(turn));
    }
  }
  return {stride:0,period:1,update,study:{spin:-1.30,tilt:.22,size:new V(1.90,1.80,3.54)},
    dispose(){
      contact.dispose();
      for(const mesh of [ball,sand]){
        mesh.geometry.dispose();
        mesh.material.map.dispose();
        mesh.material.dispose();
      }
    }};
}
