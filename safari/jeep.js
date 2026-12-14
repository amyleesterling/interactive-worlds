import * as T from '../vendor/three.module.min.js';

// The passenger's eyes are at (0,1.85,0). Dimensions are in metres.
export function createJeep(scene) {
  const cabin = new T.Group();
  cabin.name = 'Open safari truck';
  const parts = new Map();
  const V = T.Vector3, pi = Math.PI;
  let state = 221;
  const rand = () => (state = (1664525*state + 1013904223) >>> 0)/4294967296;
  function texture(w,h,draw) {
    const c = document.createElement('canvas');
    c.width=w; c.height=h;
    draw(c.getContext('2d'),w,h);
    const t = new T.CanvasTexture(c);
    t.colorSpace=T.SRGBColorSpace;
    t.anisotropy=4;
    return t;
  }
  const grain = texture(512,512,(ctx,w,h)=>{
    const pixels = ctx.createImageData(w,h);
    for(let i=0;i<w*h;i++){
      const shade = 215+rand()*40;
      pixels.data.set([shade,shade,shade,255],i*4);
    }
    ctx.putImageData(pixels,0,0);
    for(let i=0;i<2350;i++) {
      const x=rand()*w,y=rand()*h;
      ctx.strokeStyle = i%2?'#51381627':'#fffcf166';
      ctx.beginPath(); ctx.moveTo(x,y);
      ctx.lineTo(x + rand()**5*28,y+rand()**4*3);
      ctx.stroke();
    }
  });
  const mat = (color,roughness=.7,metalness=0,map=null) =>
    new T.MeshStandardMaterial({color,roughness,metalness,map});
  const body = mat(0x777653,.5,.24,grain), olive = mat(0x474935,.66,.15,grain);
  const rubber = mat(0x292824,.86,0,grain), dark = mat(0x101312,.7);
  const steel = mat(0x636462,.37,.44), chrome = mat(0xbbbbb0,.34,.38);
  const leather = mat(0x805a39,.74,0,grain), seam = mat(0x52361f,.8,0,grain);
  const canvas = mat(0xa6926a,.91,0,grain), belt = mat(0x38342b,.9,0,grain);
  const red = mat(0xab3220,.52);
  // Soft blue skylight on enamel and metal, especially at glazing angles.
  for (const surface of [body,steel,chrome]) surface.onBeforeCompile = shader => {
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float grazing = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight += vec3(.27,.35,.48)*(.055+.52*grazing*grazing*grazing);
      #include <opaque_fragment>`);
  };
  // All rigid fixtures sharing a finish are batched into one draw.
  function add(m,g,x,y,z,rotation) {
    if(rotation) g.applyQuaternion(rotation);
    g.translate(x,y,z);
    if(!parts.has(m)) parts.set(m,{p:[],n:[],uv:[],i:[],color:[]});
    const b=parts.get(m),offset=b.p.length/3;
    const a=g.attributes;
    if(!m.isMeshBasicMaterial) {
      for(let j=0;j<a.position.count;j++) {
        const py=a.position.getY(j),pz=a.position.getZ(j);
        const footwell=T.MathUtils.smoothstep(py,.68,1.35);
        let shade=.31+.69*footwell;
        if(pz<-.73) shade=.92+.08*footwell;
        if(m===leather||m===seam) {
          const edge=Math.min(a.uv.getX(j),a.uv.getY(j),1-a.uv.getX(j),1-a.uv.getY(j));
          shade*=.64+.36*T.MathUtils.smoothstep(edge,0,.23);
        }
        b.color.push(shade,shade,shade);
      }
    }
    b.p.push(...a.position.array); b.n.push(...a.normal.array); b.uv.push(...a.uv.array);
    for(const k of g.index.array) b.i.push(k+offset);
    g.dispose();
  }
  const rot = (x=0,y=0,z=0) => new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));
  function box(m,x,y,z,w,h,d,r=0,rotation) {
    const sub=r>.044?5:r?3:1;
    const g=new T.BoxGeometry(w,h,d,sub,sub,sub);
    if(r) {
      const a=g.attributes, p=a.position;
      const outer=new V(w/2,h/2,d/2);
      const inner=outer.clone().addScalar(-Math.min(r,w*.49,h*.49,d*.49));
      const point=new V(), core=new V();
      for(let j=0;j<p.count;j++) {
        point.fromBufferAttribute(p,j);
        for(const k of ['x','y','z']){
          const u=Math.abs(point[k])/outer[k];
          const t=Math.max(0,(u-1/sub)/(1-1/sub));
          point[k]=Math.sign(point[k])*T.MathUtils.lerp(inner[k],outer[k],t);
          core[k]=Math.sign(point[k])*inner[k];
        }
        point.sub(core).normalize();
        a.normal.setXYZ(j,point.x,point.y,point.z);
        point.multiplyScalar(outer.x-inner.x).add(core);
        p.setXYZ(j,point.x,point.y,point.z);
      }
    }
    add(m,g,x,y,z,rotation);
  }
  function rod(m,from,to,r,segments=10,rEnd=r) {
    const a=new V(...from), b=new V(...to), mid=a.clone().lerp(b,.5);
    const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),b.clone().sub(a).normalize());
    add(m,new T.CylinderGeometry(rEnd,r,a.distanceTo(b),segments),mid.x,mid.y,mid.z,q);
  }
  function bend(m,pts,r) {
    const path=new T.CatmullRomCurve3(pts.map(p=>new V(...p)));
    add(m,new T.TubeGeometry(path,pts.length*3,r,8),0,0,0);
  }
  const ring = (m,x,y,z,r,t,q) => add(m,new T.TorusGeometry(r,t,8,40),x,y,z,q);
  const plate = (m,x,y,z,w,h,q) => add(m,new T.PlaneGeometry(w,h),x,y,z,q);
  const dialMat = (w,h,draw)=>new T.MeshBasicMaterial({map:texture(w,h,draw)});
  // Folded windscreen channel, louvered engine cover, fender tops.
  box(dark,.37,.63,.16,1.73,.11,2.57,.03);
  box(olive,.37,.801,-1.1,1.45,.43,1.03,.055,rot(-.108));
  box(body,.37,1.039,-1.147,1.17,.11,1.01,.05,rot(-.155));
  box(olive,.37,1.15,-.716,1.61,.055,.135,.022);
  for(const x of [.02,.72]) {
    box(body,x,1.094,-1.14,.041,.02,.871,.01,rot(-.155));
    for(let j=0;j<8;j++){
      const z=-.811-j*.024;
      box(olive,x,1.146-.0037*j,z,.265,.011,.011,.004);
    }
  }
  for(const s of [-1,1]){
    const x=.37+s*.703;
    box(body,x,.958,-1.13,.315,.136,1.02,.044,rot(-.132));
    box(rubber,x,.971,-1.598,.145,.038,.067,.013);
    box(steel,x,1.013,-1.587,.041,.063,.018,.006);
    const latch=.37+s*.498;
    for(const z of [-.845,-1.51]){
      const y=1.098+(z+1.14)*.155;
      box(olive,latch,y,z,.068,.016,.093,.007,rot(-.155));
      box(steel,latch,y+.012,z,.023,.012,.104,.004,rot(-.155));
      rod(chrome,[latch-.034,y+.022,z],[latch+.034,y+.022,z],.008);
    }
  }
  // Handholds and doors with padded edges and exposed painted steel.
  for(const s of [-1,1]){
    const x=.37+s*.827;
    box(olive,x,.964,.36,.08,.63,2.11,.036);
    box(body,x,1.274,.36,.101,.068,2.127,.025);
    for(const z of [-.108,.86]){
      box(belt,x-s*.045,.994,z,.041,.433,.85,.018);
      box(rubber,x,1.305,z,.108,.051,.877,.022);
      box(leather,x-s*.085,1.073,z,.14,.063,.42,.025);
      box(steel,x-s*.067,1.154,z-.2,.031,.084,.13,.014);
      box(chrome,x-s*.094,1.17,z-.194,.046,.021,.099,.009);
      for(const dz of [-.35,.35]){
        rod(steel,[x,1.214,z+dz],[x-s*.075,1.214,z+dz],.009,6);
      }
    }
    // Tinted convex mirror with a blurred band of grassland and sky.
    const mirror=dialMat(128,192,(c,w,h)=>{
      const grad=c.createLinearGradient(0,0,-12,h);
      for(const [v,color] of [[0,'#709cbf'],[.38,'#dbe3e5'],[.5,'#fae4bd'],[.53,'#929078'],[.59,'#d4b476'],[.95,'#81714e']]) grad.addColorStop(v,color);
      c.fillStyle=grad;c.fillRect(0,0,w,h);
      c.fillStyle='#4c513a';
      for(let i=0;i<7;i++){
        const tx=w*rand(),ty=88+rand()*12;
        c.fillRect(tx,ty,3,108-ty);
        c.beginPath();c.ellipse(tx,ty,15+rand()*8,5+rand()*3,-.12,0,2*pi);c.fill();
      }
      c.fillStyle='#ececd0';
      for(let i=0;i<240;i++) c.fillRect(rand()*w,rand()*h,.65,.7);
    });
    const mx=x+s*.19,mz=-.606;
    bend(steel,[[x,1.225,-.563],[x+s*.125,1.303,-.582],[mx,1.36,mz],[mx,1.447,mz]],.013);
    const angle=Math.atan2(-mx,-mz)*.52;
    box(rubber,mx,1.467,mz,.159,.212,.054,.024,rot(0,angle));
    plate(mirror,mx+.028*Math.sin(angle),1.467,mz+.028*Math.cos(angle),.133,.18,rot(0,angle));
  }
  // Dash and glovebox.
  box(olive,.37,.967,-.565,1.63,.606,.189,.04);
  box(rubber,.37,1.253,-.575,1.699,.09,.278,.034);
  for(const x of [-.062,.815]){
    box(dark,x,1.298,-.641,.324,.006,.05,.002);
    for(let j=0;j<19;j++)box(rubber,x+(j-9)*.016,1.301,-.641,.004,.007,.051);
  }
  for(let j=0;j<3;j++) box(steel,.375+j*.034,1.293,-.518,.018,.011,.04,.004);
  box(dark,-.061,1.085,-.468,.553,.218,.026,.012);
  box(body,-.061,1.085,-.453,.544,.205,.022,.011);
  rod(steel,[-.067,1.146,-.454],[-.067,1.146,-.426],.021,16);
  box(dark,-.067,1.146,-.425,.018,.004,.004);
  bend(rubber,[[-.24,1.028,-.461],[-.24,1.028,-.391],[-.2,1.028,-.364],[.064,1.028,-.364],[.102,1.028,-.39],[.102,1.028,-.461]],.016);
  for(const x of [-.24,.102])box(steel,x,1.028,-.431,.05,.043,.028,.009);
  box(rubber,.375,1.125,-.451,.25,.153,.049,.018);
  box(dark,.375,1.139,-.419,.154,.055,.017,.007);
  const radio=dialMat(512,144,(c,w,h)=>{
    c.fillStyle='#202721';c.fillRect(0,0,w,h);
    c.fillStyle='#e9c481';c.font='bold 62px monospace';c.fillText('FM   98.7',67,86);
    for(let i=0;i<44;i++)c.fillRect(30+i*10,110,3,i%5?7:13);
  });
  plate(radio,.375,1.139,-.41,.141,.041);
  for(const x of [.279,.471])rod(steel,[x,1.138,-.431],[x,1.138,-.389],.019,14);
  for(let i=0;i<6;i++)box(steel,.289+i*.034,1.08,-.421,.027,.014,.02,.004);
  for(const x of [-.38,.337,.417,1.121]){
    const y=x<.25||x>.5?1.112:.966;
    rod(dark,[x,y,-.48],[x,y,-.437],.04,18);
    ring(steel,x,y,-.435,.04,.004);
    for(let i=-2;i<=2;i++)box(rubber,x,y+i*.011,-.431,.071-Math.abs(i)*.008,.004,.012);
  }
  // Printed speed, fuel and water-temperature dials.
  box(rubber,.805,1.108,-.452,.489,.239,.081,.034);
  function gauge(x,r,text,labels,reading) {
    const face=dialMat(256,256,(c,w,h)=>{
      c.fillStyle='#171e1f'; c.fillRect(0,0,w,h);
      c.translate(128,128);
      c.textAlign='center'; c.textBaseline='middle';
      c.fillStyle='#f8edd4'; c.font='bold 19px sans-serif';
      for(let i=0;i<=30;i++){
        const angle=(-.765+1.53*i/30)*pi;
        c.save(); c.rotate(angle);
        c.fillRect(-1.5,-113,i%5?2:5,i%5?8:16);c.restore();
        if(i%5===0)c.fillText(labels[i/5],Math.sin(angle)*79,-Math.cos(angle)*79);
      }
      c.font='19px sans-serif'; c.fillText(text,0,48);
      c.rotate(reading*pi); c.fillStyle='#ff8545';
      c.beginPath(); c.moveTo(-5,16); c.lineTo(0,-98); c.lineTo(5,16); c.fill();
      c.fillStyle='#ede1bf';c.beginPath();c.arc(0,0,8,0,2*pi);c.fill();
    });
    ring(steel,x,1.113,-.412,r,.007);
    const circle=new T.CircleGeometry(r,32);
    add(face,circle,x,1.113,-.41);
  }
  gauge(.806,.094,'km/h',[0,20,40,60,80,100,120],-.757);
  gauge(.637,.054,'FUEL',['E','','','½','','','F'],.43);
  gauge(.974,.054,'TEMP',['C','','','','','','H'],-.22);
  // Tilted steering wheel, spokes, stalk and gear levers.
  const wheel=new V(.789,1.25,-.296), tilt=rot(-.52);
  const local=(x,y,z)=>new V(x,y,z).applyQuaternion(tilt).add(wheel).toArray();
  rod(rubber,[.789,1.03,-.456],local(0,0,0),.053,16,.034);
  ring(rubber,...wheel.toArray(),.192,.018,tilt);
  for(const a of [0,pi,1.5*pi]){
    rod(steel,local(0,0,0),local(Math.cos(a)*.19,Math.sin(a)*.19,0),.021,8,.013);
  }
  rod(rubber,local(0,0,-.026),local(0,0,.033),.055,20);
  rod(steel,local(0,0,.032),local(0,0,.038),.029,16);
  rod(rubber,[.789,1.189,-.331],[.542,1.223,-.375],.009,8,.014);
  box(belt,.367,.805,.067,.178,.337,.924,.032);
  for(const [x,z,h] of [[.36,-.229,1.145],[.36,-.036,1.051]]){
    rod(rubber,[x,.954,z],[x,.998,z],.063,12,.021);
    rod(steel,[x,.985,z],[x,h,z+.034],.011);
    add(rubber,new T.SphereGeometry(.035,14,8),x,h,z+.034);
  }
  // Leather seats with ribbed cushions and stitched perimeter welts.
  for(const x of [0,.752]){
    for(const z of [-.025,.886]){
      box(rubber,x,.813,z,.491,.285,.492,.046);
      box(seam,x,.961,z,.582,.151,.58,.061);
      box(leather,x,.991,z,.574,.12,.564,.053);
      box(seam,x,1.272,z+.31,.585,.642,.153,.058,rot(.118));
      box(leather,x,1.275,z+.283,.569,.632,.133,.057,rot(.118));
      for(let i=-2;i<=2;i++){
        box(leather,x+i*.077,1.29,z+.227,.078,.498,.055,.026,rot(.118));
        box(leather,x+i*.077,1.046,z-.011,.078,.041,.433,.016);
      }
      for(const d of [-1,1]){
        box(leather,x+d*.233,1.27,z+.232,.117,.595,.169,.051,rot(.118));
        box(leather,x+d*.233,1.042,z,.112,.128,.534,.047);
        rod(steel,[x+d*.102,1.49,z+.34],[x+d*.102,1.724,z+.35],.009);
      }
      box(leather,x,1.697,z+.347,.369,.176,.151,.066,rot(.08));
      box(rubber,x+.305,1.031,z+.117,.04,.092,.062,.009);
      box(red,x+.305,1.078,z+.117,.029,.01,.053,.003);
    }
  }
  box(body,.37,.954,1.401,1.699,.646,.084,.031);
  // Folded canvas hood stored at the back, buckled to the rear hoop.
  bend(olive,[[-.43,1.13,1.419],[-.43,1.851,1.419],[-.421,1.949,1.419],[-.303,1.969,1.419],[1.041,1.969,1.419],[1.166,1.949,1.419],[1.181,1.851,1.419],[1.181,1.13,1.419]],.034);
  for(let i=0;i<4;i++)box(canvas,.37,1.315+i*.041,1.365+.011*(i%2),1.566-i*.014,.065,.231,.031);
  for(const x of [-.208,.964]) {
    box(belt,x,1.377,1.369,.059,.204,.266,.028);
    box(steel,x,1.375,1.234,.067,.043,.012,.004);
  }
  for(const [finish,data] of parts){
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(data.p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(data.n,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));
    if(data.color.length){
      g.setAttribute('color',new T.Float32BufferAttribute(data.color,3));
      finish.vertexColors=true;
    }
    g.setIndex(data.i);
    g.computeBoundingSphere();
    cabin.add(new T.Mesh(g,finish));
  }
  scene.add(cabin);
  return cabin;
}
