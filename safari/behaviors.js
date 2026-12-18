// Layer short actions over breathing and locomotion. Times use the scene
// clock so pause, notebook and headset controls freeze every gesture.
const {sin,cos,PI}=Math;
const profile={
  zebra:['browse',8.9,.37], 'thomsons-gazelle':['browse',7.2,.32],
  'african-buffalo':['browse',10.2,.28], 'common-warthog':['root',6.6,.24],
  giraffe:['reach',9.4,.29], 'african-elephant':['curl',9.8,1],
  hippopotamus:['air',11,.17], lion:['air',9.6,.26],
  cheetah:['stalk',7.5,.19], 'spotted-hyena':['listen',7,.31],
  'bat-eared-fox':['listen',5.3,.37], meerkat:['watch',5.9,.51],
  'banded-mongoose':['sniff',4.8,.19], aardvark:['root',7,.22],
  'nile-monitor':['probe',5.6,.18], 'olive-baboon':['watch',8,.34],
  'vervet-monkey':['watch',6.6,.39], 'south-african-springhare':['listen',5.8,.32],
  'striped-grass-mouse':['sniff',4.1,.14], 'naked-mole-rat':['root',5,.17],
  'common-ostrich':['dip',7.8,.49], 'grey-crowned-crane':['preen',9.7,.58],
  secretarybird:['dip',8.2,.34], 'southern-ground-hornbill':['call',8,.26],
  'marabou-stork':['preen',10,.35], 'helmeted-guineafowl':['peck',5.2,.42],
  'white-backed-vulture':['preen',10.4,.45], 'lilac-breasted-roller':['listen',6.4,.37],
  'red-billed-oxpecker':['peck',4.7,.36], 'desert-locust':['watch',5,.18],
  'lamarcks-dung-beetle':['root',6.2,.19], 'mound-building-termite':['probe',4.1,.14]
};

export function gesture(id,t,walk,{wings,neck,head,upperNeck,tail,tip,ears,trunk,tongue}){
  const [action,period,amount]=profile[id];
  const phase=(t%period)/period;
  const envelope=u=>u<=0||u>=1?0:sin(PI*u)**2;
  const hold=envelope(phase*1.9)*(1-.82*walk);
  const side=cos(PI*t/period);
  const strength=hold*amount;
  const second=envelope((phase-.56)*3);
  const turn=Math.tanh(4*sin(PI*t/period+1.6));
  head.rotation.z=.11*second*turn;
  head.rotation.y+=.12*second*turn;
  if(upperNeck){
    upperNeck.rotation.x=.045*sin(t*1.32-.73);
    upperNeck.rotation.y=.08*sin(.83*t-.5);
    upperNeck.rotation.z=0;
  }
  if(wings){
    for(let i=0;i<2;i++){
      const sign=i?1:-1;
      const shake=second*(.6+.4*sin(t*23+sign*.24));
      const lift=action==='preen'&&sign*turn>0?hold:0;
      wings[i].rotation.y=-sign*(.15*shake+.23*lift);
      wings[i].rotation.x=.09*shake+.11*lift;
    }
  }
  switch(action){
    case 'browse':
    case 'root':
      neck.rotation.x+=strength;
      head.rotation.x+=strength*(.58+.18*sin(11*t));
      head.rotation.y+=strength*.45*sin(4*t);
      if(action==='root')neck.rotation.z=.09*hold*sin(6*t);
      break;
    case 'reach':
      neck.rotation.x-=strength;
      upperNeck.rotation.x-=strength*.51;
      head.rotation.x+=strength*(.45+.14*sin(10*t));
      head.rotation.y+=.24*hold*turn;
      break;
    case 'air':
      neck.rotation.x-=strength;
      head.rotation.x-=strength*(.7+.18*sin(6*t));
      head.rotation.z+=second*.12*sin(t*14);
      break;
    case 'stalk':
      neck.rotation.x+=strength;
      head.rotation.x-=strength*.76;
      tail.rotation.y+=.24*hold*sin(t*3.6);
      tip.rotation.y+=.29*hold*sin(t*4.3-.7);
      break;
    case 'listen':
    case 'watch':
      head.rotation.y+=strength*turn;
      head.rotation.z+=.56*strength*side;
      neck.rotation.x-=strength*.45;
      if(ears)ears[0].rotation.z+=.31*hold;
      break;
    case 'probe':
    case 'sniff':
      head.rotation.x+=strength*(1+.32*sin(16*t));
      neck.rotation.y+=strength*sin(5*t);
      if(tongue){
        const reach=envelope((phase-.15)*11)+envelope((phase-.26)*12);
        tongue.visible=reach>.01;
        tongue.scale.z=reach;
        tongue.rotation.y=.15*sin(t*19);
      }
      break;
    case 'dip':
    case 'peck':
      neck.rotation.x+=strength;
      head.rotation.x+=strength*(.85+.57*sin(phase*PI*12));
      if(upperNeck)upperNeck.rotation.x+=strength*.62;
      break;
    case 'preen':
      neck.rotation.y+=strength*turn;
      head.rotation.y+=strength*1.4*turn;
      head.rotation.x+=strength*(.85+.22*sin(11*t));
      if(upperNeck)upperNeck.rotation.z+=strength*.55*turn;
      break;
    case 'call':
      neck.rotation.x-=strength;
      head.rotation.x-=strength*(.76+.45*cos(phase*16*PI));
      break;
    case 'curl':
      trunk.forEach((bone,i)=>{
        const u=i/(trunk.length-1);
        const lift=envelope((phase-.083*u)*2.1)*(1-.52*walk);
        bone.rotation.x=.028*sin(1.56*t-i*.18)-lift*(.08+.18*u);
        bone.rotation.z=.035*sin(1.17*t-i*.17)+.036*lift;
      });
      break;
  }
}
