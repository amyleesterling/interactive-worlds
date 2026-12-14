import * as T from '../vendor/three.module.min.js';
import { treeShadows } from './trees.js';

const {sin, cos, abs, hypot, PI, floor} = Math;
const {lerp, smoothstep, clamp} = T.MathUtils;
const unit = x => clamp(x, 0, 1);
function hash(i, j) {
  let v = Math.imul(i, 282579631) ^ Math.imul(j, 80908217);
  v = Math.imul(v ^ v >>> 15, 0x45d9f3b);
  return ((v ^ v >>> 16) >>> 0) / 4294967296;
}
function noise(x, z) {
  const i = floor(x), j = floor(z);
  const u = smoothstep(x-i, 0, 1), v = smoothstep(z-j, 0, 1);
  return lerp(lerp(hash(i,j), hash(i+1,j), u), lerp(hash(i,j+1), hash(i+1,j+1), u), v);
}

// Keep the turnout beneath the vehicle and animals almost level. A pair of
// old wheel ruts follows the contour through the near field.
function path(x,z) {
  return (z + .7*x + 1.2*sin(x*.27) + .12*sin(x*1.84)) * .768;
}
export function ground(x,z) {
  const d = hypot(x,z);
  return .011*(noise(x*1.1, z*1.1)-.5)
    + smoothstep(d, 10, 30)*((noise(x*.09, z*.09)-.45)*.39 + .15*(noise(x*.26,z*.26)-.5))
    + smoothstep(d, 16, 56)*1.4*(noise(x*.033,z*.033)-.46);
}

// Correlated density, moisture and length. A grass clump gets the same
// local soil conditions as the terrain immediately underneath.
function patch(x,z) {
  const a = noise(x*.25-9, z*.3+8);
  const b = noise(x*.86+20, z*1.1-17);
  const c = noise(x*2.1, z*2.1);
  const density = unit(1.5*a + .84*b + .61*c - .82);
  const green = unit(1.36*noise(x*.45, z*.42) + .59*b + .38*a - .79);
  return [density,green];
}

// Normalized response to dawn light. The distant grass merges into the
// illustrated horizon; all geometry within the turnout stays opaque.
const lightShader = `
  uniform sampler2D canopy;
  float sunlight(vec2 p) {
    return texture2D(canopy, p/128.+.5).r;
  }
  vec3 aerial(vec3 c, float d) {
    float haze = 1.-exp(-d*d*.000081);
    return mix(c,vec3(.78,.58,.32),haze);
  }
`;

