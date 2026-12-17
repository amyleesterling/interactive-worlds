import * as T from '../vendor/three.module.min.js';
import {wingInput} from '../wing-input.js';
import {drawMap} from './map.js';
import {roster,portraits} from './roster.js';
import {species} from './species.js';
import {timeName} from './daylight.js';

const perPage=7;
const mint='#baf7e7', white='#fcfffa', ink='#082d2d', gold='#ffe4a4';
const count=n=>String(n).padStart(2,'0');
const overlay={transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false};

// Keep all positions and input poses in the seat's local XR reference space.
// Only the active sheet is drawn. The slim strip clears the steering wheel.
export function headset(renderer,scene,seat,camera,change,study,toggleSound,resize,options={}){
  const enter=document.getElementById('vr'), status=document.getElementById('status');
  const mount=new T.Group();
  mount.name='Safari field guide';
  mount.visible=false;
  seat.add(mount);
  const sheets={};
  // A small map at the passenger side of the dash. Never lock it to the head.
  const compass=document.createElement('canvas');
  compass.width=compass.height=256;
  const mapTexture=new T.CanvasTexture(compass);
  mapTexture.colorSpace=T.SRGBColorSpace;
  const locator=new T.Mesh(new T.PlaneGeometry(.39,.39),new T.MeshBasicMaterial({map:mapTexture,...overlay}));
  locator.position.set(1.32,-.43,-1.32);
  locator.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),locator.position.clone().normalize().negate());
  locator.visible=false;locator.renderOrder=28;seat.add(locator);
  let lastMap=-Infinity,drivingHint='';
  function sheet(id,width,height,meters,x,y,z){
    const canvas=document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    const ctx=canvas.getContext('2d');
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const scale=meters/width;
    const plane=new T.Mesh(new T.PlaneGeometry(meters,height*scale),new T.MeshBasicMaterial({map,...overlay}));
    plane.name=id;
    plane.visible=false;
    plane.renderOrder=30;
    mount.add(plane);
    sheets[id]={id,width,height,ctx,map,scale,plane,x,y,z};
  }
  function marker(radius,color,order){
    const dot=new T.Mesh(new T.CircleGeometry(radius,24),new T.MeshBasicMaterial({color,...overlay}));
    dot.renderOrder=order;
    dot.visible=false;
    mount.add(dot);
    return dot;
  }
  const head=marker(.009,white,34);
  const wands=[marker(.011,gold,33),marker(.011,gold,33)];
  const ring=new T.Mesh(new T.RingGeometry(.022,.029,72,1,Math.PI/2),
    new T.MeshBasicMaterial({color:mint,...overlay}));
  ring.renderOrder=32;
  mount.add(ring);
  const tips=['left','right'].map(()=>{
    const pair=[0,1].map(()=>new T.Mesh(new T.SphereGeometry(.006,12,8),
      new T.MeshBasicMaterial({color:mint,transparent:true,depthWrite:false})));
    for(const dot of pair){dot.visible=false;seat.add(dot);}
    return pair;
  });
  function hideTips(){
    for(const pair of tips)for(const dot of pair)dot.visible=false;
  }
  function drawTips(side,thumb,index,pinching){
    if(view.id==='dash' && !close)return; // Wheel and throttle already draw the hands.
    const [a,b]=tips[side==='left'?0:1];
    a.position.copy(thumb); b.position.copy(index);
    for(const dot of [a,b]){
      dot.visible=true;
      dot.material.color.set(pinching?gold:mint);
    }
  }
  const atlas=new Image();
  let session,input,view,buttons=[],highlight=null,page=0,returnTo='dash';
  let collection=false;
  const animals=()=>collection?roster.filter(id=>options.seen.has(id)):roster;
  let item=species[roster[0]],number=0,close=false,sound=false;
  let controllerPick=null,blockedUntil=0,tripLabel='',manualDrive=false,stopped=false,loadMessage='';
  const inverse=new T.Matrix4();
  const origin=new T.Vector3(), direction=new T.Vector3(), rotation=new T.Quaternion();
  const driving=()=>!!options.isDrivingGesture?.();
  const paused=()=>!!options.isPaused?.();
  const blocked=()=>driving() || performance.now()<blockedUntil;
  atlas.onload=()=>paint();
  atlas.src=new URL('./assets/guide.webp',import.meta.url).href;
  const drawings=new Map();
  for(const [id,file] of Object.entries(portraits)){
    const image=new Image();
    image.onload=()=>paint();
    image.src=new URL(file,import.meta.url).href;
    drawings.set(id,image);
  }

  function plate(x,y,w,h,r,color){
    const c=view.ctx;
    c.beginPath();c.roundRect(x,y,w,h,r);
    c.fillStyle=color;c.fill();
  }
  function label(text,x,y,font,color,maxWidth,align='left'){
    const c=view.ctx;
    c.font=font;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
    c.fillText(text,x,y,maxWidth);
  }
  function photo(index,x,y,size){
    const c=view.ctx;
    const snap=options.photos?.get(roster[index])?.image;
    if(collection&&snap?.naturalWidth){
      const side=Math.min(snap.naturalWidth,snap.naturalHeight);
      c.drawImage(snap,(snap.naturalWidth-side)/2,(snap.naturalHeight-side)/2,side,side,x+6,y+6,size-12,size-12);
      return;
    }
    const drawing=drawings.get(roster[index]);
    if(drawing?.naturalWidth){
      c.drawImage(drawing,x,y,size,size);
      return;
    }
    if(!atlas.naturalWidth){
      label(count(index+1),x+size/2,y+size/2,'bold 44px sans-serif',white,size,'center');
      return;
    }
    const w=atlas.naturalWidth/7,h=atlas.naturalHeight/5;
    c.drawImage(atlas,(index%7)*w,Math.floor(index/7)*h,w,h,x,y,size,size);
  }
  function button(key,title,x,y,w,h,primary=false){
    const lit=highlight===key;
    buttons.push({key,x,y,w,h});
    plate(x,y,w,h,h/2,lit?gold:primary?mint:'#28504e');
    label(title,x+w/2,y+h/2+1,'bold 34px sans-serif',lit||primary?ink:white,w-30,'center');
  }
  function dashboard(){
    label(loadMessage||tripLabel||item.name,36,53,'bold 40px sans-serif',white,475);
    const tip=stopped?'Paused · Open Notes to resume':manualDrive?drivingHint:tripLabel?'Grab wheel · Push throttle':'Aim and pinch, or look for 2s';
    label(tip,1065,53,'30px sans-serif',mint,525,'right');
    button('prev','‹  Previous',24,107,235,92);
    button('notes','Notes',272,107,229,92);
    button('guide','Journal',514,107,303,92,true);
    button('next','Next  ›',830,107,246,92);
  }
  function notes(){
    photo(number,28,32,246);
    const mode=tripLabel?'LAST STOP':close?(item.height<.48?'MAGNIFIED':'CLOSE-UP'):'FIELD NOTE';
    label(mode+'    '+count(number+1)+' / '+roster.length,304,55,'bold 30px sans-serif',mint,666);
    label(item.name,300,129,'58px Georgia, serif',white,735);
    label(item.latin,303,196,'italic 37px Georgia, serif',mint,814);
    button('dash','Hide notes',1201,26,322,90);
    if(!tripLabel){
      button('replay','Replay',1064,140,222,90);
      button('photo','Photo',1300,140,223,90);
    }
    const font='39px sans-serif';
    const c=view.ctx;
    c.font=font;
    let line='',y=290;
    for(const word of (loadMessage||item.note).split(' ')){
      const next=line?line+' '+word:word;
      if(c.measureText(next).width>1466){
        label(line,47,y,font,white,1466); y+=48; line=word;
      }else line=next;
    }
    label(line,47,y,font,white,1466);
    button('prev','‹  Previous',36,444,232,104);
    if(tripLabel){
      button('sound',sound?'Mute':'Listen',283,444,274,104);
      button('pause',paused()?'Resume':'Pause',572,444,274,104,true);
      button('guide','Journal',861,444,408,104);
    }else{
      button('study',close?'Jeep view':'Close-up',283,444,235,104,true);
      button('sound',sound?'Mute':'Listen',533,444,210,104);
      button('pause',paused()?'Resume':'Pause',758,444,211,104);
      button('guide','Journal',984,444,285,104);
    }
    button('next','Next  ›',1284,444,239,104);
  }
  function fieldGuide(){
    const list=animals(),max=Math.max(1,Math.ceil(list.length/perPage));
    label(collection?'My sightings':'Field journal',46,52,'53px Georgia, serif',white,440);
    label(options.seen.size+' / '+roster.length+' seen',46,110,'bold 30px sans-serif',mint,435);
    button('collection',collection?'Field guide':'My sightings',487,24,350,95,true);
    button('time',timeName(options.day())+'  ›',860,24,315,95);
    label('Page '+(page+1)+' / '+max,1550,73,'bold 34px sans-serif',mint,296,'right');
    if(!list.length)label('Visit an animal to add your first sighting.',800,462,'44px Georgia, serif',white,1400,'center');
    const start=page*perPage;
    for(let i=0;i<perPage && start+i<list.length;i++){
      const n=roster.indexOf(list[start+i]), key='animal-'+n;
      const items=Math.min(i<4?4:3,list.length-start-(i<4?0:4));
      const x=40+384*(i%4)+(4-items)*192, y=i<4?147:486;
      buttons.push({key,x,y,w:368,h:322});
      plate(x,y,368,322,27,highlight===key?gold:n===number?mint:'#1e4747');
      photo(n,x+62,y+3,244);
      const color=highlight===key || n===number?ink:white;
      label(count(n+1),x+18,y+30,'bold 26px sans-serif',color,48);
      if(options.seen.has(roster[n]))label('✓',x+338,y+35,'bold 38px sans-serif',color,46,'center');
      const name=species[roster[n]].name;
      const c=view.ctx;
      c.font='bold 34px sans-serif';
      if(c.measureText(name).width<341){
        label(name,x+184,y+272,c.font,color,340,'center');
      }else{
        const space=name.lastIndexOf(' ');
        label(name.slice(0,space),x+184,y+252,c.font,color,340,'center');
        label(name.slice(space+1),x+184,y+292,c.font,color,340,'center');
      }
    }
    if(max>1){
      button('page-prev','‹  Previous page',40,851,437,107);
      button('page-next','Next page  ›',1123,851,437,107);
    }
    button('back','Close journal',562,851,476,107,true);
  }
  function paint(){
    if(!mount.visible || !view)return;
    const {ctx,width,height,id,map}=view;
    ctx.clearRect(0,0,width,height);
    buttons=[];
    plate(0,0,width,height,46,'rgba(7,35,37,.965)');
    if(id==='dash')dashboard();
    else if(id==='notes')notes();
    else fieldGuide();
    map.needsUpdate=true;
  }
  function card(animal,n,focused,audio){
    item=animal;number=n;close=focused;sound=audio;
    paint();
  }
  function clearPointers(){
    head.visible=ring.visible=false;
    for(const wand of wands)wand.visible=false;
    highlight=null;
    hideTips();
  }
  function show(id){
    const wasOpen=view && view.id!=='dash';
    if(view)view.plane.visible=false;
    clearPointers();
    view=sheets[id];
    mount.position.set(view.x,view.y,view.z);
    mount.rotation.set(Math.atan2(view.y,Math.hypot(view.x,view.z)),Math.atan2(-view.x,-view.z),0,'YXZ');
    mount.updateMatrix();
    inverse.copy(mount.matrix).invert();
    view.plane.visible=true;
    if(!!wasOpen!==(id!=='dash'))options.onMenu?.(id!=='dash');
    paint();
  }
  function activate(gaze){
    const key=controllerPick??gaze;
    if(!key || !mount.visible || blocked() || !buttons.some(b=>b.key===key))return;
    if(key==='guide'){
      collection=false;
      page=Math.floor(number/perPage);
      returnTo=view.id;
      show('guide');
    }else if(key==='back'){collection=false;show(returnTo);}
    else if(key==='collection'){collection=!collection;page=0;paint();}
    else if(key==='time'){
      const days=options.days;
      options.chooseDay(days[(days.indexOf(options.day())+1)%days.length]);paint();
    }else if(key==='photo'||key==='replay'){
      show('dash');options[key]();
    }
    else if(key==='page-prev' || key==='page-next'){
      const max=Math.max(1,Math.ceil(animals().length/perPage));
      page=(page+max+(key==='page-next'?1:-1))%max;
      paint();
    }else if(key.startsWith('animal-')){
      const n=Number(key.slice(7));
      collection=false;show('dash');
      if(options.select)options.select(n);else change(n-number);
    }else if(key==='notes'||key==='dash')show(key);
    else if(key==='prev'||key==='next'){
      if(view.id!=='dash')show('dash');
      change(key==='prev'?-1:1);
    }
    else if(key==='study'){show('dash');study();}
    else if(key==='pause'){options.togglePause?.();paint();}
    else if(key==='sound')toggleSound();
  }
  function hit(pose,cursor){
    if(!pose)return null;
    origin.copy(pose.position).applyMatrix4(inverse);
    rotation.copy(pose.orientation);
    direction.set(0,0,-1).applyQuaternion(rotation).transformDirection(inverse);
    if(direction.z>=-.001||origin.z<=0)return null;
    origin.addScaledVector(direction,-origin.z/direction.z);
    const x=view.width/2+origin.x/view.scale, y=view.height/2-origin.y/view.scale;
    if(x<0||x>view.width||y<0||y>view.height)return null;
    if(cursor){
      cursor.visible=true;
      cursor.position.set(origin.x,origin.y,.005);
    }
    return buttons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.key??null;
  }
  const isWand=source=>source && !source.hand && source.targetRayMode==='tracked-pointer';
  function controllerTarget(frame,source,space,cursor){
    if(!space||!source.targetRaySpace)return null;
    return hit(frame?.getPose(source.targetRaySpace,space)?.transform,cursor);
  }
  // This listener runs before wingInput's select handler. A controller
  // trigger must hit its own target, never a different head-aimed button.
  function selectSource(event){
    const s=event.inputSource;
    controllerPick=isWand(s)?controllerTarget(event.frame,s,renderer.xr.getReferenceSpace())||'':null;
  }
  function update(frame=renderer.xr.getFrame(),space=renderer.xr.getReferenceSpace()){
    if(!input||!frame||!view)return;
    controllerPick=null;
    const previous=highlight;
    clearPointers();
    if(driving())blockedUntil=performance.now()+300;
    const visible=!session.visibilityState || session.visibilityState==='visible';
    let gaze=null;
    if(visible && space && !blocked()){
      gaze=hit(frame.getViewerPose(space)?.transform,head);
      let i=0;
      for(const source of session.inputSources){
        if(isWand(source)&&i<wands.length){
          highlight=controllerTarget(frame,source,space,wands[i++])||highlight;
        }
      }
    }
    highlight ||= gaze;
    const trip=options.getTrip?.();
    const manual=!!trip?.manual, frozen=paused();
    const label=manual?(trip.range<22?trip.near+' · '+Math.round(trip.range)+' m':'Open savanna'):trip?.driving?'To '+trip.label:'';
    locator.visible=manual && view.id==='dash' && Number.isFinite(trip.position?.x);
    const now=performance.now();
    if(locator.visible && now-lastMap>100){
      drawMap(compass,trip.position,options.nearby());
      mapTexture.needsUpdate=true;
      lastMap=now;
    }
    const hint=manual?(trip.warning?trip.warning+(trip.position?.blockedReverse?' · Go forward':' · Reverse'):
      (trip.speed<-.04?'Reverse':'Free drive')+' · '+Math.round(Math.abs(trip.speed)*3.6)+' km/h'):'';
    const message=status.textContent;
    if(hint!==drivingHint || previous!==highlight || tripLabel!==label || manualDrive!==manual || stopped!==frozen || loadMessage!==message){
      drivingHint=hint;tripLabel=label;manualDrive=manual;stopped=frozen;loadMessage=message;
      paint();
    }
    const result=input.update(frame,space,gaze,drawTips);
    ring.visible=head.visible&&result.progress>0;
    if(ring.visible){
      ring.position.copy(head.position);
      ring.geometry.setDrawRange(0,Math.floor(72*result.progress)*6);
    }
  }
  function leave(){
    session?.removeEventListener('select',selectSource);
    input?.dispose();
    input=null;session=null;
    if(view && view.id!=='dash')options.onMenu?.(false);
    if(view)view.plane.visible=false;
    view=null;mount.visible=locator.visible=false;lastMap=-Infinity;
    blockedUntil=0;controllerPick=null;
    clearPointers();
    camera.position.set(0,0,0);camera.rotation.set(0,0,0);resize();
  }
  renderer.xr.addEventListener('sessionend',leave);
  if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>enter.hidden=!ok).catch(()=>{});
  enter.onclick=async()=>{
    let requested;
    try{
      options.onRequest?.();
      requested=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking']});
      camera.position.set(0,0,0);camera.rotation.set(0,0,0);
      if(!sheets.dash){
        sheet('dash',1100,224,1.22,.53,-.49,-1.7);
        sheet('notes',1560,584,1.88,0,-.54,-1.66);
        sheet('guide',1600,1000,2.03,0,-.16,-1.68);
      }
      await renderer.xr.setSession(requested);
      session=requested;
      session.addEventListener('select',selectSource);
      input=wingInput(session,activate);
      mount.visible=true;
      status.textContent=tripLabel=loadMessage='';
      show('dash');
    }catch(e){
      if(requested)await requested.end().catch(()=>{});
      leave();
      options.onDenied?.();
      status.textContent='VR could not start. Open the full page in your headset and allow immersive access.';
    }
  };
  return {card,update};
}
