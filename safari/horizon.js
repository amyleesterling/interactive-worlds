// The moving horizon used on the last page of the field journal and in the film.
// The composition is in 1920 × 1080 units. The same clock drives the sun,
// birds, feet and their reflections at any frame rate.
const {cos,sin,PI,pow,sqrt,abs,max,min}=Math;
const tau=2*PI;
const clamp=v=>max(0,min(1,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,t)=>{const q=clamp((t-a)/(b-a));return q*q*(3-2*q);};
const ink='#0c2929';
function paint(a,b,t){
  const colors=a.map((c,i)=>Math.round(mix(c,b[i],clamp(t))));
  return 'rgb('+colors.join(',')+')';
}
function seed(n){
  return ()=>{n=Math.imul(n,1664525)+1013904223|0;return (n>>>0)/4294967296;};
}
function fill(c,d,color){
  c.fillStyle=color;
  c.fill(typeof d==='string'?new Path2D(d):d);
}
function gradient(c,top,bottom,stops){
  const g=c.createLinearGradient(0,top,0,bottom);
  for(const [p,color] of stops)g.addColorStop(p,color);
  return g;
}
function glow(c,x,y,r,hue){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,hue);
  g.addColorStop(1,hue.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function oval(c,x,y,w,h=w){
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill();
}

// A split, wind-swept crown built from independently jagged canopies.
function acacia(n){
  const rnd=seed(n);
  const p=new Path2D('M-28 2C-7 -6 -10 -39 -14 -70Q-22 -119 -18 -140Q-28 -174 -37 -186L-30 -190Q-18 -167 -9 -160Q-3 -182 12 -210L20 -211Q2 -169 -2 -139Q-7 -103 6 -49Q9 -10 23 2Z');
  const crown=new Path2D();
  function tuft(x,y,w,h){
    const pts=55;
    for(let j=0;j<pts;j++){
      const t=tau*j/pts;
      const u=x+cos(t)*w*(.9+.17*rnd());
      const v=y+sin(t)*h*(.7+.56*rnd())+rnd()*2;
      if(!j)crown.moveTo(u,v);else crown.lineTo(u,v);
    }
    crown.closePath();
    for(let j=0;j<10;j++){
      const t=rnd()*tau;
      const u=x+cos(t)*w*(.89+.24*rnd());
      const v=y+sin(t)*h*(.84+.52*rnd());
      crown.moveTo(u+2,v);crown.ellipse(u,v,.9+rnd()*2,.6+rnd()*1.4,0,0,tau);
    }
  }
  function limb(x,y,u,v,width,depth){
    const xm=mix(x,u,.59)+rnd()*10-5,ym=mix(y,v,.33)+rnd()*8-4;
    const d=max(1,sqrt((v-y)**2+(u-x)**2)), dx=(v-y)/d,dy=(x-u)/d;
    const a=width*.64;
    p.moveTo(x+dx*a,y+dy*a);
    p.quadraticCurveTo(xm+dx*a*.72,ym+dy*a*.72,u+dx,v+dy);
    p.lineTo(u-dx,v-dy);
    p.quadraticCurveTo(xm-dx*a*.83,ym-dy*a*.83,x-dx*a,y-dy*a);
    p.closePath();
    if(depth){
      const reach=22*depth;
      for(let j=-1;j<=1;j++){
        limb(u,v,u+j*reach*(.62+.4*rnd())+rnd()*12-6,v-10-rnd()*16,width*.46,depth-1);
      }
    }else tuft(u,v,14+rnd()*25,4+rnd()*10);
  }
  for(const [x,y,u,v,w,d] of [
    [-12,-117,-133,-158,9,2],[-15,-148,-81,-209,10,2],[-29,-178,-55,-222,6,1],
    [-11,-146,74,-200,10,2],[6,-188,13,-225,6,2],[-6,-110,110,-151,7,2],
    [0,-136,127,-177,6,1],[1,-91,68,-130,5,1],[-13,-100,-91,-125,4,1]
  ])limb(x,y,u,v,w,d);
  p.addPath(crown);return p;
}
function tree(c,p,x,y,k,flip=1,slant=0){
  c.save();c.translate(x,y);c.scale(k*flip,k);c.transform(1,0,slant,1,0,0);c.fill(p);c.restore();
}
function reeds(n,x,w,y,count,height){
  const p=new Path2D(),rnd=seed(n);
  for(let i=0;i<count;i++){
    const u=x+w*rnd(),h=height*(.1+pow(rnd(),3)),l=h*(rnd()-.39),v=y+4*rnd();
    const a=.6+.042*h;
    p.moveTo(u-a,v);p.quadraticCurveTo(u+l*.2,v-.58*h,u+l,v-h);
    p.quadraticCurveTo(u+l*.38+a,v-.49*h,u+a,v);p.closePath();
    if(i%9===0){
      p.moveTo(u+l,v-h);p.quadraticCurveTo(u+l-h*.1,v-1.18*h,u+l+h*.15,v-h*1.22);
      p.lineTo(u+l,v-h);p.closePath();
    }
  }
  return p;
}
function hill(rnd,y,w,h){
  const p=new Path2D();
  p.moveTo(-200,1000);
  for(let x=-200;x<=2200;x+=4){
    const v=.45*sin(x/w+.4)+.24*cos(x/w*2.31)+.23*sin(x*.039)+.06*cos(x*.13);
    p.lineTo(x,y+v*h+4*rnd());
  }
  p.lineTo(2200,1000);p.closePath();return p;
}
function bird(c,x,y,k,t){
  c.save();c.translate(x,y);c.scale(k,k);c.rotate(-.1);
  const flap=sin(t)*10;
  c.beginPath();c.moveTo(-6,2);
  c.quadraticCurveTo(-11,flap,-26,flap*1.45-3);
  c.quadraticCurveTo(-9,flap-5,0,-1.75);
  c.quadraticCurveTo(7,flap-8,25,flap-6);
  c.quadraticCurveTo(10,flap-4,3,1.8);
  c.lineTo(-7,5);c.fill();c.restore();
}

// Feet travel backwards at exactly the speed of the body during stance.
function leg(c,x,y,isFront,phase,swing,far){
  const f=phase%1,stance=.64;
  const u=clamp((f-stance)/(1-stance));
  const lift=sin(u*PI);
  const a=f<stance?.5-f/stance:-.5+smooth(0,1,u);
  const px=x+a*swing+(isFront?3:-4),py=1-9*lift;
  const kx=mix(x,px,.54)+(isFront?-1:4)+(isFront?-6:4)*lift;
  const ky=mix(y,py,.55),r=isFront?6.1:7.3;
  c.beginPath();c.moveTo(x-r*1.55,y-3);
  c.quadraticCurveTo(x-r*1.42,y+11,kx-r,ky);
  c.quadraticCurveTo(kx-r*.9,ky+5,px-r*.86,py-6);
  c.quadraticCurveTo(px-r,py-3,px-r-.2,py);
  c.quadraticCurveTo(px,py+1,px+r+3,py-.5);
  c.quadraticCurveTo(px+r+3,py-5,px+r*.8,py-7);
  c.lineTo(kx+r*.94,ky+1);c.quadraticCurveTo(x+r*1.3,y+7,x+r*1.38,y-4);
  c.closePath();c.fillStyle=far?'#293a32':ink;c.fill();
}
function elephant(c,x,y,k,t,phase,calf=false){
  const step=65,period=1.78*k;
  const p=t/period+phase;
  const h=sin(p*tau*2)*1.05;
  c.save();c.translate(x+step*t/1.78,y);c.scale(k,k);
  leg(c,-35,-47+h,false,p+.5,step*.64,true);
  leg(c,23,-47+h,true,p+.76,step*.64,true);
  c.save();c.translate(0,h);
  c.strokeStyle=ink;c.lineWidth=1.45;c.lineCap='round';
  const tip=-59-6*cos(t*3.65+phase);
  c.beginPath();c.moveTo(-43,-66);c.bezierCurveTo(-59,-58,-50,-41,tip,-24);c.stroke();
  fill(c,'M'+tip+' -28q-6 7 -4 11q5 -3 4 -11',ink);
  fill(c,'M-49 -40C-55 -55 -48 -76 -34 -81Q-25 -84 -13 -82Q0 -80 16 -83C26 -85 34 -83 41 -76L37 -53Q26 -31 10 -31C-10 -26 -35 -30 -49 -40Z',ink);
  c.save();
  c.translate(28,-68);c.rotate(.045*sin(t*3.3+phase));
  if(calf)c.scale(1.1,1.09);
  const tipX=41+5*sin(t*3+phase),lift=(calf?17:9)+8*sin(t*3.4+phase);
  c.beginPath();c.moveTo(-8,-6);c.bezierCurveTo(-2,-23,19,-26,24,-19);
  c.bezierCurveTo(39,-19,35,6,37,20);
  c.bezierCurveTo(39,37,tipX+10,43,tipX+14,39-lift*.6);
  c.quadraticCurveTo(tipX+18,37-lift*.6,tipX+17,41-lift*.6);
  c.bezierCurveTo(tipX+12,57,30,46,27,25);
  c.quadraticCurveTo(25,16,19,17);c.quadraticCurveTo(-3,24,-8,-6);c.fill();
  if(!calf)fill(c,'M20 11Q33 19 49 6Q40 23 23 16Z','#ffdc98');
  c.fillStyle='#fff0b4';oval(c,25,-2,1,1);
  c.restore();c.restore();
  leg(c,-39,-48+h,false,p,step*.64,false);
  leg(c,20,-47+h,true,p+.26,step*.64,false);
  c.save();c.translate(28,-68+h);c.rotate(-.06+.09*sin(t*2.1+phase));
  fill(c,'M10 -14Q-3 -24 -14 -12C-23 2 -13 25 0 24Q10 18 10 -14Z','#243936');
  fill(c,'M8 -15C-4 -23 -14 -16 -16 -7Q-11 -19 8 -15Z','#92583a');
  c.restore();
  c.restore();
}

export function horizon(){
  const rnd=seed(141);
  const trees=[acacia(172),acacia(406),acacia(940)];
  const near=reeds(46,-170,2300,816,1800,15);
  const left=reeds(98,-240,850,1105,460,126);
  const right=reeds(27,1390,860,1105,420,190);
  const hills=[hill(rnd,676,248,49),hill(rnd,729,167,34),hill(rnd,760,161,15)];
  const herons=Array.from({length:11},(_,i)=>[i*49+rnd()*46,40*sin(i*2.4)+rnd()*44,.3+.43*rnd(),rnd()*tau]);
  const lights=Array.from({length:82},()=>[rnd()*1990,844+240*rnd(),rnd()*tau,1+2.1*rnd()]);
  const stars=Array.from({length:252},()=>[1920*rnd(),590*rnd(),rnd()*tau,.35+1.45*rnd()]);
  const ripples=Array.from({length:590},()=>[rnd()*1920,861+219*rnd(),rnd()*tau,rnd()*76+2]);
  const cloudPaths=new Path2D();
  for(let n=0;n<13;n++){
    const u=1950*rnd(),v=272+rnd()*399,w=90+rnd()*345;
    const q=4+12*rnd();cloudPaths.moveTo(u-w,v);
    for(let j=-33;j<=33;j++){
      const f=j/33;
      cloudPaths.lineTo(u+f*w,v-q*(1-f*f)*(.6+.29*sin(j*.65)+.3*rnd()));
    }
    cloudPaths.quadraticCurveTo(u,v+q*.4,u-w,v);
  }
  return function draw(c,t,ending=false){
    const day=ending?1-smooth(.1,6.8,t):smooth(-.24,2.84,t);
    const phase=ending?t+5.74:t;
    const shift=phase*10;
    const x=965+11*sin(.38*phase),y=mix(855,631,day);
    const sky=[
      [0,paint([8,24,38],[12,51,57],day)],
      [.29,paint([34,42,72],[48,89,96],day)],
      [.50,paint([116,61,79],[226,139,96],day)],
      [.66,paint([224,100,69],[255,199,120],day)],
      [.75,paint([254,161,85],[255,223,151],day)],
      [1,'#ec784b']
    ];
    c.fillStyle=gradient(c,0,1080,sky);c.fillRect(0,0,1920,1080);
    if(day<.87){
      for(const [u,v,p,k] of stars){
        c.fillStyle='rgba(255,240,197,'+((.87-day)*(.48+.28*sin(phase*2.8+p)))+')';
        oval(c,u,v,k);
      }
    }
    glow(c,x,y,622,'#ff9c3969');glow(c,x,y,347,'#ffc55565');glow(c,x,y,226,'#fff09a75');
    c.fillStyle=gradient(c,y-168,y+166,[[0,'#fffacf'],[.65,'#ffe59c'],[1,'#ffba61']]);
    oval(c,x,y,176);
    c.save();c.translate(-shift*.44,0);fill(c,cloudPaths,'#ffd69838');c.restore();
    c.save();c.translate(-shift*.24,0);
    fill(c,'M-200 692L87 583L278 634L399 612L510 629L625 646L734 679L920 694L1320 679L1430 632L1520 620L1706 546L1871 587L2210 663V840H-200Z',paint([131,60,65],[219,123,73],day));
    fill(c,hills[0],paint([93,54,66],[195,105,65],day));c.restore();
    c.save();c.translate(-shift*.48,0);
    c.fillStyle=paint([76,47,60],[154,83,58],day);
    c.fill(hills[1]);
    for(let i=0;i<27;i++)tree(c,trees[i%3],i*83+16*sin(i*27),741+15*cos(i*32),.05+.09*abs(cos(i*16)));
    c.restore();
    c.save();c.translate(-shift*.73,0);
    c.fillStyle=paint([53,48,55],[104,68,48],day);
    c.fill(hills[2]);
    for(const [u,k] of [[221,.66],[436,.34],[511,.26],[662,.13],[1286,.29],[1396,.35],[1653,.49],[1844,.26]])tree(c,trees[1],u,774,k);
    c.restore();
    c.fillStyle='#293733';
    for(const [u,v,k,p] of herons)bird(c,147+phase*137+u,426+v+45*sin(phase*.49+p*.12),k,(phase*5.42+p));
    c.fillStyle=gradient(c,790,1080,[[0,ink],[.26,paint([88,58,57],[232,142,77],day)],[.68,paint([24,49,58],[76,102,91],day)],[1,ink]]);
    c.fillRect(0,831,1920,249);
    c.save();c.translate(-shift,0);
    tree(c,trees[0],234,827,1.67,1,.11);
    tree(c,trees[2],1792,824,1.25,-1,-.18);
    tree(c,trees[1],2052,812,1.97,-1,-.08);
    c.restore();
    function herd(){
      const base=ending?-206:0;
      elephant(c,590+base,817,1.52,t,1.38);
      elephant(c,824+base,817,.90,t,2.61,true);
      elephant(c,1065+base,818,2.04,t,2.12);
    }
    c.save();c.globalAlpha=.19;c.translate(0,860+817*.55);c.scale(1,-.55);herd();c.restore();
    herd();
    c.fillStyle=ink;c.save();c.translate(-shift,0);c.fill(near);c.restore();
    fill(c,'M0 807Q275 800 449 813Q880 812 1400 814L1920 800V895C1591 896 1598 836 1302 855C1090 860 828 845 601 857Q198 879 0 853Z',ink);
    for(const [u,v,p,w] of ripples){
      const i=cos(p+t*1.63);
      const gold=abs(x-u)<87+(v-857)*.6+31*i;
      c.fillStyle=gold?'rgba(255,211,127,'+(.16+.15*i)*(.28+day*.72)+')':i>0?'#ffe8ac1a':'#132f3370';
      c.fillRect(u+8*i,v+1.6*i,w*(1+i*.23),.8+i*.7);
    }
    c.fillStyle=gradient(c,872,1080,[[0,'#031f2100'],[1,'#05191ce8']]);c.fillRect(0,872,1920,209);
    c.fillStyle='#081f20';c.save();c.translate(-shift*1.3,0);
    c.transform(1,0,.04*sin(phase*1.3),1,-42*sin(phase*1.3),0);c.fill(left);c.fill(right);c.restore();
    for(const [u,v,p,r] of lights){
      const alpha=clamp(sin(phase*1.47+p)*.8+.13)*(1-day*.77);
      if(alpha<=.01)continue;
      const a=u+21*cos(p*1.34+phase*.6),b=v-31+16*sin(p*1.75+phase*.95);
      c.globalAlpha=alpha;glow(c,a,b,6*r,'#ffd46b77');c.fillStyle='#ffea96';oval(c,a,b,r*.69);
    }
    c.globalAlpha=1;
  };
}
