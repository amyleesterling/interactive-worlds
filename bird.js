import * as T from './vendor/three.module.min.js';

// Local axes: bill toward +X, wings along Z. Dimensions in metres.
export function tropicbird() {
  const body = new T.Group();
  const white = new T.MeshStandardMaterial({color:0xfffaf4, roughness:0.85});
  const black = new T.MeshStandardMaterial({color:0x151b28});
  const red = new T.MeshStandardMaterial({color:0xe33116});
  const sphere = new T.SphereGeometry(1, 24, 16);
  function oval(material, position, size) {
    const part = new T.Mesh(sphere, material);
    part.position.set(...position);
    part.scale.set(...size);
    body.add(part);
    return part;
  }
  oval(white,[0,0,0],[.185,.067,.071]);
  oval(white,[.132,.023,0],[.09,.052,.05]);
  oval(white,[.186,.041,0],[.063,.052,.049]);
  oval(white,[-.172,.008,0],[.11,.019,.053]);
  const bill = new T.Mesh(new T.ConeGeometry(.022,.097,16),red);
  bill.position.set(.269,.034,0);
  bill.rotation.z = -1.68;
  body.add(bill);
  oval(black,[.313,.029,0],[.006,.003,.003]);

  const wings = [];
  for (const side of [-1,1]) {
    oval(black,[.164,.05,side*.045],[.037,.006,.004]).rotation.y = -side*.18;
    oval(black,[.192,.052,side*.048],[.009,.009,.005]);
    oval(white,[.195,.055,side*.053],[.0018,.0018,.001]);
    const tail = new T.CatmullRomCurve3([
      new T.Vector3(-.21,.01,side*.007),new T.Vector3(-.42,.003,side*.018),
      new T.Vector3(-.65,.029,side*.033),new T.Vector3(-.84,.047,side*.049)
    ]);
    body.add(new T.Mesh(new T.TubeGeometry(tail,24,.0035,6), red));

    // Sweep cambered cross sections from the shoulder to a pointed tip.
    const wing = new T.Group();
    wing.position.set(.015,.026,side*.038);
    wing.scale.z = side;
    body.add(wing);
    wings.push(wing);
    const sections = [
      [0,.076,-.111,0],[.12,.085,-.123,.039],[.23,.066,-.118,.065],
      [.32,.081,-.097,.069],[.41,.043,-.113,.052],[.49,-.022,-.137,.03],
      [.55,-.092,-.153,.01],[.603,-.18,-.18,.007]
    ];
    const vertices = [], indices = [], colors = [];
    const count = 28;
    sections.forEach(([z,front,back,y],i)=>{
      for(let j=0;j<count;j++){
        const angle = 2*Math.PI*j/count;
        const u = (1-Math.cos(angle))/2;
        const lift = (front-back)*(.09*Math.sin(angle)+.07*Math.sin(Math.PI*u));
        vertices.push(front+(back-front)*u,y+lift,z);
        const shade = (j>count/2 ? .81 : 1) - .18*u*u;
        colors.push(shade,shade,shade*(.96+.13*u));
        if(i===0) continue;
        const a = i*count+j, b = i*count+(j+1)%count;
        indices.push(a-count,b-count,a,b-count,b,a);
      }
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    wing.add(new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})));
  }
  body.userData.fly = time => {
    const beat = T.MathUtils.smoothstep(Math.sin(time*1.15),.15,.92);
    const angle = .08*Math.sin(time*1.7)+beat*.55*Math.sin(time*17);
    wings.forEach((wing,i)=>wing.rotation.x = i ? -angle : angle);
  };
  return body;
}
