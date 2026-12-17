import * as T from '../vendor/three.module.min.js';
import {rattle} from './encounters.js';
import {eyes} from './eyes.js';
import {Hair,furMaterial,bindCoat,randomStream} from './groom.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const {sin,cos,abs,PI,pow}=Math;
const {smoothstep}=T.MathUtils;
const palette=hexes=>hexes.map(c=>new T.Color(c));
const black=new T.Color(0x1d1b18),ivory=new T.Color(0xe1d3ac);

function coat(geo){
  const hair=new Hair(),rand=randomStream(12671);
  const {position:p,normal:n}=geo.attributes;
  const base=new T.Color(0x382d25),salt=new T.Color(0x92765f);
  const tones=palette([0x151311,0x302a24,0x39332c,0x493d34,0x5c5142,0x807665,0xa49989]);
  const colors=new Float32Array(p.count*3),c=new T.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const cheek=smoothstep(z,.36,.6),mask=smoothstep(y,.19,.43);
    c.copy(base).lerp(salt,cheek*(1-mask)*.53).multiplyScalar(.65+.53*rand());
    c.toArray(colors,i*3);
    if(y<.07||z>.641||y>.38&&z<.08||z<-.51||n.getY(i)<-.45)continue;
    if(Math.hypot(abs(x)-.104,y-.389,z-.507)<.041)continue;
    const length=.013+.064*smoothstep(y,.09,.4)*(1-smoothstep(z,.33,.65));
    const hairs=z>.26&&y>.2?9:3;
    for(let k=0;k<hairs;k++){
      const len=length*(.57+rand()*.73)*(z>.475?.79:1);
      const shade=(.69+rand()*.94)*(y<.177?.63:1);
      const u=x+.007*(rand()-.5),v=y+.009*(rand()-.5),w=z+.011*(rand()-.5);
      const tint=tones[Math.floor(pow(rand(),1.8)*tones.length)];
      const fall=y>.402?.14:-.27;
      hair.strand(u,v,w,len*(n.getX(i)*.60+.15*(rand()-.5)),len*(fall+n.getY(i)*.36+.21*(rand()-.5)),
        -len*(.63+.37*rand()),.00046+len*.009,tint,shade,rand()*PI,i);
    }
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  return hair;
}

