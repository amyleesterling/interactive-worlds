import * as T from '../vendor/three.module.min.js';

// A small strand builder shared by the mane, the boar's crest and the
// porcupine. All roots are sampled in bind space. Vertex data carries the
// same joint influences from root to tip, even across a UV seam.
export function randomStream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

export class Hair {
  constructor(){
    this.coords=[];this.colors=[];this.faces=[];this.roots=[];
  }
  vertex(x,y,z,col,value,root){
    this.coords.push(x,y,z);
    this.colors.push(col.r*value,col.g*value,col.b*value);
    this.roots.push(root);
  }
  strand(x,y,z,dx,dy,dz,r,color,shade,angle,root){
    const i=this.roots.length;
    const u=r*Math.cos(angle),v=r*Math.sin(angle);
    this.vertex(x-u,y-v,z,color,.56*shade,root);
    this.vertex(x+u,y+v,z,color,.74*shade,root);
    this.vertex(x+dx,y+dy,z+dz,color,shade,root);
    this.faces.push(i,i+1,i+2);
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.coords,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    return g;
  }
}

export function furMaterial(roughness=.91){
  return new T.MeshStandardMaterial({roughness,vertexColors:true,side:T.DoubleSide});
}
export function bindCoat(skin,hair,name){
  const mesh=hair.geometry();
  for(const key of ['skinIndex','skinWeight']){
    const src=skin.geometry.getAttribute(key),array=new src.array.constructor(4*hair.roots.length);
    for(let i=0;i<hair.roots.length;i++){
      const j=4*hair.roots[i];
      for(let k=0;k<4;k++)array[i*4+k]=src.array[j+k];
    }
    mesh.setAttribute(key,new T.BufferAttribute(array,4));
  }
  // Shade each ribbon with the undercoat normal instead of a random
  // triangle normal, to keep highlights stable on sub-pixel hairs.
  const under=skin.geometry.attributes.normal;
  const n=mesh.attributes.normal,dir=new T.Vector3(),p=mesh.attributes.position;
  const mane=name==='Mane';
  for(let i=0;i<hair.roots.length;i++){
    dir.fromBufferAttribute(under,hair.roots[i]);
    if(mane){
      dir.set(p.getX(i)-.039,p.getY(i)-.22,p.getZ(i)-.483).normalize();
    }
    n.setXYZ(i,dir.x,dir.y,dir.z);
  }
  const material=furMaterial();
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  const layer=new T.SkinnedMesh(mesh,material);
  layer.name=name;
  layer.userData.privateMaterial=true;
  layer.userData.strands=true;
  layer.bind(skin.skeleton,skin.bindMatrix);
  layer.frustumCulled=false;
  skin.parent.add(layer);
  return layer;
}

