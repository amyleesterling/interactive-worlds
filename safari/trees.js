import * as T from '../vendor/three.module.min.js';

const tau = Math.PI * 2;
const V = T.Vector3;
const { lerp } = T.MathUtils;

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// x, z, height, spread, mature trunk fork count. Leave a clear view
// down the track, with an airy crown framing the right side.
// The grove at the centre and the acacias fringing the road leave a
// continuous clear grass verge for the wildlife and the vehicle.
const stand = [
  [9.2,-6,7.7,1.00,4], [-12,-16,6.4,1.12,3],
  [-24,-18,4.3,.70,2], [37,13,6.8,.85,3],
  [8,25,6.9,1.16,3], [-11,7,7.6,.90,4],
  [-27,2,4.6,1.02,3], [32,-19,6.3,.87,3],
  [52,-25,5.7,.71,3], [-13.6,-42,4.5,.93,3],
  [-8,-43,3,.72,2], [9,-30,5.8,1.10,4],
  [28,-36,6.2,.96,3], [41,-4,4.3,1,2],
  [27,36,5.6,1.02,3], [21.6,4.4,5.7,.95,3],
  [-17,44,4,.92,2], [55,16,5.2,.85,3],
];

let woodland;
function trees() {
  if(woodland) return woodland;
  const limbs = [], fans = [];
  const twig = random(181);
  const rnd = random(43101);
  const signed = () => rnd()*2-1;
  const step = (base,angle,length,rise)=> new V(base.x+length*Math.cos(angle),base.y+rise,base.z+length*Math.sin(angle));
  for(const [x,z,h,spread,count] of stand){
    const close = Math.abs(Math.hypot(x-15,z)-15) < 14;
    // Normalize the tree to one unit until the final coordinate transform.
    const scale = p=>new V(x+h*p.x,p.y*h,z+h*p.z);
    function limb(start,end,base,tip,n,sides,sag=0){
      const path = [];
      for(let i=0;i<=n;i++){
        const t = i/n;
        const point = start.clone().lerp(end,t);
        const kink = Math.sin(t*Math.PI);
        if(i>0 && i<n){
          point.x += signed()*.025*kink;
          point.z += signed()*.025*kink;
          point.y += sag*kink;
        }
        const radius = h*lerp(base,tip,Math.pow(t,.7));
        path.push({p:scale(point),r:radius});
      }
      if(close && n>=3){
        // Smooth the bends by rounding off each joint, retaining the
        // thickness and the exact attachment points.
        const curve = [path[0]];
        for(let i=1;i<n;i++){
          for(const offset of [-1,1]){
            const point=path[i].p.clone().lerp(path[i+offset].p,.21);
            const radius=lerp(path[i].r,path[i+offset].r,.21);
            curve.push({p:point,r:radius});
          }
        }
        curve.push(path[n]);
        limbs.push({path:curve,sides});
      } else limbs.push({path,sides});
    }
    const tilt = rnd()*tau;
    const root = new V(0,-.075,0);
    const fork = step(root,tilt,.025+rnd()*.12,.38+signed()*.06);
    limb(root,fork,.054,.025,close?7:3,close?10:5);
    if(close){
      for(let i=0;i<4;i++){
        const a = i*tau/4;
        limb(root.clone().lerp(fork,.42),step(root,a,.128,.06),.024,.006,3,5,-.02);
      }
    }
    for(let i=0;i<count;i++){
      const angle = tilt + (i + signed()*.13)*tau/count;
      const side = rnd() < .17;
      const tipY = side ? .70+rnd()*.12 : .87+rnd()*.08;
      const startingPoint = fork.clone().lerp(root,rnd()*.09);
      const elbow = step(startingPoint,angle, (.13+rnd()*.23)*spread, (tipY-fork.y)*(.34+rnd()*.22));
      limb(startingPoint,elbow,.022,.011,close?5:2,close?7:4,-.022);
      if(close){
        // Broken spurs where older branches have fallen away.
        const spur = step(elbow,angle+.71,.085+rnd()*.12,-.025);
        limb(elbow,spur,.006,.001,3,4,.008);
        limb(elbow.clone().lerp(spur,.68),step(spur,angle-.3,.04,.06),.003,.0006,2,3);
      }
      const children = close?3:2;
      for(let j=0;j<children;j++){
        const dir = angle + (j/(children-1)-.5)*2.8 + signed()*.07;
        const joint = step(elbow,dir, (.1+rnd()*.26)*spread, (tipY-elbow.y)*(.52+signed()*.1));
        limb(elbow,joint,.0108,.005,close?4:2,close?5:3,-.034);
        const number = close ? 2+Number(rnd()>.67) : 2;
        for(let k=0;k<number;k++){
          const heading = dir + (k/(number-1)-.5)*2.6 + signed()*.24;
          const stem = step(joint,heading,(.10+rnd()*.19)*spread,tipY-joint.y+signed()*.047);
          limb(joint,stem,.005,.0016,close?3:1,close?4:3,-.025);
          const diameter = (close ? .29 : .43)+rnd()*.23;
          fans.push({p:scale(stem),width:diameter*h,angle:heading,close,shade:.73+.25*stem.y});
          if(close) for(let l=0;l<3;l++){
            const point = step(stem,heading+l*2.1,diameter*.27,.012+rnd()*.06);
            limb(stem,point,.0028,.00075,1,3);
            // Fine sprays above each twig catch the light at the canopy fringe.
            const base = point.clone().lerp(stem,.27);
            for(let m=0;m<3;m++){
              const q = step(base,heading+l*2.1+1.8*(m-1),.04+twig()*.08,twig()*.046);
              limb(base,q,.00136,.0003,1,3);
            }
            if(l===0 || l===1){
              const tip = step(point,heading+l*2.1,.03,.01);
              fans.push({p:scale(tip),width:diameter*h*(.34+twig()*.12),angle:heading+twig()*4,close:false,shade:.76+stem.y*.29});
            }
          }
        }
      }
    }
  }
  return woodland = {limbs,fans};
}

