import * as T from '../vendor/three.module.min.js';
import {createGround,ground} from './ground.js';
import {createTrees} from './trees.js';
import {createJeep} from './jeep.js';
import {daylight,skyLight} from './daylight.js';

export const eye=1.85;
export function habitat(scene,renderer,{jeep=true,clearing}={}) {
  scene.background=new T.Color(0xbfd5e4);
  scene.fog=new T.FogExp2(0xe4d6b3,.009);
  const sunlight=new T.DirectionalLight(0xffe6c1,3.25);
  sunlight.position.set(-18,12,-14);
  sunlight.target.position.set(0,0,-5);
  sunlight.castShadow=true;
  Object.assign(sunlight.shadow.camera,{near:.5,far:52,left:-10,right:10,top:10,bottom:-10});
  sunlight.shadow.camera.updateProjectionMatrix();
  const resolution=matchMedia("(pointer:coarse)").matches?512:1024;
  sunlight.shadow.mapSize.set(resolution,resolution);
  sunlight.shadow.bias=-.0003;
  sunlight.shadow.normalBias=.012;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const hemisphere=new T.HemisphereLight(0xfff4ea,0xaf815f,1.93);
  scene.add(hemisphere,sunlight,sunlight.target);
  const rim=new T.DirectionalLight(0xffd297,1.2);
  rim.position.set(1,1,-4);
  const fill=new T.DirectionalLight(0xfff4e3,1.3);
  fill.position.set(2,3,6);
  scene.add(rim,fill);
  const field=new T.Group();
  scene.add(field);
  // Share the same-origin image request with the CSS loading background.
  let waiting=2;
  const loaded=()=>{waiting--;};
  const skyMap=new T.TextureLoader().setCrossOrigin(undefined).load('assets/dawn.webp',loaded,undefined,loaded);
  skyMap.colorSpace=T.SRGBColorSpace;
  skyMap.generateMipmaps=false;
  skyMap.minFilter=T.LinearFilter;
  const plate=new T.TextureLoader().load('assets/plain.webp',loaded,undefined,loaded);
  plate.colorSpace=T.SRGBColorSpace;
  const sky=new T.Mesh(new T.SphereGeometry(500,64,32),new T.ShaderMaterial({
    uniforms:{sky:{value:skyMap},plate:{value:plate}},
    depthWrite:false,side:T.BackSide,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${skyLight}
      uniform sampler2D sky,plate;
      varying vec3 ray;
      void main(){
        vec3 n=normalize(ray);
        float heading=atan(n.x,-n.z);
        float x=fract(.266+heading/6.2831853);
        float h=asin(n.y)/3.141593;
        float y=.459+h*1.08;
        vec3 color=texture2D(sky,vec2(x,y)).rgb;
        // Keep the sunrise in the west-facing join between the ends of the plate.
        if(x>.88)color=mix(color,texture2D(sky,vec2(1.-x,y)).rgb,smoothstep(.88,1.,x));
        // A second, tighter panorama preserves detail along the tree line.
        vec2 focus=vec2(.5+heading*.59, .318+asin(n.y)*1.38);
        float front=(1.-smoothstep(.68,.847,abs(heading)))*smoothstep(0.,.21,focus.y)*(1.-smoothstep(.80,1.,focus.y));
        color=mix(color,texture2D(plate,focus).rgb,front);
        color=mix(color,vec3(.15,.33,.69),smoothstep(.30,.48,h));
        gl_FragColor=vec4(skyAt(color,n),1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-50;
  sky.position.y=eye;
  field.add(sky);
  const landscape=new T.Group();
  field.add(landscape);
  const wind=createGround(landscape,skyMap,clearing);
  createTrees(landscape,ground);
  if(jeep)createJeep(field);

  // Match the metre grid beneath the jeep, including the banks of the
  // waterhole. Only rebuild the nearby shadow receiver on cell changes.
  const patch=new T.PlaneGeometry(36,36,36,36);
  const shade=new T.Mesh(patch,new T.ShadowMaterial({color:0x321709,opacity:.48,depthWrite:false}));
  shade.renderOrder=1;shade.receiveShadow=true;shade.frustumCulled=false;
  landscape.add(shade);
  const lighting=daylight(scene,hemisphere,sunlight,rim,fill,shade.material,
    landscape.getObjectByName('Acacia leaf sprays')?.material);
  const day={value:lighting.value};
  sky.material.uniforms.day=day;
  landscape.traverse(o=>{if(o.material?.isShaderMaterial)o.material.uniforms.day=day;});
  let tileX,tileZ;
  function alignShadows(x,z){
    x=Math.round(x);z=Math.round(z);
    if(x===tileX && z===tileZ)return;
    tileX=x;tileZ=z;
    const pos=patch.attributes.position;
    for(let j=0;j<=36;j++)for(let i=0;i<=36;i++){
      const a=x+i-18,b=z+j-18;
      pos.setXYZ(j*37+i,a,ground(a,b)+.009,b);
    }
    pos.needsUpdate=true;
    patch.computeVertexNormals();
  }
  const motes=new T.BufferGeometry(), dust=[];
  for(let i=0;i<230;i++)dust.push(Math.sin(88*i)*16,(Math.sin(63*i)+1)*2.3,Math.cos(i*267)*15);
  motes.setAttribute('position',new T.Float32BufferAttribute(dust,3));
  const pollen=new T.Points(motes,new T.PointsMaterial({color:0xffedb9,size:.013,opacity:.53,transparent:true,depthWrite:false}));
  field.add(pollen);
  const up = new T.Vector3(0,1,0);
  const surfaces={plate:sky.material.uniforms.plate,day,soil:landscape.getObjectByName('Rutted savanna track').material.uniforms.soil};
  return {field,landscape,surfaces,setTime:lighting.set,get ready(){return waiting===0;},update(t,dt=.016){
    const angle=landscape.rotation.y;
    const {x,z}=landscape.position;
    alignShadows(-x*Math.cos(angle)+z*Math.sin(angle),-x*Math.sin(angle)-z*Math.cos(angle));
    sky.rotation.y=angle;
    sunlight.position.copy(lighting.update(dt)).applyAxisAngle(up,angle).add(sunlight.target.position);
    rim.position.set(1,1,-4).applyAxisAngle(up,angle);
    wind(t);
    pollen.position.set(.85*Math.sin(t*.16),.13*Math.sin(t*.73),.3*Math.cos(t*.5));
  }};
}
