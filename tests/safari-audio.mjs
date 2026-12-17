import test from 'node:test';
import assert from 'node:assert/strict';
import {tourAudio} from '../safari/tour-audio.js';
import {recordings} from '../safari/recordings.js';

test('preview stays silent, interruptions invalidate pending speech, score ducks and recovers',async t=>{
  const sources=[],levels=[],speech=[];
  const gain={setTargetAtTime(level){levels.push(level);}};
  class AudioContext {
    sampleRate=100;
    currentTime=0;
    destination={};
    createGain(){return {gain,connect(target){return target;}};}
    createBiquadFilter(){return {frequency:{},connect(target){return target;}};}
    createBuffer(){return {getChannelData:()=>new Float32Array(100)};}
    createBufferSource(){
      return {connect(target){return target;},start(){sources.push(this);},stop(){this.stopped=true;}};
    }
    async resume(){}
    async suspend(){}
    async decodeAudioData(buffer){return buffer;}
  }
  const old=recordings.slice();
  const originalFetch=globalThis.fetch;
  t.after(()=>{
    delete globalThis.window;delete globalThis.document;delete globalThis.SpeechSynthesisUtterance;
    globalThis.fetch=originalFetch;recordings.splice(0,recordings.length,...old);
  });
  globalThis.document={hidden:false,addEventListener(){}};
  globalThis.window={AudioContext,speechSynthesis:{
    cancel(){},speak(line){speech.push(line);line.onstart();},
    getVoices(){return [{lang:'en-US'},{lang:'en-ZA'}];}
  }};
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  recordings.splice(0,recordings.length,'zebra');
  globalThis.fetch=async url=>({ok:true,arrayBuffer:async()=>url.pathname});
  const button={setAttribute(){}};
  const preview=tourAudio(button,true);
  preview.set(true);
  await preview.narrate('zebra');
  assert.equal(sources.length,0);
  const tour=tourAudio(button,false);
  tour.set(true);
  const stale=tour.narrate('zebra');
  await tour.narrate('lion');await stale;
  assert.equal(speech[0].voice.lang,'en-ZA');
  assert.equal(sources.length,2);
  assert.ok(sources.every(o=>o.loop));
  assert.equal(levels.at(-1),.075);
  speech[0].onend();
  assert.equal(levels.at(-1),.28);
  await tour.narrate('zebra');
  assert.match(sources.at(-1).buffer,/voice\/zebra\.mp3$/);
  assert.equal(levels.at(-1),.075);
  tour.set(false);
  assert.ok(sources.at(-1).stopped);
  assert.equal(levels.at(-1),.28);
});