function canvas(w,h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}

// Project the same trunks and clusters onto the plain. The ground and grass
// both sample this field in local space centred on the 15 m driving loop.
export function treeShadows(){
  const {limbs,fans} = trees();
  const rnd = random(3220);
  const ctx = canvas(1024,1024);
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,1024,1024);
  ctx.setTransform(8,0,0,-8,512-15*8,512);
  ctx.lineCap = 'round';
  const proj = p => [p.x+1.5*p.y,p.z+.75*p.y];
  ctx.strokeStyle = '#777';
  for(const {path} of limbs) for(let i=1;i<path.length;i++){
    const a=path[i-1], b=path[i];
    if(a.r<.037) continue;
    ctx.lineWidth=a.r+b.r;
    ctx.beginPath();
    ctx.moveTo(...proj(a.p));
    ctx.lineTo(...proj(b.p));
    ctx.stroke();
  }
  for(const {p,width} of fans){
    const [x,z] = proj(p);
    ctx.fillStyle = 'rgba(48,48,48,.28)';
    for(let i=0;i<28;i++){
      const angle=rnd()*tau, radius=width*Math.sqrt(rnd())*.44;
      ctx.beginPath();
      ctx.ellipse(x+Math.cos(angle)*radius,z+Math.sin(angle)*radius,width*.12,width*.087,.45,0,tau);
      ctx.fill();
    }
  }
  return new T.CanvasTexture(ctx.canvas);
}