// Keep the markings continuous from the hide to the ends of the hairs.
// Tail base, shoulder, cheek, front of brow and length multiplier.
const coats={
  'bat-eared-fox':[.47,.11,.405,.528,1],
  'spotted-hyena':[.56,.11,.405,.60,1],
  'banded-mongoose':[.73,.79,1.443,1.607,1.85],
  'olive-baboon':[.502,.04,.48,.562,1.31],
  'vervet-monkey':[.61,.549,1.05,1.19,1.42]
};
export function shortCoat(skin,id,xyz,H){
  if(!coats[id])return;
  const [base,shoulder,cheek,brow,scale]=coats[id];
  const fox=id==='bat-eared-fox',rand=randomStream(fox?3761:59924);
  const hyena=id==='spotted-hyena',baboon=id==='olive-baboon';
  const hair=new Hair(),{position:p,normal:n,uv}=skin.geometry.attributes;
  const {abs,cos,sin,PI}=Math,{smoothstep:ss}=T.MathUtils;
  const tint=new T.Color();
  for(let i=0;i<xyz.length;i++){
    const [x,y,z]=xyz[i];
    const temple=baboon&&y>.797&&z>.533&&z<.653&&abs(x)>.067;
    if(y<.09||!temple&&y>(baboon?.62:.75)&&z>brow)continue;
    const a=n.getX(i),b=n.getY(i),c=n.getZ(i);
    const tail=ss(-z,base,base+(fox?.108:.132));
    const ear=fox||hyena?ss(y,fox?.824:.783,fox?.876:.842)*ss(abs(x),fox?.07:.106,fox?.12:.17):0;
    const crest=hyena?ss(y,.669,.799)*(1-ss(z,.325,.554))*
      (1-ss(abs(x),.014,.074))*ss(z,-.42,.183)*ss(b,.29,.8):0;
    const neck=ss(z,shoulder,shoulder+.213)*(1-ss(z,cheek,cheek+.145))*ss(y,.42,.625);
    const body=ss(y,.28,.42)*(1-ss(y,.685,.892));
    const mantle=temple?.66:baboon?ss(z,-.207,.179)*(1-ss(z,.439,.57))*ss(y,.32,.65):0;
    if(ear>.31&&c>.62)continue;
    const size=(.004+.012*body+.015*neck+.047*crest+(fox||hyena?.025:.012)*tail+.033*mantle)*scale*(1-.58*ear);
    const count=Math.round(.4+rand()+2.3*body+3*neck+31*crest+3*tail+5*mantle);
    for(let j=0;j<count;j++){
      const angle=rand()*PI*2, spread=H*(.002+size*.084)*rand();
      const f=H*size*(.48+.78*rand());
      const shade=(.85+.59*rand())*(1-.46*crest-.31*tail);
      tint.setScalar(shade);
      hair.strand(p.getX(i)+spread*cos(angle),p.getY(i)+spread*sin(angle),p.getZ(i)+spread*(rand()-.5),
        f*(a*.41+.36*(rand()-.5)),
        f*(b*.47-.53+.39*body+.68*crest-.29*tail-.55*mantle+.31*(rand()-.5)),
        f*(c*.37-.62-.13*body+.18*mantle+.32*(rand()-.5)),
        H*(.00043+.00067*rand())*scale,tint,1.06,rand()*PI,i);
    }
  }
  const coat=bindCoat(skin,hair,id+' coat');
  const coords=new Float32Array(2*hair.roots.length);
  for(let i=0;i<hair.roots.length;i++){
    coords[i*2]=uv.getX(hair.roots[i]);
    coords[i*2+1]=uv.getY(hair.roots[i]);
  }
  coat.geometry.setAttribute('uv',new T.BufferAttribute(coords,2));
  coat.material.map=skin.material.map;
}

