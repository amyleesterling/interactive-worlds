import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
const {sin,cos,PI}=Math;
const {smoothstep,lerp}=T.MathUtils;

// Split only the triangles crossing the dark lip line on the lion. The
// paired edges share the rest position, UVs and normals but hinge apart.
export function splitLips(geo,xyz){
  const edge=new Map(),bottom=new Set(),extra=[],triangles=[],edges=[];
  // The muzzle turns to the left. Its dark lip follows the two whisker
  // pads and rises under the nose. Use that arc for both sides of the cut.
  const height=([x,y,z])=>{
    const d=Math.abs(x-.124-.31*(z-.751));
    const arch=Math.max(0,1-d/.052)*smoothstep(z,.708,.762);
    return y-.663-.088*(z-.71)-.026*arch;
  };
  const weights=xyz.map(height);
  const intersection=(a,b,lower)=>{
    const key=Math.min(a,b)+'/'+Math.max(a,b)+'/'+lower;
    if(edge.has(key))return edge.get(key);
    const f=weights[a]/(weights[a]-weights[b]),i=xyz.length;
    xyz.push(xyz[a].map((v,k)=>lerp(v,xyz[b][k],f)));
    extra.push({a,b,f});
    if(lower)bottom.add(i);
    edge.set(key,i);
    return i;
  };
  const index=geo.index.array;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(![a,b,c].some(j=>xyz[j][2]>.666&&xyz[j][0]>.01)||
      (weights[a]<0)===(weights[b]<0)&&(weights[b]<0)===(weights[c]<0)){
      triangles.push(a,b,c);continue;
    }
    const corners=[a,b,c];
    for(const lower of [false,true]){
      const poly=[];
      for(let n=0;n<3;n++){
        const j=corners[n],k=corners[(n+1)%3];
        if((weights[j]<0)===lower)poly.push(j);
        if((weights[j]<0)!==(weights[k]<0))poly.push(intersection(j,k,lower));
      }
      if(lower){
        const pair=poly.filter(i=>bottom.has(i));
        if(pair.every(i=>xyz[i][0]>.045&&xyz[i][2]>.672))edges.push(pair);
      }
      for(let n=2;n<poly.length;n++)triangles.push(poly[0],poly[n-1],poly[n]);
    }
  }
  for(const [name,attr] of Object.entries(geo.attributes)){
    const size=attr.itemSize,src=attr.array,dst=new src.constructor(xyz.length*size);
    dst.set(src);
    let j=src.length;
    for(const {a,b,f} of extra)for(let k=0;k<size;k++)dst[j++]=lerp(src[a*size+k],src[b*size+k],f);
    geo.setAttribute(name,new T.BufferAttribute(dst,size,attr.normalized));
  }
  geo.setIndex(triangles);
  const weight=i=>{
    const [x,y,z]=xyz[i];
    if(!(bottom.has(i)||weights[i]<0))return 0;
    return smoothstep(z,.682,.717)*smoothstep(x,.04,.061)*smoothstep(y,.592,.628);
  };
  weight.edges=edges;
  return weight;
}

function solid(parent,geometry,color,x,y,z){
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.79,side:T.DoubleSide}));
  mesh.position.set(x,y,z);
  mesh.userData.privateMaterial=true;
  parent.add(mesh);
  return mesh;
}
function ellipse(parent,color,x,y,z,w,h,d){
  const mesh=solid(parent,new T.SphereGeometry(1,18,12),color,x,y,z);
  mesh.scale.set(w,h,d);return mesh;
}
function lionThroat(upper,lip,xyz){
  // Follow the actual split edge through the jaw's weighted rotation.
  // Folding the rim inwards leaves a continuous palate even mid-yawn.
  const verts=[],colors=[],indices=[];
  const path=[
    [0,1,0x1b100d],[0,.966,0x2f211f],[0,.92,0x4e2622],[0,.82,0x381916],
    [0,.56,0x270e0f],[.14,.33,0x1c070c],[.5,.26,0x10060a],[.85,.34,0x2b1013],
    [1,.62,0x482025],[1,.83,0x673332],[1,.93,0x372120],[1,1,0x171011]
  ];
  for(const pair of lip.edges){
    for(const i of pair){
      const [x,y,z]=xyz[i];
      for(const [down,width,color] of path){
        const d=down*lip(i);
        const px=.004+(x-.108)*width,pz=(z-.679)*width;
        const fold=down<.5?-1:1;
        const py=(y-.664)*Math.pow(width,2.3)+fold*.0055*Math.sin(width*PI)*smoothstep(z,.684,.749);
        verts.push([px,py,pz,d]);
        new T.Color(color).toArray(colors,colors.length);
      }
    }
    const k=path.length,start=verts.length-2*k;
    for(let i=start;i<start+k-1;i++)indices.push(i,i+1,i+k,i+1,i+k+1,i+k);
  }
  const geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(verts.length*3),3);
  pos.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  const inside=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  inside.frustumCulled=false;
  inside.userData.privateMaterial=true;
  upper.add(inside);
  return angle=>{
    const co=cos(angle)-1,si=sin(angle);
    for(let i=0;i<verts.length;i++){
      const [x,y,z,d]=verts[i];
      pos.setXYZ(i,x,y+d*(co*y-si*z),z+d*(si*y+co*z));
    }
    pos.needsUpdate=true;
  };
}

