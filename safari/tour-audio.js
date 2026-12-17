import {species} from './species.js';
import {recordings} from './recordings.js';

// A single gesture unlocks the score, wind and guide, including on iOS.
// The preview never opens an audio context. No visitor can generate speech.
export function tourAudio(button,preview){
  let ctx,music,spoken,request,enabled=false,sequence=0,selected=null;
  const Audio=window.AudioContext||window.webkitAudioContext;
  const synth=window.speechSynthesis;
  function level(value){
    if(music)music.gain.setTargetAtTime(value,ctx.currentTime,value<.2?.08:.48);
  }
  async function decode(path,signal){
    const response=await fetch(new URL('./assets/'+path,import.meta.url),{signal});
    if(!response.ok)throw Error('Audio unavailable');
    return ctx.decodeAudioData(await response.arrayBuffer());
  }
  function start(){
    ctx=new Audio();
    music=ctx.createGain();
    music.gain.value=.28;
    music.connect(ctx.destination);
    const air=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    air.buffer=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
    const noise=air.buffer.getChannelData(0);
    for(let i=0;i<noise.length;i++)noise[i]=2*Math.random()-1;
    air.loop=true;filter.frequency.value=570;gain.gain.value=.075;
    air.connect(filter).connect(gain).connect(ctx.destination);air.start();
    decode('first-light.mp3').then(buffer=>{
      const score=ctx.createBufferSource();
      score.buffer=buffer;score.loop=true;
      score.connect(music);score.start();
    }).catch(()=>console.warn('Safari score unavailable'));
  }
  function stop(){
    ++sequence;
    request?.abort();request=null;
    if(spoken){spoken.onended=null;spoken.stop();spoken=null;}
    if(selected)synth?.cancel();
    selected=null;level(.28);
  }
  async function narrate(id){
    stop();
    if(!enabled||!id||document.hidden)return;
    selected=id;
    const turn=sequence;
    const done=()=>{if(turn===sequence){spoken=null;selected=null;level(.28);}};
    if(ctx&&recordings.includes(id)){
      request=new AbortController();
      try{
        const buffer=await decode('voice/'+id+'.mp3',request.signal);
        if(turn!==sequence)return;
        spoken=ctx.createBufferSource();spoken.buffer=buffer;
        spoken.connect(ctx.destination);spoken.onended=done;
        level(.075);spoken.start(ctx.currentTime+.12);
        return;
      }catch{if(turn!==sequence)return;}
    }
    if(!synth){done();return;}
    const {name,note}=species[id];
    const line=new SpeechSynthesisUtterance(name+'. '+note);
    line.lang='en-ZA';line.rate=.94;
    const local=synth.getVoices().find(v=>/^en[-_]ZA$/i.test(v.lang));
    if(local)line.voice=local;
    line.onstart=()=>{if(turn===sequence)level(.075);};
    line.onend=line.onerror=done;
    synth.speak(line);
  }
  function set(on){
    if(preview)return;
    enabled=on;
    if(!enabled)stop();
    if(enabled&&Audio&&!ctx){
      try{start();}catch{console.warn('Web Audio unavailable');}
    }
    if(ctx)(enabled&&!document.hidden?ctx.resume():ctx.suspend()).catch(()=>{});
    button.setAttribute('aria-pressed',String(enabled));
    button.title=(enabled?'Mute':'Play')+' music, narration and wind';
    button.setAttribute('aria-label',button.title);
  }
  document.addEventListener('visibilitychange',()=>{
    if(!enabled)return;
    if(document.hidden)stop();
    set(true);
  });
  return {set,narrate,stop};
}
