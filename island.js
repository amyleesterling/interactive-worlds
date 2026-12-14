import * as T from './vendor/three.module.min.js';

const {smoothstep, lerp, clamp} = T.MathUtils;

// Cross sections traced from the island in the 1774 x 887 panorama.
// Each row: world x, photo x, photo skyline y, photo shore y, distance
// to shore from the starting line, summit height. Depth is interpretive.
const sections = [
  [-448, 694, 380, 395, 449,  0],
  [-408, 738, 364, 401, 386, 62],
  [-350, 815, 342, 415, 320, 91],
  [-316, 871, 331, 430, 332,112],
  [-285, 911, 340, 442, 302, 83],
  [-240, 946, 341, 462, 262,128],
  [-212, 977, 334, 505, 221,145],
  [-172,1016, 320, 515, 259,127],
  [-134,1059, 299, 529, 235,164],
  [-109,1080, 294, 551, 184,150],
  [ -80,1114, 289, 548, 197,126],
  [ -48,1155, 266, 566, 149,176],
  [ -30,1180, 258, 565, 169,157],
  [   0,1215, 251, 563, 211,136],
  [  32,1253, 240, 567, 224,175],
  [  65,1294, 232, 589, 191,202],
  [  98,1330, 259, 628, 133,170],
  [ 133,1380, 271, 642, 116,126],
  [ 166,1420, 269, 626, 153,105],
  [ 204,1468, 251, 621, 202,149],
  [ 245,1512, 263, 621, 218,171],
  [ 278,1554, 269, 647, 186,154],
  [ 310,1580, 276, 671, 162,130],
  [ 363,1644, 301, 692, 140,116],
  [ 410,1700, 340, 698, 183, 75],
  [ 448,1739, 374, 692, 385,  0]
];

const cell = 2;
const left = -450, front = -90;
const width = 451, depth = 291;
const grid = new Float32Array(width*depth);

// Lattice noise varying from -1 to 1. Ridged octaves break up the
// silhouette without changing the hand-placed bays and summits.
function hash(x,z) {
  let n = Math.imul(x,374761393) + Math.imul(z,668265263);
  n = Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/2147483648 - 1;
}
function noise(x,z) {
  const i = Math.floor(x), j = Math.floor(z);
  const fx = smoothstep(x-i,0,1), fz = smoothstep(z-j,0,1);
  return lerp(lerp(hash(i,j),hash(i+1,j),fx),lerp(hash(i,j+1),hash(i+1,j+1),fx),fz);
}

function section(x) {
  let i = 1;
  while(i<sections.length-1 && x>sections[i][0]) i++;
  const a = sections[i-1], b = sections[i];
  const t = clamp((x-a[0])/(b[0]-a[0]),0,1);
  const c = a.map((v,k)=>lerp(v,b[k],t));
  const coast = lerp(a[4],b[4],smoothstep(t,0,1));
  const beach = Math.max(1-smoothstep(Math.abs(x-26),29,54),
    1-smoothstep(Math.abs(x-229),32,58),1-smoothstep(Math.abs(x+170),11,28));
  const shore = coast+(1-.82*beach)*(noise(x/11,0)*5+noise(x/3,87)*2);
  const end = smoothstep(Math.abs(x),395,448);
  const back = lerp(568+49*noise(x/69,9)+21*noise(x/29,6),shore+4,end);
  const ridge = lerp(shore,back,.5+.08*noise(x/64,2));
  return {photoX:c[1],top:c[2],base:c[3],shore,back,ridge,peak:c[5],beach};
}

function terrain(x,d,c) {
  const ahead = d<c.ridge;
  const inland = Math.min(d-c.shore,c.back-d);
  const sand = ahead ? c.beach : .25;
  if(c.peak<=0) return -12;
  // Continue the beach gradient through sea level. An abrupt depth
  // change here would make the waterline follow the 2 m grid.
  if(inland<=0) return Math.max(-12,inland*lerp(1,.095,sand));
  const edge = inland-16*sand;
  // Measure each face from its own coast so both reach the same height
  // at the crest, even if the ridgeline is off center.
  const run = ahead ? c.ridge-c.shore : c.back-c.ridge;
  const t = clamp(1-Math.abs(c.ridge-d)/Math.max(5,run-16*sand),0,1);
  const cliff = smoothstep(edge,0,16+6*noise(x/27,22));
  const lip =  .28 + .13*noise(x/34,1);
  const slope = lerp(lip*cliff,1,Math.pow(t,1.37)*(.84+.16*smoothstep(t,0,1)));
  const fold = x+19*noise(x/78,d/110)+.14*d;
  const flutes = .18*Math.abs(noise(fold/23,d/112)) + .1*Math.abs(noise(fold/9,d/58));
  const erosion = .085*noise(x/24,d/32)+.035*noise(x/8,d/17)+.012*noise(x/3,d/5);
  const relief = (.09-flutes+erosion)*smoothstep(edge,0,22);
  const floor = Math.min(1.7,inland*.095)+.2*noise(x/8,d/4)*smoothstep(inland,0,3);
  return Math.max(floor,(slope+relief)*c.peak+floor);
}

