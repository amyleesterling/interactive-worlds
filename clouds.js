import * as T from './vendor/three.module.min.js';

// Bake billows at several scales once. Sample the same field a little
// higher up for the shadows that give each sunlit wisp its shape.
function makeWisp(random) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const {width, height} = canvas;
  const pixels = ctx.createImageData(width, height);
  const field = new Float32Array(width * height);
  for (let size = 40; size >= 2; size /= 2) {
    const stride = Math.ceil(width / size) + 1;
    const grid = Float32Array.from({length:stride * (Math.ceil(height / size) + 1)}, random);
    const weight = Math.pow(size / 40, .65);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = Math.floor(y / size) * stride + Math.floor(x / size);
        const across = T.MathUtils.smoothstep((x / size) % 1, 0, 1);
        const down = T.MathUtils.smoothstep((y / size) % 1, 0, 1);
        const top = T.MathUtils.lerp(grid[i], grid[i + 1], across);
        const bottom = T.MathUtils.lerp(grid[i + stride], grid[i + stride + 1], across);
        field[y * width + x] += weight * (T.MathUtils.lerp(top, bottom, down) - .5);
      }
    }
  }
  for (let i = 0; i < field.length; i++) {
    const x = 2 * (i % width) / width - 1;
    const y = 2 * Math.floor(i / width) / height - 1;
    const fade = 1 - T.MathUtils.smoothstep(x*x + y*y, .04, 1);
    const density = T.MathUtils.smoothstep(field[i] + .65 * fade, .05, .95);
    const above = field[Math.max(i - width * 5, 0)];
    const shade = T.MathUtils.clamp(.34 + y * .46 + above - field[i], 0, 1);
    pixels.data[4*i] = 255 - 64 * shade;
    pixels.data[4*i + 1] = 253 - 40 * shade;
    pixels.data[4*i + 2] = 250 - 11 * shade;
    pixels.data[4*i + 3] = 255 * density * fade;
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function createClouds(scene) {
  const group = new T.Group();
  scene.add(group);
  let seed = 764;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const maps = Array.from({length:4}, () => makeWisp(random));
  const span = 160;
  const banks = [];
  for (let i = 0; i < 40; i++) {
    const center = new T.Vector3(span * random(), 32 * random(), span * random());
    for (let j = 0; j < 3; j++) {
      const map = maps[(i + j) % maps.length];
      const puff = new T.Sprite(new T.SpriteMaterial({map, depthWrite:false}));
      const width = 13 + 15 * random();
      puff.scale.set(width, width * (.21 + .2 * random()), 1);
      puff.material.rotation = (random() - .5) * .32;
      const origin = center.clone().add(new T.Vector3(14 * random(), 3 * random(), 8 * random()));
      group.add(puff);
      banks.push({puff, origin});
    }
  }

  // Each bank wraps outside the visible band. Fade at both limits so
  // climbing, diving and changing direction never expose the wrap.
  function update(cameraPosition) {
    const {x, y, z} = cameraPosition;
    for (const {puff, origin} of banks) {
      const dx = T.MathUtils.euclideanModulo(origin.x - x + span / 2, span) - span / 2;
      const dz = T.MathUtils.euclideanModulo(origin.z - z + span / 2, span) - span / 2;
      const below = T.MathUtils.euclideanModulo(y - origin.y, 32);
      const distance = Math.sqrt(dx*dx + dz*dz + below*below);
      const near = T.MathUtils.smoothstep(distance, 8, 24);
      const far = 1 - T.MathUtils.smoothstep(distance, 48, 78);
      const altitude = T.MathUtils.smoothstep(below, 3, 9) * (1 - T.MathUtils.smoothstep(below, 19, 32));
      puff.material.opacity = .59 * near * far * altitude;
      puff.visible = puff.material.opacity > .002;
      puff.position.set(x + dx, y - below, z + dz);
    }
  }
  return {group, update};
}
