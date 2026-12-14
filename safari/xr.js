import * as T from '../vendor/three.module.min.js';

// An anchored dashboard stays below the horizon. The headset supplies all
// camera motion. WebXR select is shared by trigger and system hand pinch.
export function headset(renderer,scene,seat,camera,change,study,toggleSound,resize){
  const enter=document.getElementById('vr');
  const status=document.getElementById('status');
  const paper=document.createElement('canvas');
  paper.width=1400;paper.height=440;
  const c=paper.getContext('2d');
  const map=new T.CanvasTexture(paper);
  map.colorSpace=T.SRGBColorSpace;
  const panel=new T.Mesh(new T.PlaneGeometry(1.55,.487),new T.MeshBasicMaterial({map,transparent:true,depthTest:false,depthWrite:false}));
  panel.position.set(0,-.74,-1.54);
  panel.rotation.x=-.39;
  panel.renderOrder=25;
  panel.visible=false;
  seat.add(panel);
  const reticle=new T.Mesh(new T.CircleGeometry(.014,24),new T.MeshBasicMaterial({color:0x8dffd8,depthTest:false,depthWrite:false,transparent:true}));
  reticle.renderOrder=26;
  reticle.visible=false;
  panel.add(reticle);
  const ray=new T.Raycaster();
  const actions=[()=>change(-1),study,toggleSound,()=>change(1)];
  let buttons=[], over=-1, text=null;
  function card(item,n,close,sound){
    text=[item,n,close,sound];
    buttons=['‹ Previous',close?'Jeep view':'Close-up',sound?'Mute':'Listen','Next ›'];
    c.clearRect(0,0,paper.width,paper.height);
    c.fillStyle='rgba(7,34,36,.95)';
    c.beginPath();c.roundRect(0,0,1400,440,45);c.fill();
    c.fillStyle='#b4f4df';c.font='32px sans-serif';c.textAlign='left';
    c.fillText((n+1)+' / 35   ·   '+(close?'STUDY VIEW':'FIRST LIGHT'),50,57);
    c.fillStyle='#fff';c.font='54px Georgia';c.fillText(item.name,50,127);
    c.font='36px sans-serif';
    let string='',y=185;
    for(const word of item.note.split(' ')){
      if(c.measureText(string+word).width>1290){c.fillText(string,50,y);y+=45;string='';}
      string+=word+' ';
    }
    c.fillText(string,50,y);
    c.font='bold 34px sans-serif';c.textAlign='center';
    buttons.forEach((label,i)=>{
      c.fillStyle=over===i?'#b3f6db':'#214844';
      c.beginPath();c.roundRect(i*340+32,310,316,94,47);c.fill();
      c.fillStyle=over===i?'#092b2d':'white';
      c.fillText(label,i*340+190,368);
    });
    map.needsUpdate=true;
  }
  function pick(controller){
    if(!controller.visible)return null;
    controller.updateWorldMatrix(true,false);
    ray.setFromXRController(controller);
    const hit=ray.intersectObject(panel,false)[0];
    if(!hit)return null;
    const x=hit.uv.x*1400,y=(1-hit.uv.y)*440;
    const i=Math.floor((x-20)/340);
    return {index:y>287&&i>=0&&i<4?i:-1,uv:hit.uv};
  }
  const controllers=[0,1].map(i=>{
    const ctr=renderer.xr.getController(i);
    seat.add(ctr);
    ctr.addEventListener('select',()=>{
      if(!panel.visible)return;
      const hit=pick(ctr);
      if(hit?.index>=0)actions[hit.index]();
      else if(!hit)change(1);
    });
    return ctr;
  });
  function update(){
    const hit=controllers.map(pick).sort((a,b)=>(b?.index??-2)-(a?.index??-2))[0];
    reticle.visible=!!hit;
    if(hit)reticle.position.set((hit.uv.x-.5)*1.55,(hit.uv.y-.5)*.487,.002);
    const index=hit?.index??-1;
    if(index!==over){over=index;if(text)card(...text);}
  }
  function leave(){
    panel.visible=false;reticle.visible=false;
    camera.position.set(0,0,0);camera.rotation.set(0,0,0);resize();
  }
  renderer.xr.addEventListener('sessionend',leave);
  if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>enter.hidden=!ok).catch(()=>{});
  enter.onclick=async()=>{
    let session;
    try{
      session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking']});
      camera.position.set(0,0,0);camera.rotation.set(0,0,0);
      await renderer.xr.setSession(session);
      panel.visible=true;
      status.textContent='';
    }catch(e){
      if(session)await session.end().catch(()=>{});
      leave();
      status.textContent='VR could not start. Open the full page in your headset and allow immersive access.';
    }
  };
  return {card,update};
}
