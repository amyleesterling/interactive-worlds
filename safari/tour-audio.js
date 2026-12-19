import {safariNature} from './safari-nature.js';
import {media} from './media.js';
import {spokenLine} from './lines.js';
import {breaks,withSound} from './sound-cues.js';
import {recordings} from './recordings.js';

// A single gesture unlocks the score, birdsong and guide, including on iOS.
// The preview never opens an audio context. No visitor can generate speech.
export function tourAudio(button,preview){
  let nature,ctx,music,background,spoken,request,session,enabled=false,sequence=0;
  let guideDone=null,usingDevice=false;
  let day='sunrise',paused=false,playhead=null;
  const Audio=window.AudioContext||window.webkitAudioContext;
  const synth=window.speechSynthesis;
  const visible=()=>session ? session.visibilityState==='visible' : !document.hidden;
  // At .16 the score sits close to the bushveld's measured -32 LUFS.
  const scoreLevel=.16;
  function speaking(on){
    nature?.speaking(on);
    if(music)music.gain.setTargetAtTime(on ? .052 : scoreLevel,ctx.currentTime,on ? .08 : .48);
  }
  async function decode(path,signal){
    const response=await fetch(media(path),{signal});
    if(!response.ok)throw Error('Audio unavailable');
    return ctx.decodeAudioData(await response.arrayBuffer());
  }
  // Unlock during the Enter VR click, before the asynchronous permission
  // prompt. Do not start fetching tracks until the session actually starts.
  function unlock(){
    if(preview||!Audio)return;
    try{
      ctx??=new Audio();
      ctx.resume().catch(()=>{});
    }catch{console.warn('Web Audio unavailable');}
  }
  function start(){
    // Guide entries can play on their own while the tour remains muted.
    background=ctx.createGain();
    background.gain.value=1;
    background.connect(ctx.destination);
    music=ctx.createGain();
    music.gain.value=scoreLevel;
    music.connect(background);
    nature=safariNature(ctx,background);
    nature.timeOfDay(day);
    decode('first-light.mp3').then(buffer=>{
      const score=ctx.createBufferSource();
      score.buffer=buffer;score.loop=true;
      score.connect(music);score.start();
    }).catch(()=>console.warn('Safari score unavailable'));
  }
  function finish(){
    request=null;spoken=null;usingDevice=false;playhead=null;speaking(false);
    const done=guideDone;
    guideDone=null;
    if(done&&(!enabled||paused))ctx?.suspend().catch(()=>{});
    done?.();
  }
  function stop(){
    ++sequence;
    request?.abort();
    if(spoken){spoken.onended=null;spoken.stop();}
    if(usingDevice)synth?.cancel();
    finish();
  }
  async function narrate(id,afterGuideNote=null,onFinished=null){
    stop();
    if(preview||!id||!visible()||(!enabled&&!afterGuideNote))return afterGuideNote?.();
    guideDone=afterGuideNote;
    if(afterGuideNote)unlock();
    const turn=sequence;
    const done=()=>{
      if(turn!==sequence)return;
      finish();
      onFinished?.();
    };
    if(ctx&&(id==='welcome'||recordings.includes(id))){
      request=new AbortController();
      try{
        const cue=breaks[id];
        const [voice,fx]=await Promise.all([
          decode('voice/'+id+'.mp3',request.signal),
          cue?decode('nature/'+cue.file+'.mp3',request.signal).catch(()=>null):null
        ]);
        if(turn!==sequence)return;
        const buffer=withSound(ctx,voice,fx,cue);
        spoken=ctx.createBufferSource();spoken.buffer=buffer;
        spoken.connect(ctx.destination);spoken.onended=done;
        const start=ctx.currentTime+.12;
        playhead={id,start};
        speaking(true);spoken.start(start);
        return;
      }catch{if(turn!==sequence)return;}
    }
    if(!synth){done();return;}
    const line=new SpeechSynthesisUtterance(spokenLine(id));
    line.lang='en-ZA';line.rate=.94;
    const local=synth.getVoices().find(v=>/^en[-_]ZA$/i.test(v.lang));
    if(local)line.voice=local;
    line.onstart=()=>{if(turn===sequence){speaking(true);if(ctx)playhead={id,start:ctx.currentTime};}};
    line.onend=line.onerror=done;
    usingDevice=true;
    synth.speak(line);
  }
  function sync(){
    if(background)background.gain.value=enabled?1:0;
    if(enabled&&visible()){
      if(!paused)unlock();
      if(ctx&&!music)start();
    }else{
      stop();
      ctx?.suspend().catch(()=>{});
    }
  }
  function set(on){
    if(preview)return;
    enabled=on;
    sync();
    button.setAttribute('aria-pressed',String(enabled));
    button.title=(enabled?'Mute':'Play')+' music, narration and birdsong';
    button.setAttribute('aria-label',button.title);
  }
  function setSession(next){
    session?.removeEventListener('visibilitychange',sync);
    session=next;
    session?.addEventListener('visibilitychange',sync);
    if(enabled)sync();
  }
  document.addEventListener('visibilitychange',()=>{if(!session)sync();});
  function pause(value){
    if(paused===value)return;
    paused=value;
    if(!enabled||guideDone||!visible())return;
    if(paused){
      ctx?.suspend().catch(()=>{});
      if(usingDevice)synth?.pause?.();
    }else{
      unlock();
      if(ctx&&!music)start();
      if(usingDevice)synth?.resume?.();
    }
  }
  function timeOfDay(value){day=value;return nature?.timeOfDay(day);}
  function elapsed(id){
    return ctx&&playhead&&playhead.id===id ? ctx.currentTime-playhead.start : null;
  }
  return {set,narrate,stop,unlock,setSession,timeOfDay,elapsed,pause,
    position:(x,z,heading)=>nature?.position(x,z,heading)};
}
