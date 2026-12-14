import * as T from '../vendor/three.module.min.js';
import {createGround,ground} from './ground.js';
import {createTrees} from './trees.js';
import {createJeep} from './jeep.js';

export const eye=1.85;
export function habitat(scene,renderer) {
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
  scene.add(new T.HemisphereLight(0xfff4ea,0xaf815f,1.93),sunlight,sunlight.target);
  const rim=new T.DirectionalLight(0xffd297,1.2);
  rim.position.set(1,1,-4);
  const fill=new T.DirectionalLight(0xfff4e3,1.3);
  fill.position.set(2,3,6);
  scene.add(rim,fill);
  const field=new T.Group();
  scene.add(field);
  // Share the same-origin image request with the CSS loading background.
  const skyMap=new T.TextureLoader().setCrossOrigin(undefined).load('assets/dawn.webp');
  skyMap.colorSpace=T.SRGBColorSpace;
  skyMap.generateMipmaps=false;
  skyMap.minFilter=T.LinearFilter;
  const plate=new T.TextureLoader().load('assets/plain.webp');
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
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-50;
  sky.position.y=eye;
  field.add(sky);
  const landscape=new T.Group();
  field.add(landscape);
  const wind=createGround(landscape);
  createTrees(landscape,ground);
  createJeep(field);

  // Follow the actual skinned silhouette without requiring another shadow pass
  // in the blades of grass. The near terrain stays within millimeters of y=0.
  const shade=new T.Mesh(new T.PlaneGeometry(26,22),new T.ShadowMaterial({color:0x321709,opacity:.48,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;shade.position.set(0,.009,-3);
  shade.renderOrder=1;shade.receiveShadow=true;
  field.add(shade);
  const motes=new T.BufferGeometry(), dust=[];
  for(let i=0;i<230;i++)dust.push(Math.sin(88*i)*16,(Math.sin(63*i)+1)*2.3,Math.cos(i*267)*15);
  motes.setAttribute('position',new T.Float32BufferAttribute(dust,3));
  const pollen=new T.Points(motes,new T.PointsMaterial({color:0xffedb9,size:.013,opacity:.53,transparent:true,depthWrite:false}));
  field.add(pollen);
  const up = new T.Vector3(0,1,0);
  return {field,landscape,update(t){
    const angle=landscape.rotation.y;
    sky.rotation.y=angle;
    sunlight.position.set(-18,12,-9).applyAxisAngle(up,angle).add(sunlight.target.position);
    rim.position.set(1,1,-4).applyAxisAngle(up,angle);
    wind(t);
    pollen.position.set(.85*Math.sin(t*.16),.13*Math.sin(t*.73),.3*Math.cos(t*.5));
  }};
}
