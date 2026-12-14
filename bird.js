import * as T from './vendor/three.module.min.js';

// Local axes: bill toward +X, wings along Z. Dimensions in metres.
// Join sections into one indexed mesh per moving part.
function surface() {
  const vertices = [], colors = [], triangles = [];
  function grid(rows, columns, point, wrap = false) {
    const base = vertices.length / 3;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const [x, y, z, color] = point(row, col);
        vertices.push(x, y, z);
        colors.push(...color);
        if (row === 0 || (!wrap && col === columns - 1)) continue;
        const a = base + row * columns + col;
        const b = base + row * columns + (col + 1) % columns;
        triangles.push(a - columns, b - columns, a, b - columns, b, a);
      }
    }
  }
  function build() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    return geometry;
  }
  return {grid, build};
}

const dark = [.009, .014, .024];
const white = [.98, .955, .92];
const tau = 2 * Math.PI;
function bodyGeometry() {
  const body = surface();
  // Each ring describes lengthwise station, centre height, height and width radii.
  function tube(rings, z, color) {
    body.grid(rings.length, 24, (i, j) => {
      const [x, y, height, width] = rings[i];
      const a = tau * j / 24;
      return [x, y + height * Math.cos(a), z + width * Math.sin(a), color(i, a)];
    }, true);
  }
  tube([
    [-.29,.013,.001,.002], [-.27,.013,.003,.043], [-.23,.014,.009,.057],
    [-.18,.014,.018,.048], [-.14,.01,.033,.052], [-.08,.006,.051,.063],
    [0,0,.064,.071], [.056,0,.065,.067], [.091,.004,.060,.059],
    [.122,.014,.052,.051], [.145,.027,.05,.046], [.166,.037,.053,.048],
    [.19,.041,.052,.049], [.207,.041,.047,.045], [.224,.04,.037,.036],
    [.238,.039,.024,.022], [.245,.037,.001,.001]
  ], 0, (i, angle) => {
    const shade = .9 + .085 * Math.cos(angle);
    return [shade, shade * .97, .95];
  });
  tube([
    [.225,.037,.017,.022], [.239,.037,.02,.019], [.261,.036,.016,.013],
    [.293,.033,.009,.007], [.307,.03,.006,.004], [.31,.029,.005,.003],
    [.317,.026,.0005,.0005]
  ], 0, (i, a) => {
    if (i >= 5) return dark;
    if (Math.cos(a) < -.18) return [.52,.023,.007];
    return [.98, .066 + .048 * Math.cos(a), .012];
  });
  for (const side of [-1,1]) {
    // Sweep the eye stripe along the contour of the head.
    const stripe = [
      [.131,.049,.039,.0005], [.15,.05,.044,.0045], [.167,.051,.0485,.006],
      [.19,.052,.049,.01], [.2,.053,.047,.007], [.209,.054,.044,.001]
    ];
    body.grid(stripe.length, 8, (i, j) => {
      const [x,y,z,h] = stripe[i];
      const a = tau * j / 8;
      return [x,y + h * Math.cos(a),side*z + .002*Math.sin(a),dark];
    }, true);
    tube([
      [.181,.052,.001,.001],[.186,.052,.008,.005],
      [.192,.052,.009,.006], [.197,.052,.007,.004],[.2,.052,.001,.001]
    ], side*.049, () => dark);
    tube([
      [.192,.055,.0001,.0001], [.194,.055,.0017,.0011], [.196,.055,.0001,.0001]
    ], side*.054, () => white);
  }
  return body.build();
}

