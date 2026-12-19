import {horizon} from './horizon.js';
import {roster} from './roster.js';

export function closing(notebook,motion,pauseWorld){
  const $=id=>document.getElementById(id);
  const dialog=$('farewell'),canvas=$('horizon'),ctx=canvas.getContext('2d');
  const duration=5.9;
  let draw,frame,elapsed=0,previous=0;
  function size(){
    const scale=Math.min(1.5,devicePixelRatio,1600/innerWidth);
    canvas.width=Math.round(innerWidth*scale);
    canvas.height=Math.round(innerHeight*scale);
  }
  function paint(){
    const w=canvas.width,h=canvas.height;
    // On a phone use a wider view of the herd and leave sky for the controls.
    const scale=Math.max(w/1920,Math.min(h/1080,w/918));
    const narrow=Math.max(0,Math.min(1,(1.45-w/h)*1.18));
    const focus=960-narrow*(145-15*elapsed);
    const dx=Math.min(0,Math.max(w-1920*scale,w/2-focus*scale));
    ctx.resetTransform();
    ctx.fillStyle='#0a272b';ctx.fillRect(0,0,w,h);
    ctx.translate(dx,h-1080*scale);
    ctx.scale(scale,scale);
    draw(ctx,elapsed,true);
    ctx.resetTransform();
    const shade=ctx.createLinearGradient(0,0,0,h);
    const fade=Math.max(.24,1-1080*scale/h);
    shade.addColorStop(0,'#08252afc');shade.addColorStop(fade,'#08252af2');
    shade.addColorStop(Math.min(1,fade+.34),'#08252a00');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  }
  function tick(time){
    if(!dialog.open||document.hidden)return;
    if(time-previous>=1000/24||!previous||motion.matches){
      elapsed=motion.matches?duration:Math.min(duration,elapsed+(previous?(time-previous)/1000:0));
      previous=time;paint();
    }
    if(elapsed<duration)frame=requestAnimationFrame(tick);
  }
  function restart(){
    cancelAnimationFrame(frame);
    if(!dialog.open)return;
    size();previous=0;
    frame=requestAnimationFrame(tick);
  }
  addEventListener('resize',restart);
  motion.addEventListener('change',restart);
  document.addEventListener('visibilitychange',restart);
  dialog.addEventListener('close',()=>{
    cancelAnimationFrame(frame);
    canvas.width=canvas.height=1;
    pauseWorld(false);
  });
  $('continue').onclick=()=>dialog.close();
  $('memories').onclick=()=>{
    dialog.close();
    notebook.open();
    $('my-sightings').click();
  };
  return ()=>{
    if(dialog.open)return;
    const n=notebook.journal.seen.size;
    $('summary').textContent=n===roster.length?'You found all 35 species!':
      n===0?'Your first sighting awaits.':n+' of '+roster.length+' species in your field journal';
    $('memories').hidden=!n;
    pauseWorld(true);
    elapsed=0;draw??=horizon();
    dialog.showModal();
    restart();
  };
}
