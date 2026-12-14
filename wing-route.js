import * as T from './vendor/three.module.min.js';

// Metres in the island's coordinate system. These are control points for
// a closed glide. The first one is also the exact launch and return point.
const controls = [
  // Descend into the first cove and lift clear of the ridge between falls.
  [-40,85,0], [-34,64,-53], [-30,44,-112], [-22,36,-164],
  [7,54,-212], [55,103,-229], [109,122,-222], [168,89,-214],
  // Pass the eastern cascade and follow the surf around the headland.
  [225,36,-213], [277,40,-166], [324,54,-131], [372,41,-115],
  [421,18,-127], [462,6,-167], [478,6,-227], [479,34,-306],
  // Ride the updraft over the spine of the island.
  [456,79,-384], [412,120,-434], [353,147,-457], [279,165,-457],
  [201,183,-437], [119,209,-419], [44,223,-408], [-37,205,-420],
  [-120,182,-448], [-204,170,-461], [-284,148,-446], [-351,109,-409],
  // Sweep down the western cape and skim the waves beneath the cliffs.
  [-411,70,-362], [-422,33,-297], [-384,11,-249], [-324,6,-237],
  [-262,7,-220], [-221,10,-176], [-207,16,-107], [-212,25,-32],
  // Broad turn over open water with no cut at the start of the next lap.
  [-208,39,23], [-184,54,66], [-140,73,91], [-93,90,85], [-57,100,53]
];

export function createRoute() {
  const p = controls.map(xyz => new T.Vector3(...xyz));
  const n = p.length;
  // Pre-smooth the bends with a periodic cubic B-spline. At the seam the
  // weights are 1:4:1, so offset the first control to preserve launch.
  p[0].multiplyScalar(6).sub(p[n-1]).sub(p[1]).multiplyScalar(.25);
  const points = [];
  for (let i=0; i<n; ++i) {
    for (let j=0; j<12; ++j) {
      const t = j/12, s = 1-t;
      points.push(new T.Vector3()
        .addScaledVector(p[(i+n-1)%n], s*s*s/6)
        .addScaledVector(p[i], (4-6*t*t+3*t*t*t)/6)
        .addScaledVector(p[(i+1)%n], (4-6*s*s+3*s*s*s)/6)
        .addScaledVector(p[(i+2)%n], t*t*t/6));
    }
  }
  points[0].fromArray(controls[0]);
  const route = new T.CatmullRomCurve3(points, true, 'centripetal');
  route.arcLengthDivisions = 8192;
  route.updateArcLengths();
  return route;
}
