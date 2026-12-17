import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

function face(){
  const parts=[];
  function add(g,color){
    const rgb=new T.Color(color),data=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<data.length;i+=3)rgb.toArray(data,i);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    parts.push(g);
  }
  function oval(color,x,y,z,w,h,d,yaw=0){
    add(new T.SphereGeometry(1,24,16).scale(w,h,d).rotateY(yaw).translate(x,y,z),color);
  }
  function hair(color,from,to,radius){
    const a=new T.Vector3(...from),b=new T.Vector3(...to);
    const length=b.distanceTo(a),mid=a.clone().lerp(b,.5);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize());
    add(new T.CylinderGeometry(.00025,radius,length,5).applyQuaternion(q).translate(...mid),color);
  }
  oval(0x241a18,0,.26,.806,.093,.039,.06);
  oval(0xb19378,0,.239,.79,.084,.034,.065);
  oval(0x211c1c,0,.337,.842,.075,.048,.048);
  for(const side of [-1,1]){
    const s=side;
    // The eyes sit on the curved cheeks, just forward of the ear roots.
    oval(0x987356,s*.133,.423,.665,.051,.05,.023,s*.88);
    oval(0x291e18,s*.141,.423,.673,.041,.038,.021,s*.88);
    oval(0x77472a,s*.15,.422,.682,.032,.032,.019,s*.88);
    oval(0x100e0d,s*.156,.423,.688,.025,.026,.017,s*.88);
    oval(0xfff6de,s*.167,.436,.699,.007,.007,.007);
    oval(0x926e50,s*.064,.297,.792,.074,.056,.075,s*.3);
    oval(0x090707,s*.037,.343,.882,.017,.012,.008,s*.45);
    oval(0x987154,s*.168,.503,.5,.049,.073,.028,s*.37);
    oval(0x462e26,s*.173,.503,.515,.039,.054,.021,s*.37);
    for(let i=0;i<7;i++){
      hair(i%2?0xd6b698:0xbca48c,[s*.088,.284+.006*i,.836-i*.005],
        [s*(.232+.026*Math.sin(i*4)),.22+.029*i,.794-i*.012],.0022);
    }
    for(let i=0;i<125;i++){
      const t=i/125,angle=i*2.4;
      const y=.314+.21*t,x=.168*Math.sqrt(1-((y-.365)/.2)**2);
      hair(i%3?0x554235:0x705841,[s*x*.84,y,.58+.022*Math.cos(angle)],
        [s*(x+.019+.013*Math.cos(angle)),y+.014*Math.sin(angle),.45+.044*Math.cos(angle)],.0021);
    }
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.52});
  const mesh=new T.Mesh(mergeGeometries(parts),material);
  mesh.name='Muzzle, whiskers and eyes';
  mesh.userData.privateMaterial=true;
  return mesh;
}

// The authored model has five primitives in one rest frame. Bind them to
// the same skeleton so dark features, toes and quills follow their owners.
export function porcupine(root){
  const meshes=[];
  root.traverse(o=>{if(o.isMesh)meshes.push(o);});
  const parent=meshes[0].parent;
  const features=face();
  parent.add(features);meshes.push(features);
  const bones=[];
  function joint(name,parent,y,z){
    const bone=new T.Bone();
    bone.name=name;
    bone.position.set(0,y,z);parent.add(bone);bones.push(bone);
    return bone;
  }
  const spine=joint('spine',parent,0,0);
  const neck=joint('neck',spine,.365,.32);
  const head=joint('head',neck,0,.15);
  const tail=joint('rattle',spine,.3,-.5);
  const crest=joint('crest',spine,.55,.23);
  // Compute inverse bind matrices from the resting pose before any motion.
  parent.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  const {smoothstep}=T.MathUtils;
  for(const mesh of meshes){
    const geo=mesh===features?mesh.geometry:mesh.geometry.clone();
    const pos=geo.attributes.position;
    const ids=new Uint16Array(4*pos.count),weights=new Float32Array(ids.length);
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i),z=pos.getZ(i),k=4*i;
      if(mesh===features||(z>.46&&y>.17&&y<.58)){
        ids[k]=2;weights[k]=1;
      }else if(z<-.47&&y<.44&&Math.abs(pos.getX(i))<.125){
        ids[k]=3;weights[k]=smoothstep(-z,.47,.623);weights[k+1]=1-weights[k];
      }else if(y>.57){
        ids[k]=4;weights[k]=smoothstep(y,.57,.89);weights[k+1]=1-weights[k];
      }else{
        const turn=smoothstep(z,.245,.46)*smoothstep(y,.13,.24);
        ids[k]=2;ids[k+1]=1;weights[k]=turn*smoothstep(z,.31,.46);
        weights[k+1]=turn-weights[k];weights[k+2]=1-turn;
      }
    }
    geo.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
    geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    const skin=new T.SkinnedMesh(geo,mesh.material);
    skin.name=mesh.name;skin.userData=mesh.userData;
    parent.add(skin);mesh.removeFromParent();skin.bind(skeleton,new T.Matrix4());
  }
  return {stride:0,period:1,heading:0,update(t){
    const sniff=Math.sin(t*1.35),alert=Math.max(0,Math.sin(t*.8-.6))**3;
    neck.rotation.x=.09+.105*sniff;
    head.rotation.x=.05*Math.sin(13*t)*Math.max(0,sniff);
    head.rotation.y=.24*Math.sin(t*1.16);
    crest.rotation.x=.14*alert;
    tail.rotation.y=alert*.26*Math.sin(34*t);
    tail.rotation.x=.06*Math.sin(t*1.7)-.18*alert;
  }};
}
