import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const {cos,sin,atan2}=Math;
const {clamp,lerp,smoothstep}=T.MathUtils;

// Measured centres of cross-sections through the trunk, in standing heights.
// At the last bend the tip points back toward the feet, so height alone
// cannot tell which part of the trunk owns a vertex.
const path=[
  [.481,.652],[.489,.607],[.493,.563],[.495,.519],[.491,.473],[.486,.429],
  [.481,.386],[.476,.343],[.466,.3],[.448,.26],[.420,.227],[.386,.216],[.36,.217]
];
const segments=path.slice(0,-1).map(([z,y],i)=>{
  const dz=path[i+1][0]-z,dy=path[i+1][1]-y;
  return {z,y,dz,dy,lengthSq:dz*dz+dy*dy,rest:atan2(dz,-dy)};
});

export function trunkChain(head,joint){
  const bones=[];
  for(const {z,y} of segments)bones.push(joint('trunk '+(bones.length+1),bones.at(-1)||head,z,y));
  return bones;
}

export function bindTrunk(i,x,y,z,bones,head,weight,ids){
  let s=0,nearest=Infinity;
  for(let n=0;n<segments.length;n++){
    const a=segments[n],u=z-a.z,v=y-a.y;
    const t=clamp((u*a.dz+v*a.dy)/a.lengthSq,0,1);
    const distance=(u-t*a.dz)**2+(v-t*a.dy)**2;
    if(distance<nearest){s=n+t;nearest=distance;}
  }
  const j=Math.floor(s+.5);
  const amount=(1-smoothstep(Math.abs(x),.052,.076))*
    (y<.4?1:smoothstep(z,.388,.453))*(1-smoothstep(y,.654,.702));
  // Blend linearly about each pivot to maintain a round cross-section.
  weight(i,bones[Math.min(j,bones.length-1)],s+.5-j,bones[j-1]||head,amount);
  ids[4*i+2]=head.slot;
}

const down=[.044,.058,.076,.09,.112,.133,.155,.168,.159,.145,.14,.14];
const up=[.025,.19,.39,.71,1.02,1.39,1.81,2.23,2.74,3.27,3.83,4.34];

export function trunkPose(bones,reach,lift,t){
  let previous=0;
  for(let i=0;i<bones.length;i++){
    const bone=bones[i],angle=segments[i].rest-lerp(down[i],up[i],lift);
    bone.rotation.x=lerp(bone.rotation.x,angle-previous,reach);
    bone.rotation.z=lerp(bone.rotation.z,lift*.012*sin(2*t-i*.32),reach);
    previous=angle;
  }
}

function add(parent,g,mat){
  const mesh=new T.Mesh(g,mat);
  mesh.userData.privateMaterial=true;
  mesh.castShadow=true;
  parent.add(mesh);
  return mesh;
}

// Two opposed tapered lips flex at the end of the last joint.
function fingertips(tip,H){
  const fingers=[];
  for(const sign of [-1,1]){
    const g=new T.CylinderGeometry(.0036,.0134,1,14,8);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getY(i)+.5;
      p.setXYZ(i,p.getX(i)*1.03,p.getZ(i)*.65+sign*(.009+.005*sin(u*Math.PI)-.002*u),-.043*u);
    }
    g.computeVertexNormals();
    const lip=add(tip,g,new T.MeshStandardMaterial({color:0x655e56,roughness:.87,side:T.DoubleSide}));
    lip.position.set(-.001,-.001,-.001).multiplyScalar(H);
    lip.scale.setScalar(H);
    fingers.push(lip);
  }
  return grip=>{
    for(const [n,lip] of fingers.entries())lip.rotation.x=(n?1:-1)*(.261-.365*grip);
  };
}

function twig(skin){
  const parts=[];
  function part(g,color){
    const c=new T.Color(color),n=g.attributes.position.count,v=new Float32Array(3*n);
    for(let i=0;i<n;i++)c.toArray(v,i*3);
    g.setAttribute('color',new T.BufferAttribute(v,3));parts.push(g);
  }
  const branch=new T.CatmullRomCurve3([
    [-.17,-.072,.074],[-.118,-.057,.037],[-.06,-.027,.014],[0,0,0],[.067,.013,.016],[.15,.023,.037]
  ].map(row=>new T.Vector3(...row)));
  part(new T.TubeGeometry(branch,17,.0048,7,false),0x70502b);
  // Petioles meet the main branch. Each leaf folds down both sides of its
  // midrib, so changing the viewing angle exposes a different silhouette.
  for(let i=0;i<8;i++){
    if(i===4)continue;
    const start=branch.getPoint((i+.2)/8);
    const side=i%2?1:-1;
    const end=start.clone().add(new T.Vector3((i-4)*.012,.032+.026*sin(i*4),.061));
    const stalk=new T.LineCurve3(start,end);
    part(new T.TubeGeometry(stalk,2,.0021,5),0x6a6927);
    for(let k=0;k<3;k++){
      const base=stalk.getPoint(k===2?1:.63);
      const g=new T.PlaneGeometry(1,1,2,8);
      const p=g.attributes.position;
      for(let n=0;n<p.count;n++){
        const t=p.getY(n)+.5,r=p.getX(n);
        p.setXYZ(n,r*.036*Math.pow(sin(Math.PI*t),.75),.009*sin(Math.PI*t)-.012*Math.abs(r),.057*t);
      }
      g.rotateZ(.71*side+.33*k).rotateX(.13+.49*cos(i*3+k)).rotateY((k===2?0:k?1:-1)+.42*side);
      g.translate(base.x,base.y,base.z);g.computeVertexNormals();
      part(g,[0x849d40,0x576f2d,0x99af4a][(i+k)%3]);
    }
  }
  return add(skin,mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide}));
}

export function elephantSprig(skin,tip,H){
  const sprig=twig(skin),grasp=fingertips(tip,H);
  const grab=new T.Vector3(-.001,-.001,-.039).multiplyScalar(H);
  const anchor=new T.Vector3(),pos=new T.Vector3(),inverse=new T.Matrix4();
  let anchored=false;
  return (s,t)=>{
    const grip=smoothstep(s,3.65,4.06)*(1-smoothstep(s,8.42,8.76));
    grasp(grip);
    sprig.visible=s>1.1&&s<9.91;
    if(!sprig.visible){anchored=false;return;}
    tip.updateWorldMatrix(true,false);
    inverse.copy(skin.matrixWorld).invert();
    pos.copy(grab).applyMatrix4(tip.matrixWorld).applyMatrix4(inverse);
    if(!anchored||s<1.45){
      anchor.copy(pos);anchored=true;
    }
    const scale=smoothstep(s,1.1,1.46)*(1-smoothstep(s,9.32,9.91));
    sprig.position.copy(anchor).lerp(pos,grip);
    sprig.scale.setScalar(H*scale);
    sprig.rotation.set(-.045-.18*grip,.31+.19*grip*sin(t*2.3),.06+.116*grip*cos(t*2.8));
  };
}
