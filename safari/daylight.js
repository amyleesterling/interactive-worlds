import * as T from '../vendor/three.module.min.js';

export const times=['sunrise','midday','sunset'];
export const timeName=id=>id[0].toUpperCase()+id.slice(1);
export function readDay(){
  try{
    const value=new URLSearchParams(location.search).get('time')||localStorage.getItem('safari.day');
    if(times.includes(value))return value;
  }catch{/* Storage may be blocked in the embedded player. */}
  return times[0];
}

// Day and evening weights are shared by the sky, water and the ground.
// Sunrise is the source panorama, with short transitions in linear light.
export function daylight(scene,light,sun,rim,fill,shade,trees){
  const noon=new T.Vector2(1,0), evening=new T.Vector2(0,1), dawn=new T.Vector2();
  const value=new T.Vector2(),target=new T.Vector2();
  const palette=(...hex)=>hex.map(h=>new T.Color(h));
  const colors=[
    [sun.color,palette(0xffe6c1,0xfffaeb,0xffab62)],
    [light.color,palette(0xfff4ea,0xd3eeff,0xffe0d0)],
    [light.groundColor,palette(0xaf815f,0xc6aa82,0xb06a53)],
    [fill.color,palette(0xfff4e3,0xf7fcff,0xffdeca)],
    [rim.color,palette(0xffd297,0xfffcea,0xff9b57)],
    [scene.fog.color,palette(0xe4d6b3,0xc5deec,0xe89a69)]
  ];
  if(trees)colors.push([trees.color,palette(0xffffff,0xf6fffa,0xcb9071)]);
  const direction=new T.Vector3(),temp=new T.Color();
  const update=dt=>{
    const k=1-Math.exp(-dt*4.1);
    value.lerp(target,k);
    if(value.distanceToSquared(target)<.00001)value.copy(target);
    const a=value.x,b=value.y,c=1-a-b;
    const mix=(x,y,z)=>x*c+y*a+z*b;
    for(const [color,[x,y,z]] of colors){
      color.copy(x).multiplyScalar(c).add(temp.copy(y).multiplyScalar(a)).add(temp.copy(z).multiplyScalar(b));
    }
    sun.intensity=mix(3.25,3.92,3.42);
    light.intensity=mix(1.93,1.73,1.32);
    rim.intensity=mix(1.2,.61,1.36);
    fill.intensity=mix(1.3,1.12,1.04);
    scene.fog.density=mix(.009,.0065,.012);
    shade.opacity=mix(.48,.55,.39);
    direction.set(mix(-18,-5,-20),mix(12,23,5.8),mix(-9,3,-11));
    return direction;
  };
  return {value,update,set(day,instant){
    target.copy(day==='midday'?noon:day==='sunset'?evening:dawn);
    if(instant)value.copy(target);
  }};
}

export const skyLight=`
  uniform vec2 day;
  vec3 skyAt(vec3 color,vec3 n){
    float skyMask=smoothstep(-.014,.056,n.y);
    float high=smoothstep(.01,.67,n.y);
    float luminance=dot(color,vec3(.24,.62,.14));
    float cloud=smoothstep(.165,.72,luminance-.4*color.b);
    // Keep the cloud edges and horizon detail of the panorama.
    vec3 blue=mix(vec3(.35,.638,.922),vec3(.018,.187,.53),pow(high,.34));
    vec3 clear=mix(blue,vec3(.97,.99,1.),.63*cloud)*(.76+.4*luminance);
    vec3 noon=mix(color*vec3(.77,1.19,1.37),clear,skyMask);
    float halo=max(dot(n,normalize(vec3(-5.,23.,3.))),0.);
    noon+=vec3(.55,.62,.73)*pow(halo,48.)+vec3(2.)*smoothstep(.9996,.99986,halo);
    float sun=max(dot(n,normalize(vec3(-20.,2.15,-11.))),0.);
    float afterglow=pow(sun,11.);
    vec3 lavender=mix(vec3(1.05,.324,.116),vec3(.068,.049,.162),pow(high,.32));
    vec3 rose=color*mix(vec3(1.22,.445,.234),vec3(.81,.434,.69),high);
    vec3 dusk=mix(rose,lavender*(.65+.46*luminance),skyMask*.47);
    dusk+=vec3(.55,.147,.018)*afterglow+vec3(1.,.46,.079)*pow(sun,260.);
    dusk+=vec3(1.,.83,.36)*smoothstep(.99954,.99969,sun);
    return color*(1.-day.x-day.y)+noon*day.x+dusk*day.y;
  }
`;