function row(parent,lower){
  const teeth=[],sign=lower?1:-1;
  const shade=new T.Color();
  function enamel(g,tooth){
    const p=g.attributes.position,rgb=[];
    for(let i=0;i<p.count;i++){
      const u=tooth?Math.max(0,(sign*p.getY(i)+.003)/(lower?.02:.032)):.35;
      shade.set(0xe1c79d).multiplyScalar((.28+.61*smoothstep(u,0,.76))*(1+.08*sin(i*14)));
      shade.toArray(rgb,3*i);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));teeth.push(g);
  }
  for(const s of [-1,1]){
    // Curved canines are broader at the root. The incisors sit on a
    // shallow arc set closer to the lip.
    const tooth=new T.CylinderGeometry(1,1,1,18,14);
    const p=tooth.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=p.getY(i)+.5;
      const radius=(lower?.0069:.0088)*Math.pow(Math.max(0,1-t*t),.7)+.00036;
      p.setXYZ(i,s*(.0294-.002*t*t)+p.getX(i)*radius+.004,
        sign*(t*(lower?.019:.033)-.003)+.0015*s,
        .072-.011*t*t+.007*t+p.getZ(i)*radius*1.18-s*.005);
    }
    tooth.computeVertexNormals();enamel(tooth,true);
    for(let n=0;n<3;n++){
      const x=s*(.0034+.0068*n)+.007,z=.084-.002*n-.0027*s;
      enamel(new T.SphereGeometry(1,12,8).scale(.0033,.0042+.00061*n,.0036)
        .translate(x,.0045-.0016*n,z-.007),false);
    }
  }
  const mesh=solid(parent,mergeGeometries(teeth),0xffffff,.006,.008,0);
  mesh.material.vertexColors=true;mesh.material.roughness=.43;
  return mesh;
}

export function lionMouth(head,jaw,H,lip,xyz){
  const upper=new T.Group(),lower=new T.Group();
  for(const g of [upper,lower])g.scale.setScalar(H);
  head.add(upper);jaw.add(lower);
  upper.position.copy(jaw.position);
  const open=lionThroat(upper,lip,xyz);
  const top=row(upper,false),bottom=row(lower,true);
  const tongue=ellipse(lower,0x884643,.009,.011,.049,.026,.008,.031);
  const p=tongue.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    p.setY(i,y-.35*Math.exp(-x*x*72)+.11*z*z-.06*sin(3*x));
    p.setX(i,x+.18*z);
  }
  tongue.geometry.computeVertexNormals();
  tongue.material.roughness=.51;
  return amount=>{
    upper.visible=lower.visible=amount>.002;
    jaw.rotation.x=amount*.784;
    if(!upper.visible)return;
    open(jaw.rotation.x);
    top.scale.y=bottom.scale.y=smoothstep(amount,.09,.64);
    top.position.y=bottom.position.y=.003+.005*smoothstep(amount,.005,.24);
    tongue.visible=amount>.15;
    tongue.scale.y=.009*smoothstep(amount,.15,.52);
    tongue.position.z=.041+.004*amount;
    tongue.rotation.x=-.098*amount;
  };
}