function wingGeometry() {
  // Span, leading edge, trailing edge, height, number of flight feathers.
  const profile = [
    [0,.072,-.094,-.008,3], [.085,.076,-.122,.015,4],
    [.178,.069,-.123,.034,3], [.259,.075,-.110,.044,2],
    [.325,.086,-.107,.044,2], [.388,.064,-.124,.034,2],
    [.457,.016,-.147,.022,2], [.527,-.056,-.166,.014,2],
    [.587,-.141,-.178,.007,1], [.605,-.18,-.18,.005,0]
  ];
  const rows = [];
  for (let i=0; i<profile.length-1; i++) {
    const section = profile[i];
    const count = section[4]*6;
    for (let j=0; j<count; j++) {
      rows.push([...section.slice(0,4).map((v,k)=>T.MathUtils.lerp(v,profile[i+1][k],j/count)), j%6]);
    }
  }
  rows.push([...profile.at(-1).slice(0,4), 0]);
  const wing = surface();
  wing.grid(rows.length, 24, (i,j) => {
    const [span,front,back,y,edge] = rows[i];
    const angle = tau*j/24;
    const u = (1-Math.cos(angle))/2;
    const primary = T.MathUtils.smoothstep(span,.25,.5);
    const vane = Math.sin(Math.PI*edge/6);
    const chord = front-back;
    const tip = Math.min(.018,chord*.33);
    const notch = tip * (1-vane) * Math.pow(u,6);
    const x = front - u * chord + notch * (1-.5*primary);
    const z = span - notch*primary*.52;
    const camber = .057*Math.sin(Math.PI*u);
    const thickness = .085*Math.sin(angle) * (1-.65*primary);
    const ridge = .01*vane*u;
    const height = y + chord * (camber + thickness + ridge);
    const shaft = edge===3 && span>.39 ? .25 : 0;
    const coverts = T.MathUtils.smoothstep(u,.3,.78);
    const shade = .99 - coverts * (.25*(1-vane) + shaft + .09);
    return [x,height,z,[shade,shade*.982,shade*(.951+.13*u)]];
  },true);
  return wing.build();
}

function streamerGeometry() {
  const tail = surface();
  for (const side of [-1,1]) {
    tail.grid(30, 6, (i,j) => {
      const t = i/29;
      const angle = tau*j/6;
      const radius = .0037 - .0016*t;
      return [
        -.225 - t*.615,
        .012 - .018*Math.sin(Math.PI*t) + .035*t + radius*Math.sin(angle),
        side*(.007 + .042*t) + radius*Math.cos(angle),
        [.86,.026,.009]
      ];
    },true);
  }
  return tail.build();
}

// Animate the distal wing and tail as smooth bends. Reuse the geometry on
// both sides and across the flock, with independent weights per bird.
function bend(geometry, offset) {
  const positions = geometry.getAttribute('position');
  const bent = positions.clone();
  for (let i=0; i<positions.count; i++) {
    bent.setY(i,positions.getY(i)+offset(positions.getX(i),positions.getZ(i)));
  }
  const target = new T.BufferGeometry();
  target.setAttribute('position',bent);
  target.setIndex(geometry.index);
  target.computeVertexNormals();
  geometry.morphAttributes.position = [bent];
  geometry.morphAttributes.normal = [target.getAttribute('normal')];
  return geometry;
}
const plumage = new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.85});
const bodyShape = bodyGeometry();
const wingShape = bend(wingGeometry(), (x,z)=>1.15*Math.max(0,z-.255)**2);
const tailShape = bend(streamerGeometry(), x=>.12*Math.max(0,-x-.25)**2);

export function tropicbird() {
  const body = new T.Group();
  const streamers = new T.Mesh(tailShape,plumage);
  body.add(new T.Mesh(bodyShape,plumage),streamers);
  const wings = [-1,1].map(side=>{
    const wing = new T.Mesh(wingShape,plumage);
    wing.position.set(.015,.022,side*.036);
    wing.scale.z = side;
    body.add(wing);
    return wing;
  });
  body.userData.fly = time => {
    const beat = T.MathUtils.smoothstep(Math.sin(time*1.15),.15,.92);
    const phase = time*17;
    const angle = .08*Math.sin(time*1.7) + beat*.58*Math.sin(phase);
    // During the upstroke the flexible primaries trail the shoulder.
    const flex = -.8*beat*Math.cos(phase);
    for (const wing of wings) {
      wing.rotation.x = -wing.scale.z*angle;
      wing.morphTargetInfluences[0] = flex;
    }
    streamers.morphTargetInfluences[0] = .45*Math.sin(time*2.3)+.16*beat*Math.sin(phase-.7);
  };
  return body;
}
