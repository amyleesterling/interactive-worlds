import * as T from './vendor/three.module.min.js';

// Metres in the island's coordinate system. These are control points for
// a closed glide. The first one is also the exact launch and return point.
const controls = [
  // Dive into the first cove. Ease out of the dive before turning east.
  [-40,54,0], [-37,26,-47], [-35,1.7,-109], [-7,1.6,-193],
  [65,2.5,-157], [134,1.9,-62], [193,6,-114], [224,24,-209],
  // Rise along the second cascade, then dive again at the eastern point.
  [307,22,-150], [359,3,-105], [412,1.8,-120], [448,2.1,-167],
  [464,3,-226], [465,30,-306],
  // Ride the updraft over the spine of the island.
  [456,79,-384], [412,120,-434], [353,147,-457], [279,165,-457],
  [201,183,-437], [119,209,-419], [44,223,-408], [-37,205,-420],
  [-120,182,-448], [-204,170,-461], [-284,148,-446], [-351,109,-409],
  // Sweep down the western cape and skim the waves beneath the cliffs.
  [-411,70,-362], [-422,33,-297], [-384,7,-249], [-324,2,-237],
  [-262,2.7,-220], [-221,3,-176], [-207,5,-107], [-212,19,-32],
  // Broad turn over open water with no cut at the start of the next lap.
  [-208,39,23], [-184,58,66], [-140,74,91], [-93,80,85], [-57,70,53]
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

// Use the same track on phones, desktop and in a headset. Smooth the
// horizontal heading over a wider arc than the bird's vertical motion.
let route;
export function coastalTour(){
  route ??= createRoute();
  const length=route.getLength();
  const ahead=new T.Vector3(), behind=new T.Vector3();
  const pose={heading:0,pitch:0,bank:0};
  function sample(distance,position){
    const at=(offset,out)=>route.getPointAt(((distance+offset+length)%length)/length,out);
    at(0,position);
    at(46,ahead);at(-46,behind);
    const dx=ahead.x-behind.x,dz=ahead.z-behind.z;
    pose.heading=Math.atan2(-dx,-dz);
    const bend=dx*(position.z-behind.z)-dz*(position.x-behind.x);
    pose.bank=T.MathUtils.clamp(-bend*.00055,-.52,.52);
    at(8,ahead);at(-8,behind);
    pose.pitch=Math.asin(ahead.sub(behind).normalize().y);
    return pose;
  }
  return {length,sample};
}