function bristles(){
  const hair=new Hair(),rand=randomStream(6302);
  const stem=palette([0x382d26,0x28241e,0x181715,0x4e463b,0x918475,0xb0a394]);
  // Each stiff quill has a broad ivory band, a charcoal shaft, a taper and
  // its own bend. The longer crest hairs sweep back over the quills.
  function shaft(x,y,z,dx,dy,dz,rad,bend,kind,shade){
    let ring;
    const a=rand()*PI;
    const band=.3+rand()*.22;
    const bands=kind===2?[0,.19,.7,.96,1]:kind===1?[0,.155,.305,.457,.605,.756,.88,1]:
      [0,band-.075,band,band+.236,band+.283,.834,.93,1];
    const count=kind===2?6:3;
    const feel=stem[Math.floor(rand()*stem.length)];
    for(let j=0;j<bands.length;j++){
      const t=bands[j],s=sin(PI*t);
      const color=kind===1?feel:kind===2?(j>1?ivory:black):
        j===2||j===3||j===bands.length-1?ivory:black;
      const r=kind===2?rad*(.68+.4*t):rad*(.14+.86*Math.sqrt(1-t));
      const first=hair.roots.length;
      for(let k=0;k<count;k++){
        const th=a+2*PI*k/count;
        const offset=r*cos(th),rise=r*sin(th);
        hair.vertex(x+t*dx+offset,y+t*dy+bend*s+rise,z+t*dz+.22*offset+rise*.36,
          color,shade*(.5+.5*smoothstep(t,0,.39))*(.86+.14*sin(th)),kind);
        if(j){
          const next=(k+1)%count;
          hair.faces.push(ring+k,ring+next,first+k,ring+next,first+next,first+k);
        }
      }
      ring=first;
    }
  }
  for(let i=0;i<1140;i++){
    const a=(rand()-.5)*3.5,q=rand(),r=.86+.12*rand();
    const z=.205-.645*q;
    const radius=(.213+.034*sin(PI*q))*r;
    const x=sin(a)*radius,y=.37+cos(a)*radius;
    const len=(.24+.26*q)*(.67+.46*rand());
    const side=sin(a)*(.04+.104*rand())+.045*(rand()-.5);
    const up=cos(a)*(.205+.145*rand())-.072-.17*q;
    shaft(x,y,z,side,up,-len,.003+rand()*.0048,.033+rand()*.041,0,.69+.51*rand());
  }
  for(let i=0;i<575;i++){
    const a=(rand()-.5)*2.7,z=.155+.27*rand();
    const x=.142*sin(a),y=.383+.146*cos(a);
    const tall=.188+.165*rand();
    shaft(x,y,z,sin(a)*(.058+.09*rand()),cos(a)*tall-.038,-.28-.36*rand(),
      .00117+.00136*rand(),.045+.061*rand(),1,.81+rand()*.63);
  }
  for(let i=0;i<76;i++){
    const a=i*2.4,r=.074*Math.sqrt((i+.5)/76);
    shaft(r*cos(a),.32+r*sin(a),-.612,cos(a)*r*.65,sin(a)*r*.88-.025,-.164-rand()*.067,
      .006+rand()*.004,.009,2,.68+.36*rand());
  }
  return hair;
}
function face(head){
  const parts=[],rand=randomStream(29983);
  function place(g,color,x,y,z,rx=0,ry=0,rz=0){
    const swatch=new T.Color(color),data=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<data.length;i+=3)swatch.toArray(data,i);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z);
    parts.push(g);
  }
  function oval(color,x,y,z,w,h,d,yaw=0,pitch=0){
    place(new T.SphereGeometry(1,18,12).scale(w,h,d),color,x,y,z,pitch,yaw);
  }
  oval(0x251e1b,0,.273,.673,.052,.027,.026,0,-.35);
  const line=new T.CatmullRomCurve3([[-.079,.241,.604],[-.051,.226,.645],[0,.222,.671],[.051,.226,.645],[.079,.241,.604]].map(v=>new T.Vector3(...v)));
  place(new T.TubeGeometry(line,30,.0028,5,false),0x19110e,0,0,0);
  for(const s of [-1,1]){
    // Shallow pinnae with a turned rim and an off-centre fold.
    const yaw=1.23*s;
    oval(0x45362b,s*.154,.427,.377,.048,.058,.019,yaw,.34);
    oval(0x2e211c,s*.166,.429,.382,.037,.043,.013,yaw,.34);
    const ear=new T.TorusGeometry(1,.096,7,32,1.53*PI);
    place(ear.scale(.036,.048,.042),0x796047,s*.168,.431,.384,.26,yaw,-.52);
    oval(0x473329,s*.176,.409,.375,.018,.011,.007,yaw,.25);
    // Almond-shaped lid, iris, dark cornea and reflected skylight.
    oval(0x553b29,s*.099,.385,.505,.032,.024,.023,s*.87);
    oval(0x100e0f,s*.024,.277,.696,.014,.007,.004,s*.42);
    // A mix of pale and charcoal vibrissae, tapering away from the lip.
    for(let i=0;i<17;i++){
      const t=i/17;
      const a=new T.Vector3(s*(.051+.025*t),.247+.044*rand(),.64-.052*t);
      const m=new T.Vector3(s*(.113+.03*t),a.y+.005+.055*(t-.5),a.z+.022*rand());
      const b=new T.Vector3(s*(.135+rand()*.082),a.y+.121*(t-.61),a.z-.065*t+.052*(rand()-.5));
      const curve=new T.QuadraticBezierCurve3(a,m,b);
      const geo=new T.TubeGeometry(curve,6,.00062,4,false);
      place(geo,rand()<.4?0xc5ac8b:0x4e4237,0,0,0);
    }
  }
  const mesh=new T.Mesh(mergeGeometries(parts),furMaterial(.52));
  mesh.name='Pinnae, eyes, nose and vibrissae';
  mesh.userData.privateMaterial=true;
  mesh.position.set(0,-.38,-.376);
  head.add(mesh);
}

