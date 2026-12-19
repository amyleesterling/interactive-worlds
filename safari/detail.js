import * as T from '../vendor/three.module.min.js';
import {localModels} from './roster.js';
import {media} from './media.js';

// Cubic Hermite midpoints follow the tangent planes at both ends of an
// edge. Keep UV splits, and pin edges with split normals to avoid cracks.
function refine(source){
  const index=source.index.array, attrs=source.attributes;
  const count=attrs.position.count, max=count+index.length;
  const data={},edges=new Map(),seams=new Uint8Array(count),points=new Map();
  for(const [name,a] of Object.entries(attrs)){
    data[name]=new a.array.constructor(max*a.itemSize);
    data[name].set(a.array);
  }
  const {position:p,normal:n,skinIndex:j,skinWeight:w}=data;
  for(let i=0;i<count;i++){
    const key=p[3*i]+','+p[3*i+1]+','+p[3*i+2];
    const other=points.get(key);
    if(other!==undefined)seams[i]=seams[other]=1;
    else points.set(key,i);
  }
  const influences=new Map(),normal=new T.Vector3(),delta=new T.Vector3();
  let end=count;
  function midpoint(a,b){
    const key=Math.min(a,b)*count+Math.max(a,b);
    if(edges.has(key))return edges.get(key);
    const i=end++;
    edges.set(key,i);
    for(const name in data){
      if(name==='skinIndex'||name==='skinWeight')continue;
      const array=data[name],size=attrs[name].itemSize;
      for(let k=0;k<size;k++)array[i*size+k]=(array[a*size+k]+array[b*size+k])*.5;
    }
    normal.fromArray(n,i*3).normalize().toArray(n,i*3);
    if(!(seams[a]&&seams[b])){
      delta.set(p[b*3]-p[a*3],p[b*3+1]-p[a*3+1],p[b*3+2]-p[a*3+2]);
      const u=delta.dot(normal.fromArray(n,a*3)),v=delta.dot(normal.fromArray(n,b*3));
      if(Math.abs(u)+Math.abs(v)<delta.length()*1.25){
        for(let k=0;k<3;k++)p[i*3+k]+=(v*n[b*3+k]-u*n[a*3+k])*.125;
      }
    }
    influences.clear();
    for(const x of [a,b])for(let k=x*4;k<x*4+4;k++){
      if(w[k])influences.set(j[k],(influences.get(j[k])||0)+w[k]);
    }
    const top=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=top.reduce((s,p)=>s+p[1],0);
    top.forEach(([slot,value],k)=>{j[4*i+k]=slot;w[4*i+k]=value/sum;});
    return i;
  }
  const indices=new Uint32Array(index.length*4);
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
    indices.set([a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca],4*i);
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(new T.BufferAttribute(indices,1));
  for(const [name,array] of Object.entries(data)){
    const {itemSize,normalized}=attrs[name];
    geo.setAttribute(name,new T.BufferAttribute(array.slice(0,end*itemSize),itemSize,normalized));
  }
  return geo;
}

// Only the current encounter owns a detailed mesh. Never modify the herd's
// shared texture, or retain full-resolution maps at previous stops.
export function encounterDetail(root,id){
  const skins=[];
  root.traverse(o=>{if(o.isSkinnedMesh&&!o.userData.strands)skins.push(o);});
  let active=false,version=0,hi;
  const base=skins.map(o=>[o.geometry,o.material]);
  return async (on,textures=true)=>{
    if(on===active)return;
    active=on;
    const turn=++version;
    if(!on){
      skins.forEach((o,i)=>{
        if(o.geometry!==base[i][0])o.geometry.dispose();
        if(o.material!==base[i][1])o.material.dispose();
        [o.geometry,o.material]=base[i];
      });
      hi?.dispose();hi=null;
      return;
    }
    for(const o of skins){
      const source=o.geometry;
      const first=refine(source);
      o.geometry=source.index.count<15000 && id!=='cape-porcupine'?refine(first):first;
      if(o.geometry!==first)first.dispose();
    }
    if(!textures||id==='zebra'||localModels.has(id))return;
    try{
      const map=await new T.TextureLoader().loadAsync(media('detail/'+id+'.webp').href);
      if(version!==turn){map.dispose();return;}
      map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      hi=map;
      const o=skins[0];
      o.material=o.material.clone();
      o.material.map=map;
    }catch{ /* Embedded albedo stays visible offline. */ }
  };
}
