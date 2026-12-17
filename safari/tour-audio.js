import {safariNature} from './safari-nature.js';
import {species} from './species.js';
import {recordings} from './recordings.js';

// A single gesture unlocks the score, birdsong and guide, including on iOS.
// The preview never opens an audio context. No visitor can generate speech.
export function tourAudio(button,preview){
  let nature,ctx,music,background,spoken,request,session,enabled=false,sequence=0;
  let guideDone=null,usingDevice=false;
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
    const response=await fetch(new URL('./assets/'+path,import.meta.url),{signal});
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
    decode('first-light.mp3').then(buffer=>{
      const score=ctx.createBufferSource();
      score.buffer=buffer;score.loop=true;
      score.connect(music);score.start();
    }).catch(()=>console.warn('Safari score unavailable'));
  }
  function finish(){
    request=null;spoken=null;usingDevice=false;speaking(false);
    const done=guideDone;
    guideDone=null;
    if(done&&!enabled)ctx?.suspend().catch(()=>{});
    done?.();
  }
  function stop(){
    ++sequence;
    request?.abort();
    if(spoken){spoken.onended=null;spoken.stop();}
    if(usingDevice)synth?.cancel();
    finish();
  }
  async function narrate(id,afterGuideNote=null){
    stop();
    if(preview||!id||!visible()||(!enabled&&!afterGuideNote))return afterGuideNote?.();
    guideDone=afterGuideNote;
    if(afterGuideNote)unlock();
    const turn=sequence;
    const done=()=>{if(turn===sequence)finish();};
    if(ctx&&recordings.includes(id)){
      request=new AbortController();
      try{
        const buffer=await decode('voice/'+id+'.mp3',request.signal);
        if(turn!==sequence)return;
        spoken=ctx.createBufferSource();spoken.buffer=buffer;
        spoken.connect(ctx.destination);spoken.onended=done;
        speaking(true);spoken.start(ctx.currentTime+.12);
        return;
      }catch{if(turn!==sequence)return;}
    }
    if(!synth){done();return;}
    const {name,note}=species[id];
    const line=new SpeechSynthesisUtterance(name+'. '+note);
    line.lang='en-ZA';line.rate=.94;
    const local=synth.getVoices().find(v=>/^en[-_]ZA$/i.test(v.lang));
    if(local)line.voice=local;
    line.onstart=()=>{if(turn===sequence)speaking(true);};
    line.onend=line.onerror=done;
    usingDevice=true;
    synth.speak(line);
  }
  function sync(){
    if(background)background.gain.value=enabled?1:0;
    if(enabled&&visible()){
      unlock();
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
  return {set,narrate,stop,unlock,setSession,position:(x,z,heading)=>nature?.position(x,z,heading)};
}
