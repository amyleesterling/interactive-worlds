import * as T from '../vendor/three.module.min.js';
const {sin,cos,abs,PI}=Math;
export const bank=z=>18+3*sin(z*.145);
export const trunks=[];
export function valley(scene,renderer){
 let seed=178;
 const r=()=>((seed=seed*16807%2147483647)/2147483647);
 const sun=new T.DirectionalLight(0xffe5bb,2.72);
 sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-19,right:19,top:19,bottom:-19,far:85});
 sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.028;sun.shadow.bias=-.0003;
 scene.add(sun,sun.target,new T.HemisphereLight(0xd6f1ff,0xe0c8a7,1.87));
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const load=name=>{let m=new T.TextureLoader().load('../safari/assets/'+name+'.webp');m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;return m};
 scene.fog=new T.FogExp2(0xa9cacf,.013);
 const sky=new T.Mesh(new T.SphereGeometry(270,50,26),new T.MeshBasicMaterial({side:T.BackSide,map:load('dawn'),fog:false,depthWrite:false}));
 scene.add(sky);
 const soil=load('soil');soil.repeat.set(34,34);
 const land=new T.PlaneGeometry(300,300,206,206);land.rotateX(-PI/2);land.translate(0,0,-32);
 const pos=land.attributes.position,col=[],color=new T.Color();
 function elevation(x,z){
   const d=x-bank(z),k=Math.max(0,Math.abs(x-6)-23,Math.abs(z+32)-60);
   return Math.max(0,k*.18*(1.5+sin(z*.13)*cos(x*.17)))+Math.min(0,Math.max(-2,-Math.min(d,14-d)*.45))+.02*sin(x*2+z*.76);
 }
 for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),z=pos.getZ(i),d=x-bank(z);
   pos.setY(i,elevation(x,z));
   const path=1-T.MathUtils.smoothstep(abs(x)+.36*r(),1.75,3.6);
   color.set(0x88bb70).lerp(new T.Color(0xdcd873),.5+.32*sin(x+sin(z))+.17*sin(z*.6)).lerp(new T.Color(0xffe8cb),Math.max(path,T.MathUtils.smoothstep(d,-3,0))).multiplyScalar(.82+r()*.36);
   col.push(...color.toArray());
 }
 land.setAttribute('color',new T.Float32BufferAttribute(col,3));land.computeVertexNormals();
 const ground=new T.Mesh(land,new T.MeshStandardMaterial({vertexColors:true,map:soil}));
 ground.receiveShadow=true;scene.add(ground);
 const water=new T.Mesh(new T.PlaneGeometry(29,280,65,300),new T.MeshPhongMaterial({color:0x3b9eaa,specular:0xf2ffff,shininess:39}));
 water.geometry.rotateX(-PI/2);water.position.set(25,-.094,-33);scene.add(water);
 const waves=water.geometry.attributes.position;
 for(let i=0;i<waves.count;i++)waves.setY(i,r()*.048);
 water.geometry.computeVertexNormals();
 const items=[];
 function batch(geo,shadow=false){
  const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial({side:T.DoubleSide}),items.length);
  const obj=new T.Object3D();
  items.forEach(([x,y,z,a,b,c,shade,rot=0],i)=>{
    obj.position.set(x,y,z);obj.scale.set(a,b,c);obj.rotation.y=rot;obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,new T.Color(shade).multiplyScalar(.73+r()*.43));
  });
  items.length=0;mesh.castShadow=shadow;mesh.receiveShadow=true;scene.add(mesh)
 }
 const trees=[];
 for(let i=0;i<800;i++){
   const x=r()*185-90,z=r()*209-140;
   if((x>-12&&x<bank(z)+15&&z>-96&&z<25)||(x>bank(z)&&x<bank(z)+14))continue;
   const y=elevation(x,z),h=5+r()*18;
   if(x>-18&&x<0)trunks.push([x,z]);
   trees.push([x,y,z,h]);
   items.push([x,y+h*.41,z,h*.022,h*.86,h*.022,0x594333]);
 }
 batch(new T.CylinderGeometry(.36,1,1,6));
 function geometry(verts){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.computeVertexNormals();return g
 }
 const branches=[];
 for(let i=0;i<79;i++){
   const a=i*2.4,h=i/79,l=(1-h*.77)*(.65+r()*.55);
   branches.push(0,h+.16,0,l*cos(a-.57),h-.04,l*sin(a-.57),l*cos(a),h+.035,l*sin(a),0,h+.16,0,l*cos(a),h+.035,l*sin(a),l*cos(a+.57),h-.04,l*sin(a+.57));
 }
 trees.forEach(([x,y,z,h])=>items.push([x,y+h*.3,z,h*.18,h*.67,h*.18,[0x174c3e,0x236047,0x427043,0x476738][Math.floor(r()*4)],r()*6]));
 batch(geometry(branches));
 const leaves=[];
 for(let i=0;i<10;i++){
   const a=i*2.4,l=.52+r()*.5,H=r()*.7+.4;
   const pt=(v,w)=>[v*l*cos(a)-w*sin(a),H*(1.5*v-v*v),v*l*sin(a)+w*cos(a)];
   for(let j=0;j<7;j++){
    const t=j/7,w=.108*sin(t*PI)**.6;
    for(const s of [-1,1])leaves.push(...pt(t,0),...pt(t-.035,w*s),...pt(t+1/7,0))
   }
 }
 for(let i=0;i<1600;i++){
   const x=r()*57-19,z=r()*140-106,d=x-bank(z);
   if(abs(x)<2.25+r()*.68||(d>-.5&&d<14))continue;
   const h=(.35+r()**2*1.55)*(x>2&&d<-3?.51:1);
   items.push([x,elevation(x,z),z,h,h,h,[0x668531,0x458139,0x286044,0x8da538][i%4],r()*6]);
 }
 batch(geometry(leaves));
 for(let i=0;i<1400;i++){
   const z=r()*133-100,x=i<1050?bank(z)-r()*1.25:r()*24-11,h=i<1050?r()**3*.52:.023+r()**2*.099;
   items.push([x,elevation(x,z),z,h*1.3,h*.62,h,0x928976,r()*6])
 }
 batch(new T.DodecahedronGeometry(1));
 return (t,x,z)=>{
   sky.position.set(x,1.9,z);sky.rotation.y=.89;water.position.z=-33+sin(t*.5)*.38;
   sun.target.position.set(x,0,z-5);sun.position.set(x-16,24,z+7);
 }
}
