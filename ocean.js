import * as T from './vendor/three.module.min.js';

// A repeating wave tile. RG holds slopes, B a broad wash and A broken
// ridges for spray. Baking once keeps the same shader affordable on phones.
function waveTile() {
  const size = 256;
  const field = new Float32Array(size * size);
  const pixels = new Uint8Array(size * size * 4);
  let seed = 998;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - .5;
  };
  const ease = t => t * t * (3 - 2 * t);
  const {lerp,clamp} = T.MathUtils;
  for (let n = 4; n <= 128; n *= 2) {
    const values = Float32Array.from({length:n*n}, random);
    const amplitude = (4/n)**.7;
    for (let y = 0; y < size; y++) {
      const v = y*n/size;
      const row = Math.floor(v);
      const next = ((row+1)%n)*n;
      const fy = ease(v-row);
      for (let x = 0; x < size; x++) {
        const u = x*n/size;
        const col = Math.floor(u);
        const right = (col+1)%n;
        const fx = ease(u-col);
        const a = lerp(values[row*n+col],values[row*n+right],fx);
        const b = lerp(values[next+col],values[next+right],fx);
        field[y*size+x] += amplitude*lerp(a,b,fy);
      }
    }
  }
  const value = (x,y) => field[((y+size)%size)*size + (x+size)%size];
  const encode = x => 255*clamp(.5+x,0,1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4*(y*size+x);
      const slopeX = value(x+1,y)-value(x-1,y);
      const slopeY = value(x,y+1)-value(x,y-1);
      pixels[i] = encode(3.2*slopeX);
      pixels[i+1] = encode(3.2*slopeY);
      pixels[i+2] = encode(.84*value(x,y));
      pixels[i+3] = 255*Math.exp(-18*Math.abs(value(x,y)-value(x+8,y-7)));
    }
  }
  const tile = new T.DataTexture(pixels, size, size);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.needsUpdate = true;
  return tile;
}

export function createOcean(scene, distanceMap, lead) {
  const material = new T.ShaderMaterial({
    uniforms:{
      shore:{value:distanceMap},
      waves:{value:waveTile()},
      seconds:{value:0},
      bird:{value:lead.position},
      course:{value:new T.Vector3()}
    },
    vertexShader:`
      varying vec3 sea;
      void main() {
        sea = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(sea,1.);
      }`,
    fragmentShader:`
      varying vec3 sea;
      uniform sampler2D shore;
      uniform sampler2D waves;
      uniform float seconds;
      uniform vec3 bird,course;

      void main() {
        vec2 p = sea.xz;
        vec3 eye = normalize(cameraPosition - sea);
        float range = length(cameraPosition - sea);
        vec2 uv = (p + vec2(640.,960.))/1280.;
        float beach = 100.*texture2D(shore,uv).r;

        // Cross the long swells with two wind-driven, shorter wave trains.
        mat2 twist = mat2(.8,.6,-.6,.8);
        vec4 swell = texture2D(waves,p/vec2(107.,64.)+seconds*vec2(-.009,.034));
        vec4 chop = texture2D(waves,twist*p/vec2(27.,14.)+seconds*vec2(.023,.061));
        vec4 ripple = texture2D(waves,p/vec2(8.,4.8)+seconds*vec2(-.054,.090));
        vec2 slope = .28*(swell.rg-.5)+.46*(chop.rg-.5)*twist+.44*(ripple.rg-.5);
        vec3 normal = normalize(vec3(slope.x,1.,slope.y));
        float facing = clamp(dot(normal,eye),0.,1.);

        // Maps of sand, shoals and dark reef stay anchored to the seabed.
        vec2 bed = p + slope*1.8;
        float sand = texture2D(waves,twist*bed/131.).b;
        float reef = texture2D(waves,bed/36.).b;
        float shelf = max(0.,beach*(1.31-.72*sand) + (reef-.5)*min(22.,beach*.65));
        float shoal = (1.-smoothstep(8.,77.,shelf))*(1.-smoothstep(68.,100.,beach));
        float lagoon = 1.-smoothstep(0.,35.,shelf);
        vec3 water = mix(vec3(.001,.048,.204),vec3(.001,.241,.318),shoal);
        water = mix(water,vec3(.046,.61,.514),lagoon);
        water *= (.84+.28*swell.b+.32*slope.y) * (1.+shoal*(sand+.56*reef-.80));
        water += vec3(.34,.21,.08) * (1.-smoothstep(0.,6.,shelf));

        // The sky fills grazing angles. Fine facets flash in the sun path.
        vec3 sun = normalize(vec3(-.78,.5,.38));
        vec3 mirror = reflect(-eye,normal);
        vec3 sky = mix(vec3(.45,.67,.95),vec3(.08,.33,.72),smoothstep(0.,.7,mirror.y));
        float fresnel = .017+.43*pow(1.-facing,4.);
        water = mix(water,sky,fresnel);
        float glint = max(0.,dot(mirror,sun));
        water += vec3(1.,.81,.58)*(.21*pow(glint,15.)+1.8*pow(glint,125.)+3.*pow(glint,525.));

        // The incoming breakers curl around the measured coastline, with
        // interrupted outer crests and a narrower strip of trailing foam.
        float surge = beach + (swell.b-.5)*5.6 + (chop.b-.5)*1.9;
        float breaker = .5+.5*cos(.69*surge+seconds*1.7);
        float edge = 1.-smoothstep(.5,4.6,surge);
        float lace = .44*chop.a+.32*ripple.a+.32*ripple.b;
        float surf = (1.-smoothstep(1.,22.,beach))*smoothstep(.76,1.2,breaker+lace-.34);
        float foam = clamp(edge*(.64+lace)+surf*smoothstep(.23,.75,sand),0.,1.);
        water = mix(water,vec3(.86,.97,1.),foam);
        // A soft silhouette travels over the swells only during low passes.
        // Project it along the sun and break it up with the surface slopes.
        if(bird.y<6.){
          vec2 shadow = p-bird.xz+sun.xz*(bird.y/sun.y)+.22*slope;
          vec2 dir = normalize(course.xz);
          float along = dot(shadow,dir);
          float span = abs(dot(shadow,vec2(-dir.y,dir.x)));
          float blur = .025+.028*bird.y;
          float body = length(vec2(along*.33,span))-.067;
          float wing = max(span-.64,abs(along+.30*span*span)-(.10-.095*span));
          float shade = 1.-smoothstep(-blur,blur,min(body,wing));
          water *= 1.-.46*shade*(1.-smoothstep(2.,6.,bird.y));
        }
        float haze = smoothstep(310.,3400.,range);
        gl_FragColor = vec4(mix(water,vec3(.39,.61,.86),haze),1.);
        #include <colorspace_fragment>
      }`
  });
  const geometry = new T.PlaneGeometry(8300,8300);
  geometry.rotateX(-Math.PI/2);
  const ocean = new T.Mesh(geometry,material);
  scene.add(ocean);
  return (cameraPosition, timeSeconds) => {
    ocean.position.set(cameraPosition.x,0,cameraPosition.z);
    material.uniforms.seconds.value = timeSeconds;
    material.uniforms.course.value.set(1,0,0).applyQuaternion(lead.quaternion);
  };
}
