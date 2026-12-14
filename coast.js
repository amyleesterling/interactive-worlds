import * as T from './vendor/three.module.min.js';
import {buildIsland, elevation, shoreDistances} from './island.js';
import {createOcean} from './ocean.js';

export const falls = new T.Vector3(0,24,-231);

function islandMaterial(panorama) {
  const canopy = new T.TextureLoader().load('assets/canopy.webp');
  canopy.colorSpace = T.SRGBColorSpace;
  canopy.wrapS = canopy.wrapT = T.MirroredRepeatWrapping;
  canopy.anisotropy = 4;
  return new T.ShaderMaterial({
    uniforms:{panorama:{value:panorama}, canopy:{value:canopy}},
    vertexShader:`
      attribute vec2 weights;
      varying vec2 photo, blend;
      varying vec3 point, surface;
      void main(){
        photo = uv;
        blend = weights;
        surface = normal;
        point = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 photo, blend;
      varying vec3 point, surface;
      uniform sampler2D panorama, canopy;
      void main(){
        vec3 n = normalize(surface);
        vec3 weight = pow(abs(n),vec3(4.));
        weight /= dot(weight,vec3(1.));
        vec3 detail = texture2D(canopy,point.yz/55.).rgb*weight.x
          + texture2D(canopy,point.xz/55.).rgb*weight.y
          + texture2D(canopy,point.xy/55.).rgb*weight.z;
        vec3 fine = texture2D(canopy,(point.xz+point.y*vec2(.3,.7))/13.).rgb;
        vec3 photoColor = texture2D(panorama,photo).rgb;
        // Preserve the reference's bands of rust, shade and emerald on
        // the sea-facing slope. Use triplanar detail on near and hidden faces.
        float front = blend.x;
        float dist = length(cameraPosition-point);
        float light = max(0.,dot(n,normalize(vec3(-.78,.5,.38))));
        float fleck = clamp(detail.g*3.4+.24*fine.g,0.,1.);
        float high = smoothstep(1.,12.,point.y);
        float vegetation = smoothstep(.18,.67,n.y+fleck*.26)*high;
        vec3 leaves = detail * vec3(1.25,.90,1.6) + vec3(.017,.039,.014);
        vec3 stone = mix(vec3(.047,.037,.034),vec3(.30,.142,.059),fleck);
        stone *= .74+.73*fine.g+.14*sin(point.y*2.1+fleck*2.);
        vec3 land = mix(stone,leaves,vegetation);
        vec3 projected = photoColor * (.53+fleck*.87+fine.g*.29);
        float tint = front*mix(.21,.79,smoothstep(20.,245.,dist))*smoothstep(1.,19.,point.y);
        land = mix(land,projected,tint);
        land *= .60 + light*.92 + .13*n.y;
        float wet = smoothstep(.0,.98,point.y);
        vec3 sand = vec3(.95,.72,.43) * (.64+.31*wet+.16*fine.g);
        float beach = smoothstep(.50,.9,blend.y)*(1.-smoothstep(1.55,2.3,point.y));
        land = mix(land,sand,beach);
        float haze = 1.-exp(-dist*dist*.00000085);
        gl_FragColor = vec4(mix(land,vec3(.39,.61,.86),haze),1.);
        #include <colorspace_fragment>
      }`
  });
}