// A handful of fine, asymmetric branchlets per card. Alpha testing allows
// small gaps against the sky without depth sorting the individual leaves.
function foliage(){
  const ctx = canvas(1024,512);
  const rnd = random(10231);
  for(let n=0;n<4;n++){
    ctx.save();
    ctx.translate((n%2)*512,Math.floor(n/2)*256);
    for(let i=0;i<48;i++){
      const side = rnd()*2-1;
      const cx = 256+side*200;
      const cy = 53+Math.abs(side)*14+rnd()*90;
      ctx.beginPath();
      ctx.moveTo(192+rnd()*128,189+rnd()*25);
      ctx.quadraticCurveTo(232+side*112,168,cx,cy);
      ctx.strokeStyle='rgba(56,40,19,.52)';
      ctx.lineWidth=rnd()*.9+.5;
      ctx.stroke();
      for(let j=0;j<11;j++){
        const angle = rnd()*tau, r=rnd()*37;
        const px = cx+r*Math.cos(angle);
        const py = cy+r*.84*Math.sin(angle);
        const sunlight = rnd()*.42+(145-py)*.005;
        ctx.beginPath();
        ctx.moveTo(cx,cy);
        ctx.lineTo(px,py);
        ctx.lineWidth=1;
        ctx.stroke();
        const l = lerp(14,46,sunlight);
        ctx.fillStyle = 'hsl('+(66+rnd()*17)+' 43% '+l+'%)';
        for(let f=0;f<14;f++){
          ctx.beginPath();
          ctx.ellipse(px+rnd()*21-10,py+rnd()*17-8,1+rnd()*4,.8+rnd()*1.9,rnd()*tau,0,tau);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  const map = new T.CanvasTexture(ctx.canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function bark(){
  const ctx = canvas(256,512);
  const rnd = random(199);
  ctx.fillStyle='#ddd';
  ctx.fillRect(0,0,256,512);
  for(let i=0;i<1950;i++){
    let x=rnd()*256, y=rnd()*610-98;
    const gray = Math.floor(rnd()*175)+80;
    ctx.strokeStyle='rgba('+gray+','+gray+','+gray+',.62)';
    ctx.lineWidth=.5+rnd()*2;
    ctx.beginPath();
    ctx.moveTo(x,y);
    for(let j=0;j<6;j++) ctx.lineTo(x+=rnd()*3-1.5,y+=rnd()*16);
    ctx.stroke();
  }
  const map = new T.CanvasTexture(ctx.canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

export function createTrees(group, ground){
  const {limbs,fans} = trees();
  const rnd = random(90887);
  const pos=[],uv=[],color=[],indices=[];
  function add(material,name){
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry,material);
    mesh.name=name;
    group.add(mesh);
    pos.length=uv.length=color.length=indices.length=0;
  }
  for(const {path,sides} of limbs){
    const tint = new T.Color(0x77614e).multiplyScalar(.7+rnd()*.45);
    let tangent=new V(1,0,0), v=rnd();
    for(let j=0;j<path.length;j++){
      const {p,r}=path[j];
      const base = pos.length/3;
      const axis = path[Math.min(path.length-1,j+1)].p.clone().sub(path[Math.max(0,j-1)].p).normalize();
      const bitangent = new V().crossVectors(axis,tangent).normalize();
      tangent = new V().crossVectors(bitangent,axis).normalize();
      if(j) v+=p.distanceTo(path[j-1].p)/2;
      for(let k=0;k<=sides;k++){
        const angle=k/sides*tau;
        const radius = r*(1.05+.09*Math.cos(angle*3+j*.5));
        const point = p.clone().addScaledVector(tangent,Math.cos(angle)*radius).addScaledVector(bitangent,Math.sin(angle)*radius);
        pos.push(point.x,point.y+ground(point.x,point.z),point.z);
        uv.push(k/sides,v);
        color.push(tint.r,tint.g,tint.b);
        if(j && k<sides){
          const a = base+k-sides-1, b=base+k;
          indices.push(a,a+1,b,b,a+1,b+1);
        }
      }
    }
  }
  add(new T.MeshLambertMaterial({map:bark(),vertexColors:true}),'Acacia trunks and branchlets');

  for(const {p,width,angle,shade,close} of fans){
    const cards = close ? 4 : 3;
    for(let i=0;i<cards;i++){
      // Offset thin edge-on sheets to prevent blades through the skyline.
      const bearing = Math.atan2(-p.x,p.z);
      let a = angle+i*2.40;
      if(Math.abs(Math.cos(a-bearing))<.37) a+=.72;
      const tile = Math.floor(rnd()*4);
      const u = (tile%2)*.5, v=Math.floor(tile/2)*.5;
      const w = width*(.72+rnd()*.52);
      const h = w*(.30+rnd()*.14);
      const tilt = (rnd()-.5)*2.31;
      const base=pos.length/3;
      const light = shade*(.6+rnd()*.7)*(.97-.26*Math.cos(a));
      const y = p.y+ground(p.x,p.z)+w*.038*Math.sin(a*5);
      for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
        const x = (s-.5)*w;
        const z = t*h*Math.sin(tilt);
        pos.push(p.x+x*Math.cos(a)-z*Math.sin(a),y+h*((t-.51)*Math.cos(tilt)),p.z+x*Math.sin(a)+z*Math.cos(a));
        uv.push(u+s*.5,v+t*.5);
        const l = (t ? 1.14 : .3)*light;
        color.push(l,l*.98,l*.92);
      }
      indices.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  add(new T.MeshBasicMaterial({map:foliage(),vertexColors:true,alphaTest:.41,side:T.DoubleSide}),'Acacia leaf sprays');
}
