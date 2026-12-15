import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from '../safari/vendor/GLTFLoader.js';

// Keep private exports in memory. Never follow external references in a GLB.
export async function specimen(file,index,position){
 const bytes=await file.arrayBuffer(), view=new DataView(bytes);
 if(view.getUint32(0,true)!==0x46546c67 || view.getUint32(4,true)!==2)throw Error('Choose a GLB 2.0 file.');
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,view.getUint32(12,true))));
 if([...(doc.buffers||[]),...(doc.images||[])].some(x=>x.uri))throw Error('Embed all images and buffers in the GLB.');
 const manager=new T.LoadingManager().setURLModifier(url=>{
   if(!url.startsWith('blob:'))throw Error('External resource blocked.');
   return url;
 });
 const {scene,animations}=await new GLTFLoader(manager).parseAsync(bytes,'');
 const bounds=new T.Box3().setFromObject(scene,true),size=bounds.getSize(new T.Vector3());
 let textured=false,rigs=0;
 scene.traverse(o=>{
   if(!o.isMesh)return;
   if(o.isSkinnedMesh)rigs++;
   if([o.material].flat().some(m=>m.map))textured=true;
   o.castShadow=true;
 });
 if(!textured||!(size.y>0))throw Error('A model with a base color texture is required.');
 const root=new T.Group(),center=bounds.getCenter(new T.Vector3());
 root.position.copy(position);
 root.scale.setScalar([8,6.5,12][index]/Math.max(size.x,size.z));
 root.rotation.y=size.x>size.z?-2.83:-1.26;
 scene.position.sub(new T.Vector3(center.x,bounds.min.y,center.z));
 root.add(scene);
 const mixer=new T.AnimationMixer(scene);
 const idle=animations.find(a=>/idle|breathe|stand/i.test(a.name));
 if(idle)mixer.clipAction(idle).play();
 return {root,summary:rigs+' skinned meshes · '+doc.images.length+' embedded images · '+animations.length+' clips '+animations.map(a=>a.name).join(', '),
 animate(t){if(idle)mixer.setTime(t)}};
}
