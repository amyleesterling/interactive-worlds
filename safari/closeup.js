import * as T from '../vendor/three.module.min.js';
import {skyLight} from './daylight.js';
import {eye} from './habitat.js';
import {localModels} from './roster.js';

// Sample the front and back pads in the bind pose, then project those
// same points through the current skeleton. Lifted feet cast less occlusion.
function pawsFor(model){
  if(!localModels.has(model.id))return null;
  const skin=model.display.getObjectByProperty('isSkinnedMesh',true);
  const g=skin.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  const {min,max}=g.boundingBox,height=max.y-min.y,p=g.attributes.position;
  const feet=Array.from({length:4},()=>[]);
  for(let i=0;i<p.count;i++){
    if(p.getY(i)>min.y+.025*height)continue;
    const z=(p.getZ(i)-(max.z+min.z)*.5)/height;
    if(model.id==='bat-eared-fox'&&z<-.55)continue; // low tail brush
    const front=z>(model.id==='thomsons-gazelle'?-.12:
      model.id==='banded-mongoose'||model.id==='vervet-monkey'?.39:0);
    const mid=model.id==='bat-eared-fox'&&front?-.039:0;
    const left=p.getX(i)>(max.x+min.x)*.5+mid*height;
    feet[(front?0:2)+(left?1:0)].push(i);
  }
  const samples=feet.map(ids=>ids.filter((_,i)=>i%Math.max(1,Math.floor(ids.length/28))===0));
  const point=new T.Vector3(),center=new T.Vector3(),matrix=new T.Matrix4();
  return (plane,spots)=>{
    skin.updateWorldMatrix(true,false);
    skin.updateMatrixWorld(true);
    plane.updateWorldMatrix(true,false);
    matrix.copy(plane.matrixWorld).invert().multiply(skin.matrixWorld);
    const scale=model.height*model.parent.scale.y;
    for(let n=0;n<4;n++){
      const ids=samples[n];
      if(!ids.length)continue;
      center.set(0,0,0);
      for(const index of ids)center.add(skin.getVertexPosition(index,point));
      center.divideScalar(ids.length).applyMatrix4(matrix);
      const size=model.id==='african-elephant'?.104:model.id==='cape-porcupine'?.12:
        model.id==='thomsons-gazelle'?.032:model.id==='bat-eared-fox'?.049:
        model.id==='banded-mongoose'||model.id==='vervet-monkey'?.104:.074;
      const opacity=1-T.MathUtils.smoothstep(center.y/scale,.017,.109);
      spots[n].set(center.x,center.z,size*scale,opacity);
    }
  };
}

// Reuse the sky plate, sun direction and sand from the drive. The horizon
// is out of focus while the foreground keeps its depth and shadows.
export function closeup(scene,park){
  const {plate,day,soil}=park.surfaces;
  const group=new T.Group();
  const dome=new T.Mesh(new T.SphereGeometry(55,72,32),new T.ShaderMaterial({
    depthWrite:false,side:T.BackSide,
    uniforms:{plate,day},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${skyLight}
      varying vec3 ray;
      uniform sampler2D plate;
      void main(){
        vec3 d=normalize(ray);
        float bearing=atan(d.x,-d.z);
        float pitch=asin(d.y)-.136;
        vec2 p=vec2(.58+sin(bearing)*.41,clamp(.318+pitch*.57,.094,.94));
        float defocus=3.3+.8*smoothstep(-.22,.13,pitch);
        vec3 distant=textureLod(plate,p,defocus).rgb;
        vec3 rgb=skyAt(distant,vec3(d.x,pitch,d.z));
        float edge=smoothstep(.27,.86,length(vec2(d.x,pitch)));
        rgb=mix(rgb,vec3(.035,.057,.064),.18+.37*edge);
        rgb*=.87-.29*edge;
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.renderOrder=-6;
  dome.position.y=eye;
  const g=new T.PlaneGeometry(12,12);
  g.rotateX(-Math.PI/2);
  const blend={value:0},offset={value:new T.Vector2()};
  const footprints={value:Array.from({length:4},()=>new T.Vector4(0,0,1,0))};
  const soilPatch=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{day,soil,blend,offset,footprints},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform sampler2D soil;
      uniform vec2 day;
      uniform float blend;
      uniform vec2 offset;
      uniform vec4 footprints[4];
      void main(){
        float radius=length(p*vec2(.65,1.));
        float a=(1.-smoothstep(.78,2.1,radius))*blend;
        float lod=smoothstep(.19,1.15,abs(p.y))*3.5;
        vec3 grains=texture2D(soil,(p+offset)*.47,lod).rgb;
        vec3 shade=vec3(.88,.64,.45)+day.x*vec3(.32,.36,.27)-day.y*vec3(.07,.23,.24);
        float contact=1.;
        for(int i=0;i<4;i++){
          vec4 foot=footprints[i];
          vec2 r=(p-foot.xy)/foot.z;
          float distance2=dot(r,r);
          float weight=foot.w*(.62*exp(-1.8*distance2)+.36*exp(-.32*distance2));
          contact*=1.-weight;
        }
        gl_FragColor=vec4((grains*.71+vec3(.046,.034,.019))*shade*contact,a);
        #include <colorspace_fragment>
      }`
  }));
  const shadow=new T.Mesh(g,new T.ShadowMaterial({color:0x281303,opacity:.42,depthWrite:false}));
  shadow.receiveShadow=true;
  soilPatch.renderOrder=-1;shadow.renderOrder=1;
  group.add(dome,soilPatch,shadow);
  scene.add(group);
  group.visible=false;
  let current,print;
  return (model,focused,roll)=>{
    group.visible=focused&&!!model;
    if(!group.visible){current=print=null;return;}
    if(current!==model){
      current=model;print=pawsFor(model);
      for(const f of footprints.value)f.set(0,0,1,0);
    }
    const {height,parent,pool,id}=model;
    const grounded=id!=='african-monarch'&&id!=='mopane-emperor-moth';
    const alpha=grounded?1-T.MathUtils.smoothstep(Math.abs(roll),.09,.34):0;
    const spin=parent.rotation.y;
    offset.value.set(Math.sin(spin),Math.cos(spin)).multiplyScalar((model.groundOffset||0)*parent.scale.y);
    soilPatch.position.copy(parent.position);
    const lift=height*parent.scale.y*.5;
    soilPatch.position.y-=Math.cos(roll)*lift;
    soilPatch.position.z-=Math.sin(roll)*lift;
    soilPatch.rotation.x=roll;
    if(alpha>0)print?.(soilPatch,footprints.value);
    shadow.position.copy(soilPatch.position);shadow.rotation.x=roll;
    shadow.material.opacity=.42*alpha;
    blend.value=alpha;
    shadow.visible=soilPatch.visible=alpha>.01;
    pool.visible=alpha>.45;
    pool.position.y=-.499*height;
  };
}
