import * as T from '../vendor/three.module.min.js';
import { treeShadows, pool, kopjes } from './trees.js';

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

// The guided route leaves a pair of tyre tracks through the grass.
const ring = 15;
const waterline=-.28;
const shore=(x,z)=>hypot(x-pool.x,z-pool.z)+.52*sin(.8*x+.33*z)+.29*cos(1.21*z-.43*x);
function path(x,z) {
  return hypot(x-ring,z)-ring + .11*sin(.45*z+.28*x)+.07*sin(1.28*z-.85*x);
}
export function ground(x,z) {
  const d = hypot(x-ring,z);
  const y=.011*(noise(x*1.1,z*1.1)-.5)
    + smoothstep(d,28,45)*((noise(x*.09,z*.09)-.45)*.39+.15*(noise(x*.26,z*.26)-.5))
    + smoothstep(d,31,61)*1.65*(noise(x*.033,z*.033)-.46)
    + smoothstep(d,81,94)*(1.1+noise(x*.055,z*.055)*1.5);
  if(abs(x-pool.x)>19 || abs(z-pool.z)>19) return y;
  const r=shore(x,z);
  const bank=waterline+.58*(smoothstep(r,5,12)-.5);
  return lerp(bank,y,smoothstep(r,11,18));
}

// Correlated density, moisture and length. A grass clump gets the same
// local soil conditions as the terrain immediately underneath.
function patch(x,z) {
  const a = noise(x*.25-9, z*.3+8);
  const b = noise(x*.86+20, z*1.1-17);
  const c = noise(x*2.1, z*2.1);
  const density = unit(1.5*a + .84*b + .61*c - .82);
  const green = unit(1.36*noise(x*.45, z*.42) + .59*b + .38*a - .79);
  const oasis = 1-smoothstep(hypot(x-pool.x,z-pool.z),10,19);
  return [density,unit(green+oasis*.42)];
}

// Normalized response to dawn light. The distant grass merges into the
// illustrated horizon; all geometry within the turnout stays opaque.
const lightShader = `
  uniform sampler2D canopy;
  uniform vec2 day;
  float sunlight(vec2 p) {
    return texture2D(canopy, (p-vec2(${ring}.,0.))/192.+.5).r;
  }
  vec3 aerial(vec3 c, float d) {
    float haze = 1.-exp(-d*d*.000081);
    vec3 tint=vec3(1.)+vec3(.035,.17,.32)*day.x-vec3(.145,.49,.64)*day.y;
    vec3 horizon=vec3(.78,.58,.32)+vec3(-.19,.16,.44)*day.x+vec3(.04,-.28,-.23)*day.y;
    return mix(c*tint,horizon,haze);
  }
`;