// Use only open sky from the original panorama. The coastline itself lives
// on the island mesh, so a second island never appears behind it.
function openSky(map){
  const material = new T.ShaderMaterial({
    uniforms:{sky:{value:map}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 dir;
      uniform sampler2D sky;
      void main(){
        vec3 ray = normalize(dir);
        float height = max(0.,ray.y);
        float heading = atan(ray.x,-ray.z);
        float u = .017+.308*abs(fract(.12+heading/.88*.42/3.141593)*2.-1.);
        float v = .565+asin(height)/3.141593;
        vec3 high = texture2D(sky,vec2(u,min(v,.99))).rgb;
        high = mix(high,vec3(.031,.147,.53),smoothstep(.78,1.,height));
        vec3 color = mix(vec3(.39,.61,.86),high,smoothstep(0.,.08,height));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
  const dome = new T.Mesh(new T.SphereGeometry(4800,48,32),material);
  dome.renderOrder = -1;
  return dome;
}

function cascade(group,x,z,width,seconds){
  // The narrow lip follows the real cliff cross-section down to the pool.
  const verts = [], coords = [], faces = [];
  const height = elevation(x,z);
  let outward = z;
  for(let j=0;j<=72;j++){
    const t = j/72, y = T.MathUtils.lerp(height,1.5,t);
    while(elevation(x,outward)>y-.15 && outward<z+32) outward+=.2;
    const r = width*(.65+.46*t);
    const shift = .65*Math.sin(t*3.2);
    verts.push(x-r+shift,y,outward+.38,x+r+shift,y,outward+.38);
    coords.push(0,t,1,t);
    const k=j*2;
    if(j) faces.push(k-2,k-1,k,k,k-1,k+1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  geometry.setIndex(faces);
  group.add(new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{seconds},transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`
      varying vec2 flow;
      void main(){
        flow = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 flow;
      uniform float seconds;
      void main(){
        float x = flow.x+.03*sin(flow.y*12.-seconds*3.);
        float streak = .5+.26*sin(x*115.+flow.y*5.)+.18*sin(x*65.+flow.y*24.-seconds*9.);
        float spray = 1.-smoothstep(.18,.5,abs(x-.5));
        gl_FragColor = vec4(.81,.95,1.,spray*(.41+streak*.65));
        #include <colorspace_fragment>
      }`
  })));
  // A broken spray line spreads out from the base over the sand.
  const pool = new T.Mesh(new T.PlaneGeometry(width*5.5,width*4.9),new T.ShaderMaterial({
    uniforms:{seconds}, transparent:true, depthWrite:false,
    vertexShader:`
      varying vec2 p;
      void main(){
        p = uv*2.-1.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float seconds;
      void main(){
        float r = length(p)+.034*sin(p.x*16.)+.02*cos(p.y*22.);
        float wave = sin(49.*r-5.*seconds+2.*sin(p.y*16.));
        float fleck = sin(p.x*54.+seconds*2.7)*sin(p.y*68.-seconds*3.7);
        float broken = r+.024*wave+.035*fleck;
        float foam = 1.-smoothstep(.15,.46,broken)+.46*smoothstep(.56,.78,broken);
        vec3 water = mix(vec3(.013,.19,.22),vec3(.16,.57,.47),r);
        water += .033*wave+.02*fleck;
        gl_FragColor = vec4(mix(water,vec3(.82,.96,1.),foam),1.-smoothstep(.68,.87,broken));
        #include <colorspace_fragment>
      }`
  }));
  pool.rotation.x = -Math.PI/2;
  pool.position.set(x,1.77,outward+.7);
  pool.renderOrder = -1;
  group.add(pool);
  const rocks = new T.InstancedMesh(new T.DodecahedronGeometry(1,1),
    new T.MeshStandardMaterial({color:0x736859,roughness:1}),44);
  const rock = new T.Object3D();
  for(let i=0;i<rocks.count;i++){
    const a = i*2.4;
    const size = width*(.14+.27*Math.cos(i*5)**4);
    const radius = width*(2.31+.73*Math.sin(i*1.4)+.62*Math.cos(a*3));
    const rx = x+radius*Math.cos(a);
    const rz = outward+.7+.85*radius*Math.sin(a);
    rock.position.set(rx,Math.min(1.72,elevation(rx,rz))-.12,rz);
    rock.scale.set(size*1.5,size*.88,size);
    rock.rotation.set(.3*Math.sin(i),a,.5*Math.cos(i));
    rock.updateMatrix();
    rocks.setMatrixAt(i,rock.matrix);
    rocks.setColorAt(i,new T.Color().setScalar(.26+.48*Math.cos(i*3.5)**2));
  }
  group.add(rocks);
}

export function createCoast(scene, panorama, lead){
  const group = new T.Group();
  const sky = openSky(panorama);
  const clock = {value:0};
  const geometry = buildIsland();
  const land = new T.Mesh(geometry,islandMaterial(panorama));
  group.add(land,sky);
  const ocean = createOcean(group,shoreDistances(),lead);
  cascade(group,falls.x,-238,2.15,clock);
  cascade(group,205,-240,1.45,clock);
  scene.add(group);
  return {
    group,
    update(position,time){
      sky.position.copy(position);
      clock.value = time;
      ocean(position,time);
    }
  };
}
