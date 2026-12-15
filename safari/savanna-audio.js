// Original soundscape. Independent noise beds move at different rates.
// Calls are short Web Audio envelopes scheduled against the audio clock.
function soundscape(ctx){
 const master=ctx.createGain();
 master.gain.value=.62;
 master.connect(ctx.destination);
 const pan=position=>{
   const node=ctx.createStereoPanner();
   node.pan.value=position;
   node.connect(master);return node;
 };
 const noise=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
 const samples=noise.getChannelData(0);
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
 function modulate(param,hz,depth){
   const osc=ctx.createOscillator(),gain=ctx.createGain();
   osc.frequency.value=hz;gain.gain.value=depth;
   osc.connect(gain).connect(param);osc.start();
 }
 function bed(frequency,q,volume,position,rate){
   const s=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),env=ctx.createGain();
   s.buffer=noise;s.loop=true;
   filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=q;
   env.gain.value=volume;
   modulate(env.gain,rate,volume*.42);
   modulate(filter.frequency,rate*.69,frequency*.061);
   s.connect(filter).connect(env).connect(pan(position));s.start(0,Math.random()*4);
   return env.gain;
 }
 bed(285,.84,.27,-.56,.091);
 bed(590,1.25,.123,.58,.123);
 bed(1840,1.86,.034,-.11,.162);
 modulate(bed(5140,38,.045,-.74,.27),33,.021);
 modulate(bed(4260,24,.038,.62,.15),24,.016);
 function whistle(bus,when,hz,peak,end,span,vol){
   const osc=ctx.createOscillator(),gain=ctx.createGain();
   osc.frequency.setValueAtTime(hz,when);
   osc.frequency.exponentialRampToValueAtTime(peak,when+span*.41);
   osc.frequency.exponentialRampToValueAtTime(end,when+span);
   gain.gain.setValueAtTime(0,when);
   gain.gain.linearRampToValueAtTime(vol,when+span*.18);
   gain.gain.exponentialRampToValueAtTime(.0001,when+span);
   osc.connect(gain).connect(bus);osc.start(when);osc.stop(when+span);
 }
 const east=pan(.68),west=pan(-.45);
 let next=.6;
 return ()=>{
   if(ctx.state!=='running'||ctx.currentTime+.35<next)return;
   const t=Math.max(ctx.currentTime+.035,next);
   next=t+3.2+Math.random()*4.8;
   if(Math.random()<.42){
     const base=280+Math.random()*35;
     for(const delay of [0,.38,1.03]){
       whistle(west,t+delay,base,base*1.14,base*.94,.48,.047);
       whistle(west,t+delay,base*2,base*2.28,base*1.88,.3,.009);
     }
   }else{
     const base=1430+Math.random()*540;
     whistle(east,t,base,base*1.46,base*.9,.253,.019);
     whistle(east,t+.21,base*1.3,base*1.5,base,.183,.016);
     if(Math.random()<.67)whistle(east,t+.55,base*.83,base*1.13,base*.73,.37,.014);
   }
 };
}

export function savannaAudio(button){
 let ctx,enabled=false,schedule;
 const Audio=window.AudioContext||window.webkitAudioContext;
 button.hidden=!Audio;
 async function toggle(on){
   if(!Audio)return;
   enabled=on;
   try{
     if(!ctx&&on){ctx=new Audio();schedule=soundscape(ctx)}
     if(ctx)await (on&&!document.hidden?ctx.resume():ctx.suspend());
   }catch{enabled=false}
   button.setAttribute('aria-pressed',enabled);
   button.textContent=enabled?'Sound on':'Sound off';
 }
 button.onclick=()=>toggle(!enabled);
 document.addEventListener('visibilitychange',()=>{if(enabled)toggle(true)});
 return {start:()=>toggle(true),update:()=>schedule?.()};
}