function terrain(group, canopy, shadows) {
  // Render warm earth even during the first frame on slow connections.
  const fallback = new T.DataTexture(new Uint8Array([166,112,65,255]),1,1);
  fallback.colorSpace=T.SRGBColorSpace;
  fallback.needsUpdate=true;
  const soilMap={value:fallback};
  const soil = new T.TextureLoader().load('assets/soil.webp', texture=>{
    soilMap.value=texture;
    fallback.dispose();
  });
  soil.wrapS = soil.wrapT = T.RepeatWrapping;
  soil.anisotropy = 4;
  soil.colorSpace = T.SRGBColorSpace;
  // Denser sampling near the viewer keeps track boundaries and small
  // animal contact shadows aligned with the world-space ground function.
  const coord = k => {
    const t = k/48-1;
    return t*(12+88*t*t);
  };
  const mesh = new T.PlaneGeometry(1,1,96,96);
  const pos = mesh.attributes.position;
  for(let j=0; j<=96; j++) {
    for(let i=0; i<=96; i++) {
      const x=coord(i), z=coord(j), k=i+j*97;
      pos.setXYZ(k, x,ground(x,z),z);
      mesh.attributes.uv.setXY(k, ...patch(x,z));
    }
  }
  mesh.computeVertexNormals();
  const surface = new T.Mesh(mesh, new T.ShaderMaterial({
    uniforms:{soil:soilMap, canopy, shadows:{value:shadows}},
    transparent:true, depthWrite:true,
    vertexShader:`
      varying vec3 p;
      varying vec2 habitat;
      varying float slope;
      void main(){
        p = position;
        habitat = uv;
        slope = dot(normal,normalize(vec3(-12.,8.,-6.)));
        gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      ${lightShader}
      varying vec3 p;
      varying vec2 habitat;
      varying float slope;
      uniform sampler2D soil, shadows;
      void main() {
        vec2 q = p.xz;
        float d = length(cameraPosition - p);
        mat2 twist = mat2(.8,.6,-.6,.8);
        vec3 close = texture2D(soil,q/4.8).rgb;
        vec3 broad = texture2D(soil,twist*q/13.7).rgb;
        vec3 micro = texture2D(soil,q/1.44).rgb;
        vec3 detail = mix(close,broad,.28)+.28*(micro-.2);
        float rough = clamp(dot(detail,vec3(.66,.8,.32)),.0,1.);
        float track = abs((q.y+.7*q.x+1.2*sin(q.x*.27)+.12*sin(q.x*1.84))*.768);
        float rut = abs(track-.78);
        float wheel = (1.-smoothstep(.075,.22,rut+(.5-rough)*.14))*(1.-smoothstep(14.,32.,d));
        float path = 1.-smoothstep(.85,1.69,track+(.5-rough)*.42);
        vec3 dust = vec3(.53,.244,.104)*(.42+.68*rough+.31*micro.r);
        vec3 straw = mix(vec3(.64,.39,.114),vec3(.192,.187,.035),habitat.y);
        vec3 field = mix(detail * vec3(.90,.89,.75), straw*(.34+rough), .22+habitat.x*.57);
        vec3 land = mix(field,dust,.21*path+.65*wheel);
        land *= .78+.43*slope;
        land *= sunlight(q)*(.27+.73*texture2D(shadows,q/40.+.5).r);
        float far = smoothstep(23.,59.,d);
        land = mix(land,vec3(.49,.26,.08)*(.74+.44*broad.r+.17*habitat.x),far);
        gl_FragColor = vec4(aerial(land,d),1.-smoothstep(46.,85.,d));
        #include <colorspace_fragment>
      }`
  }));
  surface.renderOrder=-20;
  group.add(surface);
}

// Blade masks for middle-distance tussocks. Each tile holds a different
// wind-combed tuft. The grayscale channels encode tip light and dry straw.
function grassAtlas(rand) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const ctx = sheet.getContext('2d');
  for(let t=0; t<16; t++) {
    ctx.setTransform(1,0,0,1,t%4*256,floor(t/4)*256);
    const tilt = 43*(rand()-.5);
    const spiky = t%3===0;
    for(let i=0; i<63; i++){
      const base=128+(rand()-.5)*91;
      const spread=(rand()-.5)*2;
      const bladeHeight=(37+rand()**1.75*168)*(1-.41*abs(spread));
      const tipX=clamp(base+tilt+spread*98,5,250), tipY=249-bladeHeight;
      const kneeX=lerp(base,tipX,.31), kneeY=lerp(248,tipY,spiky ? .89 : 1.21);
      const width=1.1+rand()*2.32;
      const shine=110+rand()*140, dry=rand()*225;
      ctx.fillStyle='rgb('+shine+','+dry+',0)';
      ctx.beginPath();
      ctx.moveTo(base-width*.5,252);
      ctx.quadraticCurveTo(kneeX-width*.44,kneeY,tipX,tipY);
      ctx.quadraticCurveTo(kneeX+width*.38,kneeY+2,base+width*.5,252);
      ctx.fill();
    }
    if(spiky) for(let i=0;i<7;i++){
      const x=128+(rand()-.5)*63, end=x+tilt+(rand()-.5)*65;
      const y=38+rand()*102;
      ctx.beginPath();
      ctx.strokeStyle='rgb(221,224,30)';
      ctx.lineWidth=1.25;
      ctx.moveTo(x,253);
      ctx.quadraticCurveTo(x,150,end,y);
      ctx.stroke();
      ctx.fillStyle='rgb(249,254,242)';
      ctx.beginPath();
      ctx.ellipse(end,y-8,1.8,10,Math.atan2(end-x,142-y),0,2*PI);
      ctx.fill();
    }
  }
  const atlas=new T.CanvasTexture(sheet);
  atlas.anisotropy=2;
  return atlas;
}

