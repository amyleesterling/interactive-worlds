import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
const {sin,cos,PI}=Math;
const {smoothstep,lerp}=T.MathUtils;

// Split only the triangles crossing the dark lip line on the lion. The
// paired edges share the rest position, UVs and normals but hinge apart.
export function splitLips(geo,xyz){
  const edge=new Map(),bottom=new Set(),extra=[],triangles=[],edges=[];
  const height=([x,y,z])=>y-.663-.09*(z-.71);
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
    [0,1,0x1b100d],[0,.94,0x32221f],[0,.79,0x3b1514],[0,.34,0x1c070c],
    [.5,.26,0x10060a],[1,.34,0x2b1013],[1,.76,0x532020],[1,.94,0x321918],[1,1,0x1f1412]
  ];
  for(const pair of lip.edges){
    for(const i of pair){
      const [x,y,z]=xyz[i];
      for(const [down,width,color] of path){
        const d=down*lip(i);
        const px=.004+(x-.108)*width,py=(y-.664)*width,pz=(z-.679)*width;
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
  for(const s of [-1,1]){
    // Curved canines are broader at the root. The incisors sit on a
    // shallow arc set closer to the lip.
    const tooth=new T.CylinderGeometry(.001,.0078,1,12,7);
    const p=tooth.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=p.getY(i)+.5;
      p.setXYZ(i,s*(.029-.003*t)+p.getX(i),sign*(t*(lower?.018:.033)-.003),
        .07-.006*t*t+.003*t+p.getZ(i));
    }
    tooth.computeVertexNormals();teeth.push(tooth);
    for(let n=0;n<3;n++){
      const x=s*(.0035+.0065*n),z=.0804-.002*n;
      teeth.push(new T.SphereGeometry(1,10,7).scale(.0031,.0031+.0004*n,.003).translate(x,0,z-.005));
    }
  }
  return solid(parent,mergeGeometries(teeth),0xdbbf94,.006,.002,0);
}

export function lionMouth(head,jaw,H,lip,xyz){
  const upper=new T.Group(),lower=new T.Group();
  for(const g of [upper,lower])g.scale.setScalar(H);
  head.add(upper);jaw.add(lower);
  upper.position.copy(jaw.position);
  const open=lionThroat(upper,lip,xyz);
  const top=row(upper,false),bottom=row(lower,true);
  const tongue=ellipse(lower,0x9e5653,.005,.004,.051,.025,.008,.034);
  const p=tongue.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    p.setY(i,y-.27*Math.exp(-x*x*72)+.18*z*z);
  }
  tongue.geometry.computeVertexNormals();
  return amount=>{
    upper.visible=lower.visible=amount>.002;
    jaw.rotation.x=amount*.768;
    if(!upper.visible)return;
    open(jaw.rotation.x);
    top.scale.y=bottom.scale.y=smoothstep(amount,.05,.61);
    tongue.visible=amount>.15;
    tongue.scale.y=.009*smoothstep(amount,.15,.52);
    tongue.position.z=.046+.004*amount;
    tongue.rotation.x=-.098*amount;
  };
}