function terrain(group, canopy, shadows, seconds, sky) {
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
  // Keep the full driving area densely sampled. Stretch the final bands
  // beyond the boundary so no part of the mesh edge can reach the horizon.
  const half=88;
  const coord = k => {
    const t = k-half;
    return t+Math.sign(t)*Math.max(0,abs(t)-80)**2*1.4;
  };
  const mesh = new T.PlaneGeometry(1,1,half*2,half*2);
  const pos = mesh.attributes.position;
  for(let j=0; j<=half*2; j++) {
    for(let i=0; i<=half*2; i++) {
      const x=ring+coord(i), z=coord(j), k=i+j*(half*2+1);
      pos.setXYZ(k, x,ground(x,z),z);
      mesh.attributes.uv.setXY(k, ...patch(x,z));
    }
  }
  mesh.computeVertexNormals();
  const surface = new T.Mesh(mesh, new T.ShaderMaterial({
    uniforms:{soil:soilMap, canopy, shadows:{value:shadows}},
    transparent:true, depthWrite:true,
    vertexShader:`
      varying vec3 p, ray;
      varying vec2 habitat;
      varying float slope;
      void main(){
        p = position;
        habitat = uv;
        slope = dot(normal,normalize(vec3(-12.,8.,-6.)));
        vec4 view = modelViewMatrix * vec4(p,1.);
        ray = view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader:`
      ${lightShader}
      varying vec3 p, ray;
      varying vec2 habitat;
      varying float slope;
      uniform sampler2D soil, shadows;
      void main() {
        vec2 q = p.xz;
        float d = length(ray);
        mat2 twist = mat2(.8,.6,-.6,.8);
        vec3 close = texture2D(soil,q/4.8).rgb;
        vec3 broad = texture2D(soil,twist*q/13.7).rgb;
        vec3 micro = texture2D(soil,q/1.44).rgb;
        vec3 detail = mix(close,broad,.28)+.28*(micro-.2);
        float rough = clamp(dot(detail,vec3(.66,.8,.32)),.0,1.);
        vec2 radial = q - vec2(${ring}.,0.);
        float track = abs(length(radial)-${ring}.+.11*sin(.45*q.y+.28*q.x)+.07*sin(1.28*q.y-.85*q.x));
        float rut = abs(track-.78)+(.5-rough)*.11;
        float wheel = 1.-smoothstep(.09,.32,rut);
        float lip = smoothstep(.20,.32,rut)*(1.-smoothstep(.32,.46,rut));
        float path = 1.-smoothstep(.94,2.22,track+(.5-rough)*.69);
        vec3 dust = vec3(.55,.251,.103)*(.44+.68*rough+.31*micro.r);
        vec3 straw = mix(vec3(.64,.39,.114),vec3(.192,.187,.035),habitat.y);
        vec3 field = mix(detail * vec3(.90,.89,.75), straw*(.34+rough), .22+habitat.x*.57);
        vec3 land = mix(field,dust,path*.53+.44*wheel);
        land *= 1.+.39*wheel-.085*lip;
        land *= .78+.43*slope;
        float wet=(1.-smoothstep(-.28,-.045,p.y))*(1.-smoothstep(9.,12.,length(q-vec2(${pool.x}.,${pool.z}.))));
        land=mix(land,detail*.38,wet);
        land *= sunlight(q)*(.27+.73*texture2D(shadows,radial/192.+.5).r);
        float far = smoothstep(23.,59.,d);
        land = mix(land,vec3(.49,.26,.08)*(.74+.44*broad.r+.17*habitat.x),far);
        gl_FragColor = vec4(aerial(land,d),1.-smoothstep(46.,85.,d));
        #include <colorspace_fragment>
      }`
  }));
  surface.name='Rutted savanna track';
  surface.renderOrder=-20;
  group.add(surface);
  landmarks(group,soilMap,canopy,seconds,sky);
}

// Blade masks for middle-distance tussocks. Each tile holds a different
// wind-combed tuft. The grayscale channels encode tip light and dry straw.
function grassAtlas(rand) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const ctx = sheet.getContext('2d',{willReadFrequently:true});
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
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='white';
  ctx.fillRect(0,0,1536,1536);
  const scale=canvas.width/192;
  ctx.setTransform(scale,0,0,-scale,768-ring*scale,768);
  const stamp=document.createElement('canvas');
  stamp.width=stamp.height=64;
  const c=stamp.getContext('2d',{willReadFrequently:true});
  const falloff=c.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0,'#0009'); falloff.addColorStop(.34,'#0005');
  falloff.addColorStop(1,'#0000');
  c.fillStyle=falloff;
  c.fillRect(0,0,64,64);
  return {
    stamp(x,z,h) {
      const size=1.68*h;
      if(abs(x-ring)>94 || abs(z)>94) return;
      ctx.drawImage(stamp,x-size*.32,z-size*.44,size,size*.96);
      ctx.globalAlpha=.40;
      ctx.drawImage(stamp,x+size*.12,z-size*.11,size,size*.76);
      ctx.globalAlpha=1;
    },
    texture:new T.CanvasTexture(canvas)
  };
}

function grass(group,canopy,shadows,seconds,clearing) {
  let seed=9172345;
  function rand() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  const atlas=grassAtlas(rand);
  const vertices=[],uv=[],attributes=[];
  // Each tile has its own indices and shares all GPU vertex buffers.
  const tiles=new Map(), width=32;
  let index;
  function tile(x,z) {
    const cx=width*(floor((x-ring)/width)+.5)+ring;
    const cz=width*(floor(z/width)+.5);
    const id=cx*256+cz;
    if(!tiles.has(id)) tiles.set(id,{cx,cz,indices:[]});
    index=tiles.get(id).indices;
  }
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
      const x=ring+radius*sin(angle), z=-radius*cos(angle);
      const margin=shore(x,z);
      if(margin<9) continue;
      const [density,green]=patch(x,z);
      const offset=abs(path(x,z));
      const wheel=abs(offset-.78);
      const track=smoothstep(wheel,.25,.52)*(.10+.90*smoothstep(offset,.97,2.14));
      const cover=(.23+.77*density)*track;
      if(rand()>cover) continue;
      // Short grazed grass around the hide, with irregular edges.
      const coverHeight=clearing ? lerp(.32,1,smoothstep(
        hypot((x-clearing.x)*1.32,z-clearing.z)+.4*density,3.1,4.4)) : 1;
      const patchHeight=(.15+.27*density)*coverHeight;
      const h=patchHeight*(.52+rand()*.89)*(.57+.43*track)*(1+.52*smoothstep(offset,6,21))*(1+.52*(1-smoothstep(margin,10,13)));
      const dry=unit(.93-green*.82+(rand()-.6)*.4);
      const shade=.72+rand()*.5;
      // Crossing tufts retain their silhouettes from both sides of the loop.
      const theta=angle+(rand()-.5)*PI;
      tile(x,z);
      tuft(x,z,h,dry,shade,theta);
      if(rand()<.44) tuft(x,z,h*.84,dry,shade*.89,theta+1.4);
      // Lone blades in the verge break up the edges of the grass cards.
      if(offset<5.6 && i%2===0) {
        stalk(x+.13*(rand()-.5),z+.13*(rand()-.5),h*(.33+.69*rand()),dry,shade*(.58+.57*rand()));
      }
      shadows.stamp(x,z,h*.86);
    }
  }
  // The short roadside grass gives way to larger open-field tussocks.
  scatter(20000,ring-5.6,ring+5.6);
  scatter(1750,0,ring-5.6);
  scatter(6200,ring+5.6,28);
  scatter(8500,28,48);
  scatter(35600,48,96);
  // Reeds at the waterline.
  for(let i=0;i<950;i++){
    const a=rand()*2*PI, r=8.2+rand()*1.85;
    const x=pool.x+r*sin(a),z=pool.z+r*cos(a);
    if(shore(x,z)<8.45 || noise(x*.58,z*.58)>.4) continue;
    tile(x,z);
    tuft(x,z,.35+rand()*.8,.18+.34*rand(),1.1,a+rand());
  }
  // Exposed stones along dry patches. Fold the small mounds into the
  // same buffers as the grass, with no extra draw per stone.
  for(let i=0;i<190;i++) {
    const theta=rand()*2*PI, r=ring+(rand()-.5)*11;
    const x=ring+sin(theta)*r, z=cos(theta)*r;
    if(rand()<patch(x,z)[0]*.89) continue;
    tile(x,z);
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
  // Local cover for the hide. Use the field's atlas, wind and shading.
  for(const [cx,cz,height,radius] of clearing?.tussocks||[]){
    for(let i=0;i<64;i++){
      const a=i*2.4,r=radius*Math.sqrt(rand());
      const x=cx+r*cos(a),z=cz+.53*r*sin(a);
      const h=height*(1.26-.51*r/radius)*(.85+.38*rand());
      tile(x,z);
      tuft(x,z,h,.42+.47*rand(),.85+.31*rand(),a);
      stalk(x,z,h*.92,.8,1);
      shadows.stamp(x,z,h*.6);
    }
  }
  const position=new T.Float32BufferAttribute(vertices,3);
  const coords=new T.Float32BufferAttribute(uv,2);
  const plants=new T.Float32BufferAttribute(attributes,4);
  const material=new T.ShaderMaterial({
    uniforms:{canopy, seconds, atlas:{value:atlas}},
    side:T.DoubleSide,
    vertexShader:`
      uniform float seconds;
      uniform vec2 day;
      attribute vec4 plant;
      varying vec2 coords;
      varying vec4 grass;
      varying vec3 p, ray;
      void main(){
        p=position;
        coords=uv;
        grass=plant;
        float longWave = sin(dot(position.xz,vec2(1.8,1.14))-seconds*1.9);
        float gust = sin(dot(position.xz,vec2(3.7,-2.2))-seconds*3.1);
        float sweep=sin(.49*p.x+.21*p.z-seconds*.94+.24*sin(.8*p.z));
        float intensity=1.+.26*day.x-.24*day.y;
        p.xz += vec2(1.,.48)*plant.z*intensity*(.083+.073*longWave+.039*gust+.143*sweep);
        p.y-=plant.z*.032*sweep*sweep;
        grass.y*=1.+.095*sweep*plant.w;
        // Keep lighting and shadow coordinates attached to the landscape.
        // Transform the eye vector back to local space (rigid yaw only).
        vec4 view = modelViewMatrix*vec4(p,1.);
        // Shrink distant tussocks before skipping rasterization.
        float fade=smoothstep(34.,52.,length(view.xyz));
        view.xyz-=modelViewMatrix[1].xyz*fade*(plant.w+.3);
        ray = view.xyz*mat3(modelViewMatrix);
        gl_Position = projectionMatrix*view;
      }`,
    fragmentShader:`
      ${lightShader}
      uniform sampler2D atlas;
      varying vec2 coords;
      varying vec4 grass;
      varying vec3 p, ray;
      void main(){
        vec4 mask=texture2D(atlas,coords);
        if(coords.x<0.) mask=vec4(.75,.5,0.,1.);
        float d=length(ray);
        if(mask.a < mix(.25,.34,smoothstep(8.,35.,d))) discard;
        if(coords.x>0. && grass.w<.22 && mask.r<.79-grass.w*2.1) discard;
        float dry=clamp(grass.x+(mask.g-.5)*.57,0.,1.);
        float tip=clamp(grass.w*1.38,0.,1.);
        vec3 stalk=mix(vec3(.156,.161,.024),vec3(.52,.26,.059),dry);
        vec3 headlight=mix(vec3(.41,.39,.057),vec3(.93,.61,.21),dry);
        vec3 wheat=mix(stalk,headlight,tip*.36+mask.b*.35);
        float backlit=max(0.,dot(normalize(ray),normalize(vec3(-12.,8.,-6.))));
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
  for(const t of tiles.values()){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',position);
    geometry.setAttribute('uv',coords);
    geometry.setAttribute('plant',plants);
    geometry.setIndex(t.indices);
    geometry.boundingSphere=new T.Sphere(new T.Vector3(t.cx,0,t.cz),width*.71+3);
    t.mesh=new T.Mesh(geometry,material);
    t.mesh.name='Savanna grass and stones';
    group.add(t.mesh);
    delete t.indices;
  }
  return ()=>{
    const a=group.rotation.y, {x,z}=group.position;
    const px=-x*cos(a)+z*sin(a), pz=-z*cos(a)-x*sin(a);
    for(const t of tiles.values()){
      const dx=Math.max(0,abs(px-t.cx)-width*.5);
      const dz=Math.max(0,abs(pz-t.cz)-width*.5);
      t.mesh.visible=dx*dx+dz*dz<55*55;
    }
  };
}

export function createGround(group,sky,clearing) {
  const canopy={value:treeShadows()}, seconds={value:0};
  const shadows=shadowField();
  const cull=grass(group,canopy,shadows,seconds,clearing);
  terrain(group,canopy,shadows.texture,seconds,sky);
  return elapsed=>{seconds.value=elapsed;cull();};
}

// The ground mesh cuts the water surface into an irregular shoreline.
// A moving reflection and ripple highlights fit in one draw without a
// second scene render, including in stereo.
function landmarks(group,soil,canopy,seconds,sky){
  if(!sky){
    sky=new T.TextureLoader().setCrossOrigin(undefined).load('assets/dawn.webp');
    sky.colorSpace=T.SRGBColorSpace;
  }
  const water=new T.Mesh(
    new T.PlaneGeometry(21,21).rotateX(-PI/2),
    new T.ShaderMaterial({
      uniforms:{seconds,soil,canopy,sky:{value:sky}},
      transparent:true,
      vertexShader:`
        varying vec3 p, ray;
        void main(){
          p=position;
          vec4 view=modelViewMatrix*vec4(p,1.);
          ray=view.xyz*mat3(modelViewMatrix);
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        ${lightShader}
        uniform float seconds;
        uniform sampler2D soil,sky;
        varying vec3 p, ray;
        void main(){
          vec2 q=p.xz;
          vec2 world=q+vec2(${pool.x}.,${pool.z}.);
          vec3 v=normalize(ray);
          float breeze=sin(q.y*34.+q.x*7.+seconds*2.6+sin(q.x*3.))*cos(q.x*14.-q.y*6.+seconds*1.9);
          float wave=texture2D(soil,q*vec2(.12,.41)+vec2(.03,.045)*seconds).r
                    -texture2D(soil,q*vec2(.11,.26)-vec2(.013,.04)*seconds).r;
          float incidence=clamp(-v.y+.28*wave+.035*breeze,0.,1.);
          float fresnel=pow(1.-incidence,3.);
          float glow=pow(max(0.,dot(normalize(v.xz),normalize(vec2(-2.,-1.)))),6.);
          float u=fract(.266+atan(v.x,-v.z)/6.2831853+wave*.022);
          float altitude=.459+asin(incidence)*.344;
          vec3 clouds=texture2D(sky,vec2(u,altitude)).rgb;
          if(u>.88) clouds=mix(clouds,texture2D(sky,vec2(1.-u,altitude)).rgb,smoothstep(.88,1.,u));
          vec3 water=mix(vec3(.04,.19,.16),vec3(.30,.24,.12),smoothstep(5.4,8.8,length(q)+wave));
          clouds=mix(clouds,vec3(.32,.57,.88)+clouds*.54,day.x);
          clouds=mix(clouds,clouds*vec3(1.2,.4,.26)+vec3(.23,.047,.031),day.y);
          vec3 rgb=mix(water,clouds,.27+.67*fresnel);
          rgb*=sunlight(world)*(.96+.21*wave+.063*breeze);
          rgb+=glow*vec3(1.,.8,.43)*smoothstep(.24,.47,wave+.095*breeze);
          gl_FragColor=vec4(aerial(rgb,length(ray)),1.);
          #include <colorspace_fragment>
        }`
    })
  );
  water.position.set(pool.x,waterline,pool.z);
  water.name='Waterhole';
  water.renderOrder=-18;
  group.add(water);

  // Weathered granite blocks. Pile a few satellite boulders against the
  // central one, keeping all their footprints inside the collision disc.
  const points=[],colors=[];
  const stone=new T.IcosahedronGeometry(1,3);
  let n=0;
  const rand=()=>hash(n++,2234);
  for(const {x,z,r,h} of kopjes){
    for(let i=0;i<10;i++){
      const a=i*2.4, size=i?.13+rand()*.23:.61;
      const reach=i?r*(.92-size):0;
      const sx=x+reach*cos(a),sz=z+reach*sin(a),y=ground(sx,sz);
      const height=h*(i?size*(.48+rand()*.95):1);
      const w=r*size, depth=w*(.64+.33*rand()), tone=.79+.38*rand();
      const base=stone.attributes.position;
      for(let j=0;j<base.count;j++) {
        const px=base.getX(j),py=base.getY(j),pz=base.getZ(j);
        const shape=.83+.27*noise(px*3+sx,pz*3+sz+py);
        const rx=px*w*shape,rz=pz*depth*shape;
        points.push(sx+rx*cos(a)-rz*sin(a), y+height*(py*.88+.11*px)*shape, sz+rx*sin(a)+rz*cos(a));
        colors.push(tone*(.55+.45*Math.max(0,py)));
      }
    }
  }
  stone.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('tint',new T.Float32BufferAttribute(colors,1));
  geometry.computeVertexNormals();
  const rocks=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{soil,canopy},
    vertexShader:`
      attribute float tint;
      varying vec3 p;
      varying float light,d;
      void main(){
        p=position;
        light=tint*(.47+.94*max(.0,dot(normal,normalize(vec3(-1.5,1.,-.75)))));
        vec4 view=modelViewMatrix*vec4(p,1.);
        d=length(view.xyz);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform sampler2D soil;
      ${lightShader}
      varying vec3 p;
      varying float light,d;
      void main(){
        vec3 patina=texture2D(soil,p.xy*.34+p.z*vec2(.14,.08)).rgb;
        float grain=texture2D(soil,p.zy*.76+p.x*vec2(.43,.06)).r;
        vec3 rock=vec3(.48,.32,.21)*(.58+grain*.58)+patina*.42;
        vec3 rgb=aerial(rock*light,d);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  }));
  rocks.name='Granite outcrops';
  group.add(rocks);
}
