import {MathUtils} from '../vendor/three.module.min.js';
import {trunkPose} from './trunk.js';
import {booms,breaks} from './sound-cues.js';
const {lerp,smoothstep}=MathUtils;
const {sin,cos,PI}=Math;

// Seconds on the narration playhead. The same sequence runs on the scene
// clock when muted. Idle actions are blended back after each field note.
export const windows={
  zebra:[1.16,3.45,5.6],giraffe:[1.1,3.8,6.96],
  'african-elephant':[.4,4.4,10.45],'african-buffalo':[1.5,2.9,5.4],
  'thomsons-gazelle':[2.65,4.5,7.5],'common-warthog':[3.93,4.95,6.86],
  hippopotamus:[1.23,3.5,6.75],lion:[1.37,3.15,4.56],cheetah:[1.1,3.34,6.24],
  'spotted-hyena':[1.37,2.91,6.4],'bat-eared-fox':[1.29,3.15,6.45],
  meerkat:[1.26,3.85,6.94],'banded-mongoose':[1.2,4.54,8.42],
  'cape-porcupine':[2.39,3.31,4.26],aardvark:[.92,3.11,6.88],
  'nile-monitor':[1.52,2.68,5.5],'olive-baboon':[1.31,3.32,6.98],
  'vervet-monkey':[1.2,3.25,6.38],'south-african-springhare':[1.63,3.45,5.1],
  'striped-grass-mouse':[1.67,3.65,6.8],'naked-mole-rat':[1.5,3.91,5.95],
  'common-ostrich':[1.4,3.2,6.32],'grey-crowned-crane':[1.68,3.98,6.32],
  secretarybird:[1.36,4.67,6.9],'southern-ground-hornbill':[2.92,4.59,6.91],
  'marabou-stork':[2.12,4.2,6.51],'helmeted-guineafowl':[1.5,4.37,6.24],
  'white-backed-vulture':[1.8,4.23,7.63],'lilac-breasted-roller':[2.16,4.68,6.42],
  'red-billed-oxpecker':[2.48,5.3,6.9],'african-monarch':[1.25,3.31,6.71],
  'mopane-emperor-moth':[1.75,3.91,7.25],'desert-locust':[1.33,3.56,5.59],
  'lamarcks-dung-beetle':[1.67,3.52,7.66],'mound-building-termite':[1.4,3.31,6.45]
};
export function envelope(s,a,peak,b){
  return smoothstep(s,a,peak)*(1-smoothstep(s,peak,b));
}
export function emphasis(id,s){
  if(!(s>=0)||!windows[id])return 0;
  return envelope(s,...windows[id]);
}
export function hornbill(s){
  return booms.reduce((v,p)=>v+envelope(s,p-.12,p+.116,p+.38),0);
}
export function rattle(s){
  const dt=s-breaks['cape-porcupine'].at;
  return smoothstep(dt,0,.22)*(1-smoothstep(dt,1.36,1.72));
}
export function sprint(s){
  return smoothstep(s,4.14,4.58)*(1-smoothstep(s,5.5,5.97));
}
export function liftTrunk(s){
  return smoothstep(s,4.13,6.37)*(1-smoothstep(s,7.16,8.38));
}
export function perform(id,s,t,j,day){
  const {head,neck,ears,tail,tip,upperNeck,trunk,wings,tongue,openMouth,sprig}=j;
  const a=emphasis(id,s);
  // Grazers browse for longer at the cool ends of the day. At midday
  // resting animals hold their heads lower and birds preen more slowly.
  if(!a){
    if(day==='midday'&&['lion','cheetah','hippopotamus','spotted-hyena'].includes(id)){
      neck.rotation.x+=.13+.046*cos(.72*t);
    }
    if(day==='sunset'&&['zebra','african-buffalo','thomsons-gazelle'].includes(id)){
      neck.rotation.x+=.25*(.5+.5*sin(.83*t));
    }
  }
  if(id==='lion')openMouth(a);
  if(id==='common-warthog')tail.rotation.x=tip.rotation.x=0;
  if(id==='lilac-breasted-roller')neck.rotation.z=0;
  if(id==='african-elephant'&&(!(s>=0)||s>10.5))sprig(-1,t);
  if(!(s>=0)||s>10.5)return;
  const turn=sin(2.45*s);
  switch(id){
    case 'zebra':
      head.rotation.y+=.4*a;neck.rotation.y+=.17*a;
      ears[0].rotation.x-=.42*a;ears[1].rotation.z+=.3*a*sin(10*s);break;
    case 'giraffe':
      neck.rotation.x-=.21*a;upperNeck.rotation.x-=.14*a;head.rotation.y+=.4*a;break;
    case 'african-elephant':{
      const steady=smoothstep(s,.1,.92)*(1-smoothstep(s,9.74,10.45));
      const lift=liftTrunk(s);
      for(const bone of [neck,head]){
        const nod=(1-lift)*(bone===neck?.132:.051);
        bone.rotation.set(lerp(bone.rotation.x,nod,steady),lerp(bone.rotation.y,0,steady),lerp(bone.rotation.z,0,steady));
      }
      trunkPose(trunk,steady,lift,s);
      sprig(s,t);break;
    }
    case 'african-buffalo':
      neck.rotation.x-=.32*a;head.rotation.y+=.44*a*turn;break;
    case 'thomsons-gazelle':
      neck.rotation.x=lerp(neck.rotation.x,.91+.023*sin(4.8*s),a);
      upperNeck.rotation.x=lerp(upperNeck.rotation.x,.78+.013*sin(4.8*s),a);
      head.rotation.x=lerp(head.rotation.x,-.32+.074*sin(9*s),a);
      head.rotation.y+=.19*a;break;
    case 'common-warthog':{
      const flag=smoothstep(s,4.33,4.72)*(1-smoothstep(s,5.91,6.69));
      tail.rotation.x=flag*(2.56+.05*sin(18*s));tip.rotation.x=.13*flag;
      head.rotation.x-=.16*flag;neck.rotation.x-=.18*flag;break;
    }
    case 'hippopotamus':neck.rotation.x-=.29*a;head.rotation.x+=.18*a;break;
    case 'lion':
      neck.rotation.x-=.15*a;head.rotation.x-=.26*a;head.rotation.y+=.16*a;break;
    case 'cheetah':
      tail.rotation.y+=a*.86*sin(2.82*s);tip.rotation.y+=a*.56*cos(2.82*s);head.rotation.y-=.24*a*turn;break;
    case 'spotted-hyena':
      head.rotation.z=lerp(head.rotation.z,.27,a);
      head.rotation.y=lerp(head.rotation.y,.27+.31*Math.tanh(2.2*turn),a);
      break;
    case 'bat-eared-fox':
      head.rotation.y=lerp(head.rotation.y,.41+.19*sin(4.1*s),a);
      head.rotation.z=lerp(head.rotation.z,.17*sin(2.2*s),a);
      ears.forEach((ear,i)=>{
        const sign=i?1:-1;
        ear.rotation.y=lerp(ear.rotation.y,sign*(.24+.34*sin(6.1*s+i*2.3)),a);
        ear.rotation.z=lerp(ear.rotation.z,sign*(.1+.15*sin(8.1*s+i*2.2)),a);
      });
      break;
    case 'meerkat':
      neck.rotation.x-=.29*a;head.rotation.y+=.68*a*Math.tanh(3*turn);break;
    case 'aardvark':
    case 'naked-mole-rat':
    case 'mound-building-termite':
      head.rotation.x+=a*(.21+.14*sin(s*12));neck.rotation.y+=a*.24*turn;break;
    case 'nile-monitor':{
      const reach=envelope(s,1.88,2.05,2.32)+envelope(s,2.38,2.57,2.88)+envelope(s,3.2,3.34,3.62);
      if(s>1.5&&s<4){tongue.visible=reach>.005;tongue.scale.z=reach;}
      neck.rotation.y+=.26*a*turn;break;
    }
    case 'olive-baboon':
    case 'banded-mongoose':
    case 'striped-grass-mouse':
      neck.rotation.x+=a*.24;head.rotation.y+=.42*a;head.rotation.x+=a*.12*sin(9.2*s);break;
    case 'vervet-monkey':head.rotation.x-=.12*a;head.rotation.y+=.58*a;break;
    case 'south-african-springhare':head.rotation.x-=.16*a;head.rotation.z+=.16*a*turn;break;
    case 'common-ostrich':neck.rotation.x+=.39*a;upperNeck.rotation.x+=.25*a;head.rotation.y+=a*.42;break;
    case 'grey-crowned-crane':head.rotation.z+=a*.21*turn;head.rotation.y+=.45*a;neck.rotation.x-=.14*a;break;
    case 'southern-ground-hornbill':{
      const call=hornbill(s),focus=smoothstep(s,2.92,3.38)*(1-smoothstep(s,6.25,6.91));
      neck.rotation.x=lerp(neck.rotation.x,-.09-.25*call,focus);
      head.rotation.x=lerp(head.rotation.x,-.06-.3*call,focus);
      head.rotation.y*=1-focus;break;
    }
    case 'secretarybird':
    case 'helmeted-guineafowl':
    case 'marabou-stork':
    case 'white-backed-vulture':
      wings.forEach((wing,i)=>{wing.rotation.y+=(i?1:-1)*a*(.52+.14*sin(s*4.8));});
      neck.rotation.x-=a*.17;break;
    case 'lilac-breasted-roller':
      neck.rotation.z=.39*a*sin((s-3.1)*2*PI);head.rotation.z+=neck.rotation.z*.58;break;
    case 'red-billed-oxpecker':
      neck.rotation.x+=a*(.16+.19*sin(13*s));head.rotation.x+=a*.24;break;
    case 'desert-locust':
    case 'lamarcks-dung-beetle':
      neck.rotation.y+=a*.37*turn;head.rotation.x-=a*.26;break;
  }
}