// Lift the guard hairs off the low-poly undercoat. The long manes are
// combed by position, with a slight wave and a mix of warm and dark tips.
export function guardHairs(skin,id,xyz,H,high){
  const lion=id==='lion',rand=randomStream(lion?26982:36522);
  const whiskerRand=randomStream(78231);
  const hair=new Hair(),{position:p,normal:n}=skin.geometry.attributes;
  const {abs,sin,cos,pow,PI}=Math;
  const {smoothstep:ss}=T.MathUtils;
  const light=new T.Color(),tint=new T.Color();
  const beard=[0x957963,0xd7bb93,0xa79073,0xe4cfaf,0xad825d].map(c=>new T.Color(c));
  const whisker=new T.Color(0xc1a785);
  const palette=(lion?[0x362820,0x543d28,0x6e5033,0x87633d,0x9c7247,0xb4875a,0xc99d70]:
    [0x211d1b,0x362921,0x42352a,0x5f4b38,0x897354,0xb89a78,0xd6ba8f]).map(hex=>new T.Color(hex));
  // Vary clumps over the face. Do not cover the mouth, eyes or inner ear.
  for(let i=0;i<xyz.length;i++){
    const [x,y,z]=xyz[i];
    let u=0,v=0,w=0,len=0,base=0,count=0,wide=0;
    if(lion){
      if(z<.105||z>.735||y<.298)continue;
      const center=.06+.19*(z-.5);
      const side=x-center;
      const brow=.608-.12*(.96-y);
      const front=z>brow&&y>.635&&y<.91&&abs(side)<.146;
      const whiskers=z>.642&&y>.587&&abs(x-.11)<.1;
      const muzzle=x-.124-.31*(z-.751);
      const sign=Math.sign(muzzle);
      const r=whiskerRand;
      if(high&&z>.733&&y>.683&&y<.714&&abs(muzzle)>.023&&abs(muzzle)<.067&&r()<.19){
        // Root each whisker in a pad and curve the outer half back past the
        // cheek. The whole filament inherits the pad's head weights.
        const length=(.054+r()*.05)*H;
        const first=hair.roots.length;
        const angle=.035+r()*.39,slope=.25-r()*.72;
        for(let k=0;k<=6;k++){
          const t=k/6,dx=length*sign*t,dy=length*(slope*t-.18*t*t);
          const dz=length*(t*(angle-.14*sign)-.5*t*t);
          for(const edge of [-1,1])hair.vertex(p.getX(i)+dx,p.getY(i)+dy+edge*H*.00046*(1-t*.885),
            p.getZ(i)+dz,whisker,.51+.53*t,i);
          if(k){
            const v=first+2*k;
            hair.faces.push(v-2,v,v-1,v,v+1,v-1);
          }
        }
      }
      if(z>.689&&z<.779&&y>.598&&y<.656&&abs(muzzle)<.071&&n.getY(i)<.21){
        for(let k=0;k<(high?12:4);k++){
          const f=H*(.006+.009*r());
          hair.strand(p.getX(i)+H*(r()-.5)*.008,p.getY(i)+H*(r()-.5)*.005,p.getZ(i)+H*(r()-.5)*.008,
            f*(sign*.28+.46*n.getX(i)),f*(-.66-.31*r()),f*(.9*n.getZ(i)-.36),
            H*.00074,beard[Math.floor(r()*beard.length)],.63+r()*.5,r()*PI,i);
        }
      }
      if(high&&z>.49&&z<.692&&y>.45&&y<.765&&abs(muzzle)>.072&&abs(muzzle)<.162){
        for(let k=0;k<4;k++){
          const f=H*(.011+.035*r());
          hair.strand(p.getX(i)+H*(r()-.5)*.012,p.getY(i)+H*(r()-.5)*.009,p.getZ(i)+H*(r()-.5)*.014,
            f*(sign*.31+.54*n.getX(i)),f*(-.39-.53*r()),f*(.58*n.getZ(i)-.62),
            H*.00096,palette[2+Math.floor(5*r())],.59+.66*r(),r()*PI,i);
        }
      }
      if(front||whiskers||z>.595&&y>.92&&abs(side)<.128)continue;
      if(y<.46&&z<.371&&abs(x)>.106)continue;
      if(Math.hypot((x-.216)*.85,y-.887,z-.527)<.071)continue;
      if(Math.hypot((x+.074)*.85,y-.904,z-.594)<.066)continue;
      const outer=ss(abs(side),.035,.186),cape=ss(z,.17,.57);
      const crown=ss(y,.751,.94);
      len=H*(.024+.026*cape+.019*(1-crown))*(.78+.25*sin(45*x+38*y+11*z));
      u=side*1.21+.154*sin(y*43+z*17);
      v=-1.14+.35*cape+crown*.97+.145*cos(x*41-z*24);
      w=-.48-crown*.46+.17*outer+.25*cape;
      base=1.02+2.95*cape+1.16*crown+.59*ss(y,.5,.94)+.68*sin(x*54+z*51-y*22);
      wide=.00112;
      count=high?3:1;
      if(z>.542&&y<.715){
        v-=.11;u*=.68;w+=.31;base+=.34;len*=.85;
      }
    }else{
      const ridge=.968-.22*(.21-z);
      const scalp=y>ridge-.09&&abs(x)<.070&&z<.467&&z>-.49;
      const beard=z>.383&&z<.585&&abs(x)>.105&&y>.419&&y<.582;
      const brush=z<-.764&&y<.465;
      if(scalp){
        u=4.7*x+sin(z*84)*.22;v=.43+sin(z*13)*.19;w=-.91;
        len=H*(.052+.075*ss(z,-.38,.29))*ss(y,ridge-.121,ridge+.02);base=2.69+.59*sin(z*33);
        count=high?6:1;wide=.00133;
      }else if(beard){
        u=1.43*x;v=-.76;w=-.41;len=.082*H;base=4;
        count=high?2:1;wide=.00101;
      }else if(brush){
        u=0;v=-.75;w=-.28;len=.061*H;base=.43;
        count=high?5:1;wide=.0016;
      }else if(y>.419&&y<.884&&z>-.684&&z<.27&&abs(x)>.092&&high){
        u=.44*x;v=-.37;w=-.86;len=.029*H;base=3.69;
        count=1;wide=.00066;
      }else continue;
    }
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
    for(let k=0;k<count;k++){
      const r=rand(),f=len*(.49+.73*rand());
      const col=Math.min(palette.length-1,Math.max(0,Math.floor(base+(rand()-.5)*2.4)));
      light.copy(palette[col]);tint.copy(light).multiplyScalar(.68+rand()*.72);
      const shake=(r-.5)*.33;
      const spread=(rand()-.5)*.46;
      hair.strand(p.getX(i)+(rand()-.5)*H*.012,p.getY(i)+(rand()-.5)*H*.008,p.getZ(i)+(rand()-.5)*H*.008,
        (u+shake+.24*nx)*f,(v+spread+.23*ny)*f,(w+.22*nz+shake)*f,
        H*wide*(.42+rand()*.86),tint,.83+.41*pow(rand(),2),rand()*PI,i);
    }
  }
  if(hair.roots.length)return bindCoat(skin,hair,lion?'Mane':'Mane, beard and tail brush');
}