function nails(skin){
  const parts=[];
  for(const s of [-1,1])for(const front of [true,false]){
    for(let i=0;i<4;i++){
      const q=i-1.5,x=s*(front?.14:.158)+q*(front?.023:.026);
      const z=(front?.239+s*.035+.076:-.307-s*.046+.095)-.009*q*q;
      parts.push(new T.ConeGeometry(.009,.042,8).rotateX(1.77).rotateY(.093*q).translate(x,.015,z+.041));
    }
  }
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({color:0x665849,roughness:.77}));
  mesh.userData.privateMaterial=true;
  mesh.name='Claws';
  skin.add(mesh);
}

function influences(geo,assign){
  const pos=geo.attributes.position;
  const ids=new Uint16Array(4*pos.count),weights=new Float32Array(ids.length);
  for(let i=0;i<pos.count;i++){
    const [a,t=1,b=0,u=1]=assign(i,pos.getX(i),pos.getY(i),pos.getZ(i));
    const j=4*i;
    ids[j]=a;ids[j+1]=b;
    weights[j]=t*u;weights[j+1]=(1-t)*u;weights[j+2]=1-u;
  }
  geo.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
  geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
}

// The continuous body, short coat and two lengths of defensive quills
// share a bind pose. Anchor the hair at the scalp while the crest rises.
export function porcupine(root){
  const source=root.getObjectByProperty('isMesh',true),parent=source.parent;
  const body=source.geometry.clone();
  const soft=coat(body);
  influences(body,(i,x,y,z)=>{
    if(z<-.48&&y<.45&&abs(x)<.127)return [3,smoothstep(-z,.48,.607)];
    const atNeck=smoothstep(z,.146,.387)*smoothstep(y,.104,.215);
    return [2,smoothstep(z,.236,.36),1,atNeck];
  });
  const skin=new T.SkinnedMesh(body,furMaterial());
  skin.userData.privateMaterial=true;
  skin.name='Cape porcupine';
  skin.frustumCulled=false;
  parent.add(skin);source.removeFromParent();
  const bones=[];
  function joint(name,parent,y,z){
    const b=new T.Bone();
    b.name=name;b.position.set(0,y,z);parent.add(b);bones.push(b);
    return b;
  }
  const spine=joint('spine',skin,0,0);
  const neck=joint('neck',spine,.38,.211);
  const head=joint('head',neck,0,.165);
  const tail=joint('rattle',spine,.32,-.537);
  const crest=joint('crest',spine,.469,.192);
  const mantle=joint('mantle',spine,.398,-.14);
  skin.bind(new T.Skeleton(bones));
  face(head);nails(skin);
  const blink=eyes('cape-porcupine',head,1,new T.Vector3(0,.38,.376));
  bindCoat(skin,soft,'Short guard hairs');

  const spines=bristles(),geo=spines.geometry();
  influences(geo,(i,x,y,z)=>{
    const kind=spines.roots[i];
    if(kind===2)return [3];
    if(kind===1)return [4,smoothstep(.383-z+.32*(y-.55),.07,.47),2];
    return [5,smoothstep(Math.hypot(x,y-.36)+.11*(-z-.16),.185,.348)];
  });
  const quills=new T.SkinnedMesh(geo,furMaterial(.75));
  quills.userData.privateMaterial=true;
  quills.userData.strands=true;
  quills.name='Banded quills and hollow tail rattles';
  quills.frustumCulled=false;
  quills.bind(skin.skeleton,skin.bindMatrix);
  parent.add(quills);
  return {stride:0,period:1,heading:0,update(t,walk=0,s=-1,day='sunrise'){
    const sniff=sin(t*(day==='sunset'?1.77:1.35)),timed=s>=0&&s<8.8;
    const alert=timed?rattle(s):pow(Math.max(0,sin(t*.8-.6)),3);
    const shake=sin(35*(timed?s:t))*alert;
    neck.rotation.x=.092+.105*sniff-.13*alert;
    head.rotation.x=.034*sin(13*t)*Math.max(0,sniff);
    head.rotation.y=.18*sin(t*1.16);
    blink(t);
    crest.rotation.x=.27*alert+.016*sin(2*t);
    mantle.rotation.x=.19*alert;
    mantle.rotation.y=.018*shake;
    tail.rotation.y=(timed?.57:.26)*shake;
    tail.rotation.x=.06*sin(t*1.7)+.36*alert;
  }};
}
