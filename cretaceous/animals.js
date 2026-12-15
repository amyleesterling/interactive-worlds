import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../safari/vendor/BufferGeometryUtils.js';
const {sin,cos,PI}=Math, V=T.Vector3;
const group=(parent,x=0,y=0,z=0)=>{const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o};
let seed=73;
const rand=()=>((seed=seed*16807%2147483647)/2147483647);
function hide(){
 const c=document.createElement('canvas');c.width=c.height=512;
 const g=c.getContext('2d');g.fillStyle='#89796a';g.fillRect(0,0,512,512);
 for(let j=0;j<64;j++)for(let i=0;i<64;i++){
   const x=i*8+4+(rand()-.5)*2,y=j*8+4+(rand()-.5)*2;
   g.beginPath();g.ellipse(x,y,3.7,3.55,rand(),0,PI*2);
   const k=175+rand()*78;g.fillStyle='rgb('+k+','+k+','+k+')';g.fill();
   g.fillStyle='#fff6';g.fillRect(x-1,y-2,2,1);
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;
 return t;
}
const scales=hide(),skin=new T.MeshStandardMaterial({vertexColors:true,map:scales,bumpMap:scales,bumpScale:.012,roughness:.84});
const buckets=new Map();
function finish(o,g,color,pattern=false){
 const v=g.attributes.position,n=g.attributes.normal,c=new T.Color(color),rgb=[];
 for(let i=0;i<v.count;i++){
   const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
   g.attributes.uv.setXY(i,(x+z*.52)*.53,(y+z*.34)*.53);
   const mottling=sin(24*x+13*y)*sin(27*y+z*11)*.12+.15*sin(8*y+4*z+2*x);
   const band=(.5+.5*cos(6*x+2*y+sin(10*y+z)+mottling*3))**4;
   const f=pattern?1+mottling-.55*band*Math.max(0,.6+n.getY(i))+.35*Math.max(0,-n.getY(i)):1;
   rgb.push(c.r*f,c.g*f,c.b*f);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 if(!buckets.has(o))buckets.set(o,[]);
 buckets.get(o).push(g.index?g.toNonIndexed():g);
}
function oval(o,c,x,y,z,a,b,d,angle=0,p=false){
 const g=new T.SphereGeometry(1,p?22:12,p?14:8);g.scale(a,b,d);g.rotateZ(angle);g.translate(x,y,z);finish(o,g,c,p);
}
function tip(o,c,a,b,r,end=.002){
 const A=new V(...a),B=new V(...b),g=new T.CylinderGeometry(end,r,A.distanceTo(B),10);
 g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),B.clone().sub(A).normalize()));
 g.translate(...A.lerp(B,.5).toArray());finish(o,g,c);
}
// Cross sections along the spine. Join them with smooth rings from tail to snout.
function form(o,c,sections){
 const curves=[0,1].map(i=>new T.CatmullRomCurve3(sections.map(a=>new V(a[0],a[1],a[2+i])),false,'catmullrom',.35));
 const p=[],ix=[],count=sections.length*3;
 for(let i=0;i<=count;i++){
   const {x,y,z:h}=curves[0].getPoint(i/count),w=curves[1].getPoint(i/count).z;
   for(let j=0;j<24;j++){
     const a=PI*j/12;p.push(x,y+h*cos(a),w*sin(a));
     if(i){const k=(i-1)*24+j,l=(i-1)*24+(j+1)%24;ix.push(k,l,k+24,l,l+24,k+24)}
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));g.setIndex(ix);g.computeVertexNormals();finish(o,g,c,true);
}
const horn=0xe4cea4,hoof=0x392d23;
export function animal(parent,id,x,z,angle,size=1){
 const tr=id===0,arm=id===1,rex=id===2;
 const body=[0x978859,0x806951,0x9c5b39][id],dark=[0x504831,0x51433a,0x5e392a][id];
 const root=group(parent,x,0,z);root.rotation.y=angle;root.scale.setScalar(size);
 const torso=group(root),neck=group(torso,tr?1.38:arm?1.74:2.06,tr?1.88:arm?1.11:3.12);
 const tail=group(torso,-1.28,rex?2.78:arm?1.21:1.76);
 const legs=[];
 if(rex){
  form(torso,body,[[-2,2.8,.4,.35],[-1,2.8,1,.82],[0,2.65,1.04,.94],[1,2.48,.76,.69],[1.66,2.9,.58,.53],[2.4,3.35,.45,.38],[2.65,3.36,0,0]]);
  form(tail,body,[[-6.5,.25,.01,.01],[-5,.07,.14,.15],[-3,-.19,.36,.32],[-1,-.12,.64,.5],[0,0,.88,.76],[.5,0,.1,.1]]);
  form(neck,body,[[-.18,.25,0,0],[.26,.22,.72,.58],[.82,.21,.64,.56],[1.52,.12,.47,.38],[1.94,.01,.35,.35],[2.04,0,0,0]]);
  oval(neck,0x351519,1.1,-.33,0,.88,.16,.39,-.06);
  oval(neck,body,1.04,-.53,0,.95,.2,.4,-.11,true);
 }else{
  form(torso,body,[[-2.05,1.45,.09,.12],[-1.55,1.56,.72,.77],[-.64,1.57,arm?.84:1.14,arm?1.36:1.01],[.55,1.49,arm?.85:1.02,arm?1.38:1.04],[1.5,1.46,.68,.68],[2,1.38,.14,.12]]);
  form(tail,body,[[-3.53,-.41,.01,.01],[-3,-.47,.15,.17],[-1.9,-.5,.28,.28],[-.75,-.16,.48,.48],[0,0,.67,.68],[.4,0,.08,.1]]);
  if(arm){
    oval(tail,dark,-3.23,-.42,0,.49,.26,.52);
    oval(neck,body,.36,0,0,.71,.39,.56,0,true);
    oval(neck,hoof,.92,-.08,0,.21,.19,.29);
    for(let i=-4;i<=4;i++)for(let j=-3;j<=3;j++){
     const X=i*.39,Z=j*.365,k=1-(X/2.03)**2-(Z/1.55)**2;if(k<.12)continue;
     const Y=1.54+.85*Math.sqrt(k);
     oval(torso,(i+j)%2?0x574c42:0x705e48,X,Y,Z,.27,.165,.249);
     tip(torso,0xba9f78,[X,Y+.08,Z],[X-.16,Y+.23+.11*rand(),Z+Z*.12],.14)
    }
    for(let j=0;j<7;j++)oval(tail,dark,-j*.43,.56-j*.154,0,.26,.13,.21);
  }else{
    form(neck,body,[[-.34,.08,.05,.05],[.28,0,.78,.69],[.94,-.13,.61,.51],[1.57,-.4,.32,.29],[1.75,-.51,.08,.15]]);
    oval(neck,hoof,1.65,-.52,0,.26,.24,.27,-.5);
    oval(neck,dark,.04,.58,0,.27,1.27,1.18,.52,true);
    oval(neck,0xb77542,.135,.66,0,.24,1.1,1.04,.52,true);
    for(let i=-9;i<=9;i++){
     let a=i*.226,y=1.2*cos(a),z=1.12*sin(a);
     tip(neck,horn,[.04-.48*y,.58+.82*y,z],[-.04-.58*y,.58+1.05*y,z*1.19],.115)
    }
    tip(neck,horn,[1.4,-.115,0],[1.82,.52,0],.16);
  }
 }
 for(const s of [-1,1]){
   const X=tr?.83:arm?.52:.7,Y=tr?.12:arm?.08:.41,Z=(tr?.51:arm?.495:.52)*s;
   oval(neck,dark,X,Y,Z,.18,.145,.08);
   oval(neck,0xf1aa39,X+.03,Y,Z+s*.06,.09,.085,.046);
   oval(neck,0x120e0a,X+.044,Y,Z+s*.098,.047,.061,.023);
   oval(neck,0xffffff,X+.063,Y+.021,Z+s*.12,.013,.013,.008);
   oval(neck,hoof,tr?1.46:arm?.84:1.75,tr?-.29:arm?.04:.12,s*(tr?.286:arm?.292:.37),.062,.04,.025);
   if(tr){
     tip(neck,horn,[.62,.41,s*.44],[1.26,.99,s*.63],.197,.103);
     tip(neck,horn,[1.26,.99,s*.63],[1.94,1.33,s*.74],.104);
     oval(neck,dark,.7,.32,s*.48,.38,.135,.18,.05)
   }
   if(arm){
     for(let i=-3;i<=3;i++)tip(torso,0xb19772,[i*.45,1.71,1.17*s],[i*.49-.23,1.86,1.72*s],.16);
     tip(neck,horn,[.1,.12,.38*s],[-.18,.34,.83*s],.12)
   }
   if(rex){
     for(let i=0;i<12;i++)tip(neck,horn,[.7+i*.1,-.24,.36*s],[.735+i*.1,-.4-rand()*.1,.36*s],.046);
     tip(torso,body,[.95,2.35,s*.55],[1.04,1.78,s*.67],.2,.12);
     tip(torso,body,[1.04,1.78,s*.67],[1.46,1.83,s*.75],.12,.057);
     for(let k=0;k<2;k++)tip(torso,hoof,[1.45,1.83,s*.75],[1.59,1.68+k*.12,s*.78],.034);
   }
   for(const side of rex?[-1]:[-1,1]){
     const h=rex?2.81:arm?1.27:1.66,L=group(root,rex?-.63:side*1.11,h,s*(rex?.69:arm?.86:.745));
     legs.push([L,side*s,h]);
     const knee=rex?.45:side===1?-.17:.24,ankle=rex?-.27:0;
     oval(L,body,0,-.22,0,rex?.72:.49,rex?1:.72,rex?.46:.4,0,true);
     tip(L,body,[0,0,0],[knee,-h*.48,0],rex?.67:.455,rex?.41:.3);
     oval(L,body,knee,-h*.48,0,rex?.44:.32,.38,.31);
     tip(L,body,[knee,-h*.48,0],[ankle,-h*.78,0],rex?.414:.322,.23);
     oval(L,body,ankle,-h*.78,0,.24,.26,.237);
     tip(L,body,[ankle,-h*.78,0],[0,-h+.19,0],.23,.244);
     oval(L,dark,.07,-h+.16,0,.38,.21,.33);
     for(let i=-1;i<2;i++)oval(L,rex?hoof:0x89775a,rex?.39:.32,-h+.093,i*.176,rex?.38:.115,.096,.103,-.09);
   }
 }
 for(const [o,arr] of buckets){const mesh=new T.Mesh(mergeGeometries(arr),skin);mesh.castShadow=mesh.receiveShadow=true;o.add(mesh)}
 buckets.clear();
 // A slow out-and-back walk along the river, with a grazing rest at each end.
 const step=rex?1.04:.65,phase=arm?1.1:0;
 return {root,animate(t){
   const u=t*.175+phase,walk=Math.max(0,Math.min(1,(Math.abs(cos(u))-.18)*2));
   const path=2.4*sin(u),cycle=path*PI/step;
   root.position.x=x+path*cos(angle);root.position.z=z-path*sin(angle);
   root.rotation.y=angle+PI*T.MathUtils.smoothstep(-cos(u),-.27,.27);
   torso.position.y=.024*sin(t*2)+.033*walk*sin(2*cycle);
   neck.rotation.y=.16*sin(u*3);neck.rotation.z=(rex?.05:-.11)+.07*sin(t*1.4)-(1-walk)*(rex?.19:.37);
   tail.rotation.y=.17*sin(t*.85)+.23*sin(u);tail.rotation.z=.06*sin(t);
   for(const [leg,side,h] of legs){
     leg.rotation.z=-side*walk*(rex?.165:.195)*sin(cycle);
     leg.position.y=h+walk*.134*Math.max(0,side*cos(cycle));
   }
 }};
}
