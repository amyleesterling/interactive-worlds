import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {loadModel} from './cats.js?v=paws1';
import {media} from './media.js';

const {sin,cos}=Math;
const {smoothstep,lerp}=T.MathUtils;
export const rock={x:1.46,z:-4.99,h:.53};
export const fork={z:-5.47,base:-.39,top:-1.73,h:.86};
const V=T.Vector3;

export async function hideLand(scene,landscape){
 const group=new T.Group();
 scene.add(group);
 const stone=await loadModel('kopje');
 const boulder=stone.getObjectByProperty('isMesh',true);
 const geo=boulder.geometry;
 geo.center();
 geo.computeBoundingBox();
 const size=geo.boundingBox.getSize(new V());
 const pos=geo.attributes.position;
 // Retain the scanned surface around the edges. Form a low shelf large
 // enough for four paws to land at a known height.
 for(let i=0;i<pos.count;i++){
   const x=pos.getZ(i)/size.z*2.05, z=-pos.getX(i)/size.x*1.55;
   const u=pos.getY(i)/size.y+.5;
   const shelf=(1-smoothstep(Math.hypot(x,z*1.31),.54,.94))*smoothstep(u,.42,.66);
   pos.setXYZ(i,x,lerp(u*.69-.16,rock.h+(u-1)*.015,shelf),z);
 }
 geo.computeVertexNormals(); geo.computeBoundingSphere();
 boulder.receiveShadow=boulder.castShadow=true;
 boulder.material.color.setHex(0xc39d7b);
 for(const [x,y,z,s,a] of [[rock.x,0,rock.z,1,0],[2.31,-.025,-4.5,.49,.2],[2.81,0,-5.11,.85,.83],
   [-2.46,0,-5.15,.64,1.2],[-2.26,-.04,-4.57,.4,-.81],[.92,-.065,-4.32,.26,.5]]){
   const m=boulder.clone();m.position.set(x,y,z);m.scale.setScalar(s);m.rotation.y=a;group.add(m);
 }
 const maps=['diff','nor_gl'].map(name=>{
   const texture=new T.TextureLoader().load(media('hide/bark_'+name+'.webp').href);
   texture.wrapS=texture.wrapT=T.RepeatWrapping;
   return texture;
 });
 maps[0].colorSpace=T.SRGBColorSpace;
 const twigs=[],leaves=[];
 const material=new T.MeshStandardMaterial({map:maps[0],normalMap:maps[1],roughness:.88,color:0xd6b999});
 function limb(points,start,end){
   const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
   const tube=new T.TubeGeometry(path,14,1,10,false);
   const {position,uv}=tube.attributes;
   for(let i=0;i<position.count;i++){
     const u=uv.getX(i), v=uv.getY(i);
     const center=path.getPointAt(u);
     const r=lerp(start,end,u)*(1+.035*sin(v*25.13+u*9));
     const p=new V().fromBufferAttribute(position,i).sub(center).multiplyScalar(r).add(center);
     position.setXYZ(i,...p.toArray());uv.setXY(i,v,u*path.getLength()/(6*start));
   }
   tube.computeVertexNormals();
   twigs.push(tube);
 }
 const z=fork.z;
 limb([[-2.09,-.22,z],[-2.07,.61,z],[-2.14,1.22,z],[-2.39,1.83,z-.13],[-2.27,2.42,z-.25]],.273,.132);
 limb([[-2.16,.71,z],[-1.77,.616,z],[-1.45,.56,z],[-1.21,.41,z],[-.4,-.2,z]],.206,.184);
 // A second fork supports both forepaws as the cub pivots on the limb.
 limb([[-1.91,.57,z],[-1.56,.584,z+.124],[-1.25,.435,z+.16],[-.92,.1,z+.22]],.17,.125);
 for(let j=0;j<6;j++){
   const a=j*2.4;
   limb([[-2.08,.51,z],[-2.1+.21*cos(a),.12,z+.21*sin(a)],[-2.1+.65*cos(a),-.08,z+.65*sin(a)]],.124,.04);
   const point=[-2.27+1.23*cos(a),2.66+.37*sin(2*a),z-.26+1.31*sin(a)];
   limb([[-2.36,1.83,z-.13],[-2.27+.65*cos(a),2.06,z+.47*sin(a)],point],.109,.04);
   for(let k=-1;k<=1;k++){
     const tip=[point[0]+.71*cos(a+k),point[1]+.38,point[2]+.68*sin(a+k)];
     limb([point,[point[0]+.28*cos(a+k),point[1]+.27,point[2]+.29*sin(a+k)],tip],.042,.014);
     for(let i=0;i<4;i++){
       const card=new T.PlaneGeometry(1.73,.83);
       card.rotateX(.6*i);card.rotateY(a+i*2.4);
       const uv=card.attributes.uv;
       for(let n=0;n<4;n++)uv.setXY(n,(uv.getX(n)+i%2)*.5,(uv.getY(n)+(i>>1))*.5);
       card.translate(...tip);leaves.push(card);
     }
   }
 }
 const tree=new T.Mesh(mergeGeometries(twigs),material);
 tree.castShadow=tree.receiveShadow=true;
 group.add(tree);
 const foliage=landscape.getObjectByName('Acacia leaf sprays').material.clone();
 foliage.vertexColors=false;
 group.add(new T.Mesh(mergeGeometries(leaves),foliage));
}