export function elevation(x,z) {
  const u = (x-left)/cell, v = (front-z)/cell;
  if(u<0 || v<0 || u>=width-1 || v>=depth-1) return 0;
  const i = Math.floor(u), j = Math.floor(v), a = i+j*width;
  const dx = u-i, dz = v-j;
  // Same diagonal as the rendered triangles, including very steep ledges.
  if(dx+dz<1) return grid[a]+dx*(grid[a+1]-grid[a])+dz*(grid[a+width]-grid[a]);
  return grid[a+width+1]*(dx+dz-1)+grid[a+width]*(1-dx)+grid[a+1]*(1-dz);
}

export function buildIsland() {
  const mesh = new T.BufferGeometry();
  const positions = new Float32Array(width*depth*3);
  const uv = new Float32Array(width*depth*2);
  const weights = new Float32Array(width*depth*2);
  const indices = [];
  for(let i=0;i<width;i++){
    const x = left+i*cell;
    const c = section(x);
    for(let j=0;j<depth;j++){
      const d = j*cell-front, k = j*width+i;
      const h = terrain(x,d,c);
      grid[k] = h;
      positions.set([x,h,-d],k*3);
      const fraction = clamp(.67*h/Math.max(16,c.peak)+.33*(d-c.shore)/(c.ridge-c.shore),0,1);
      const photoY = lerp(c.base-4,c.top+3,fraction);
      uv.set([c.photoX/1774,1-photoY/887],k*2);
      weights.set([1-smoothstep(d-c.ridge,-12,34),c.beach],k*2);
      if(i===0 || j===0) continue;
      const a = k-width-1;
      if(Math.max(grid[a],grid[a+1],grid[a+width],h)>-2){
        indices.push(a,a+1,a+width,a+1,k,a+width);
      }
    }
  }
  mesh.setAttribute('position',new T.BufferAttribute(positions,3));
  mesh.setAttribute('uv',new T.BufferAttribute(uv,2));
  mesh.setAttribute('weights',new T.BufferAttribute(weights,2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  mesh.computeBoundingSphere();
  return mesh;
}

// Two-pass chamfer distance to the actual dry triangles, in 2 m pixels.
// A shared field keeps the breaking waves registered with the shoreline.
export function shoreDistances() {
  const size = 640;
  const dist = new Float32Array(size*size).fill(100);
  for(let j=0;j<depth;j++){
    const row = (front-j*cell+960)/2;
    for(let i=0;i<width;i++){
      if(grid[j*width+i]>0) dist[row*size+(left+640)/2+i] = 0;
    }
  }
  for(const step of [1,-1]){
    const stride = step*size;
    const start = step===1 ? size+1 : dist.length-size-2;
    for(let i=start;i>=size+1 && i<dist.length-size-1;i+=step){
      dist[i] = Math.min(dist[i],dist[i-step]+2,dist[i-stride]+2,
        dist[i-stride-step]+2.828,dist[i-stride+step]+2.828);
    }
  }
  const texture = new T.DataTexture(Uint8Array.from(dist,d=>Math.round(d*2.55)),size,size,T.RedFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Sample the same surface used for rendering. Anticipate steep slopes so
// that the chase camera and both wingtips clear the ridge before it arrives.
export function floorAhead(position, heading) {
  const dx = -Math.sin(heading), dz = -Math.cos(heading);
  let floor = 1.65;
  for(let d=0;d<=75;d+=2){
    const x = position.x+dx*d, z = position.z+dz*d;
    const ridge = Math.max(elevation(x,z),elevation(x+dz*2,z-dx*2),elevation(x-dz*2,z+dx*2));
    if(ridge>0) floor = Math.max(floor,ridge+7-.87*d);
  }
  return floor;
}