// Shadow stamps projected in the same direction as the tree canopies.
// Baked once, so head tracking doesn't require a second shadow pass.
function shadowField() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1536;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,1536,1536);
  ctx.setTransform(38.4,0,0,-38.4,768,768);
  const stamp=document.createElement('canvas');
  stamp.width=stamp.height=64;
  const c=stamp.getContext('2d');
  const falloff=c.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0,'#0009'); falloff.addColorStop(.34,'#0005');
  falloff.addColorStop(1,'#0000');
  c.fillStyle=falloff;
  c.fillRect(0,0,64,64);
  return {
    stamp(x,z,h) {
      const size=1.68*h;
      if(abs(x)>18 || abs(z)>18) return;
      ctx.drawImage(stamp,x-size*.32,z-size*.44,size,size*.96);
      ctx.globalAlpha=.40;
      ctx.drawImage(stamp,x+size*.12,z-size*.11,size,size*.76);
      ctx.globalAlpha=1;
    },
    texture:new T.CanvasTexture(canvas)
  };
}

function grass(group,canopy,shadows,seconds) {
  let seed=9172345;
  function rand() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  const atlas=grassAtlas(rand);
  const vertices=[],uv=[],attributes=[],index=[];
  function vertex(x,y,z,u,v,dry,shade,flex,level) {
    vertices.push(x,y,z);
    uv.push(u,v);
    attributes.push(dry,shade,flex,level);
  }
  function stalk(x,z,h,dry,shade) {
    const y=ground(x,z)-.008;
    const dir=rand()*2*PI, s=sin(dir), c=cos(dir);
    const width=.001+rand()*.004;
    const dx = -width*s, dz = width*c;
    const lean = (.08+.87*rand())*h;
    const k=vertices.length/3;
    const bx=x+c*lean*.27, bz=z+s*lean*.27;
    vertex(x+dx,y,z+dz,-1,0,dry,shade,0,0);
    vertex(x-dx,y,z-dz,-1,0,dry,shade,0,0);
    vertex(bx+.67*dx,y+h*.64,bz+.67*dz,-1,0,dry,shade,h*.38,.64);
    vertex(bx-.67*dx,y+h*.64,bz-.67*dz,-1,0,dry,shade,h*.38,.64);
    vertex(x+lean*c,y+h,z+lean*s,-1,0,dry,shade,h,1);
    index.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
  }
  function tuft(x,z,h,dry,shade,theta) {
    const tile=floor(rand()*16), u=(tile%4)*.25, v=floor(tile/4)*.25;
    const width=h*(.53+rand()*.42);
    const dx=width*cos(theta), dz=width*sin(theta);
    const k=vertices.length/3;
    for(let side=-1;side<=1;side+=2) {
      const sx=x+dx*side, sz=z+dz*side;
      const y=ground(sx,sz)-.014-h*.04;
      const tex=u+(side===1 ? .249 : .001);
      vertex(sx,y,sz,tex,v+.001,dry,shade,0,0);
      vertex(sx,y+h,sz,tex,v+.249,dry,shade,h,1);
    }
    index.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  function scatter(count,near,far) {
    for(let i=0;i<count;i++) {
      const angle=rand()*2*PI;
      const radius=Math.sqrt(lerp(near*near,far*far,rand()));
      const x=radius*sin(angle), z=-radius*cos(angle);
      const [density,green]=patch(x,z);
      const wheel=abs(abs(path(x,z))-.78);
      const track=lerp(smoothstep(wheel,.1,.53),1,smoothstep(radius,14,25));
      const cover=(.23+.77*density)*track;
      if(rand()>cover) continue;
      const patchHeight=.135+.26*density;
      const h=patchHeight*(.52+rand()*.89)*(.57+.43*track)*(1+.52*smoothstep(radius,8,25));
      const dry=unit(.93-green*.82+(rand()-.6)*.4);
      const shade=.72+rand()*.5;
      const theta=angle+(rand()-.5)*2.25;
      tuft(x,z,h,dry,shade,theta);
      if(rand()<.42) tuft(x,z,h*.84,dry,shade*.89,theta+1.4);
      if(radius<7.3){
        for(let k=0;k<2;k++) {
          stalk(x+.13*(rand()-.5),z+.13*(rand()-.5),h*(.33+.69*rand()),dry,shade*(.58+.57*rand()));
        }
      }
      shadows.stamp(x,z,h*.86);
    }
  }
  scatter(7060,.55,8.4);
  scatter(9500,8.4,16);
  scatter(11800,16,38);
  // Exposed stones along dry patches. Fold the small mounds into the
  // same buffers as the grass, with no extra draw per stone.
  for(let i=0;i<190;i++) {
    const theta=rand()*2*PI, r=2.1+rand()*9;
    const x=sin(theta)*r, z=cos(theta)*r;
    if(rand()<patch(x,z)[0]*.89) continue;
    const size=.016+.075*rand()**2;
    for(let j=0;j<3;j++){
      const sx=x+(j ? rand()-.5 : 0), sz=z+(j ? rand()-.5 : 0);
      const width=j ? size*(.31+.45*rand()) : size;
      const h=width*(.25+.52*rand());
      const y=ground(sx,sz);
      const shade=.48+rand()*.55;
      const k=vertices.length/3;
      vertex(sx-.18*width,y+h,sz,-2,0,shade,.91,0,0);
      for(let n=0;n<7;n++) {
        const a=theta+n*(2*PI/7);
        const radius=width*(1+.39*rand());
        const sun=.29-.17*cos(a)-.11*sin(a);
        const lip=radius*(.34+.43*rand());
        vertex(sx+lip*cos(a),y+h*(.55+.32*rand()),sz+.71*lip*sin(a),-2,0,shade,.39+sun,0,0);
        vertex(sx+radius*cos(a),y-.004,sz+.72*radius*sin(a),-2,0,shade,sun,0,0);
        const a0=k+1+n*2, a1=k+1+((n+1)%7)*2;
        index.push(k,a0,a1, a0,a0+1,a1, a1,a0+1,a1+1);
      }
      shadows.stamp(sx,sz,2.42*width);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('plant',new T.Float32BufferAttribute(attributes,4));
  geometry.setIndex(index);
  const material=new T.ShaderMaterial({
    uniforms:{canopy, seconds, atlas:{value:atlas}},
    side:T.DoubleSide,
    vertexShader:`
      uniform float seconds;
      attribute vec4 plant;
      varying vec2 coords;
      varying vec4 grass;
      varying vec3 p;
      void main(){
        p=position;
        coords=uv;
        grass=plant;
        float longWave = sin(dot(position.xz,vec2(1.8,1.14))-seconds*1.9);
        float gust = sin(dot(position.xz,vec2(3.7,-2.2))-seconds*3.1);
        p.xz += vec2(1.,.48)*plant.z*(.09+.073*longWave+.048*gust);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      ${lightShader}
      uniform sampler2D atlas;
      varying vec2 coords;
      varying vec4 grass;
      varying vec3 p;
      void main(){
        vec4 mask=texture2D(atlas,coords);
        if(coords.x<0.) mask=vec4(.75,.5,0.,1.);
        float d=length(cameraPosition-p);
        if(mask.a < mix(.25,.34,smoothstep(8.,35.,d))) discard;
        if(coords.x>0. && grass.w<.22 && mask.r<.79-grass.w*2.1) discard;
        float dry=clamp(grass.x+(mask.g-.5)*.57,0.,1.);
        float tip=clamp(grass.w*1.38,0.,1.);
        vec3 stalk=mix(vec3(.156,.161,.024),vec3(.52,.26,.059),dry);
        vec3 headlight=mix(vec3(.41,.39,.057),vec3(.93,.61,.21),dry);
        vec3 wheat=mix(stalk,headlight,tip*.36+mask.b*.35);
        float backlit=max(0.,dot(normalize(p-cameraPosition),normalize(vec3(-12.,8.,-6.))));
        float warm=backlit*backlit*tip;
        vec3 color=wheat*(.20+1.02*tip)*(.35+.82*mask.r)*grass.y;
        color*=1.+vec3(.60,.40,.13)*warm;
        if(coords.x < -1.5) color=vec3(.58,.34,.19)*grass.x*grass.y;
        color*=sunlight(p.xz-vec2(.9,.45)*p.y);
        color=mix(color,vec3(.43,.23,.075),.72*smoothstep(11.,34.,d));
        gl_FragColor=vec4(aerial(color,d),1.);
        #include <colorspace_fragment>
      }`
  });
  group.add(new T.Mesh(geometry,material));
}

export function createGround(group) {
  const canopy={value:treeShadows()}, seconds={value:0};
  const shadows=shadowField();
  grass(group,canopy,shadows,seconds);
  terrain(group,canopy,shadows.texture);
  return elapsed=>{seconds.value=elapsed;};
}
