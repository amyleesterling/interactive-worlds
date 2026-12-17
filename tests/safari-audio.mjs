import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tourAudio} from '../safari/tour-audio.js';
import {recordings} from '../safari/recordings.js';
import {roster} from '../safari/roster.js';
import {safariNature} from '../safari/safari-nature.js';
import {pool} from '../safari/trees.js';

class Param {
  value=0;
  targets=[];
  setValueAtTime(v){this.value=v;}
  linearRampToValueAtTime(v){this.value=v;}
  setTargetAtTime(v){this.value=v;this.targets.push(v);}
}
class Node {
  connect(target){this.output=target;return target;}
  disconnect(){this.output=null;}
}
class Context {
  currentTime=0;
  destination={};
  sources=[];
  createGain(){return Object.assign(new Node(),{gain:new Param()});}
  createStereoPanner(){return Object.assign(new Node(),{pan:new Param()});}
  createBufferSource(){
    const {sources}=this;
    return Object.assign(new Node(),{
      start(){sources.push(this);},stop(){this.stopped=true;}
    });
  }
  async resume(){this.state='running';}
  async suspend(){this.state='suspended';}
  async decodeAudioData(path){return {path,duration:53};}
  source(name){return this.sources.find(s=>s.buffer.path.endsWith('/'+name+'.mp3'));}
}
const response=async url=>({ok:true,arrayBuffer:async()=>url.pathname});

test('every field note ships with its own recording',()=>{
  const dir=new URL('../safari/assets/voice/',import.meta.url);
  assert.deepEqual(recordings,roster);
  const spoken=[...roster,'welcome'];
  assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.mp3')).sort(),spoken.map(id=>id+'.mp3').sort());
  const hashes=new Set();
  for(const id of spoken){
    const data=readFileSync(new URL(id+'.mp3',dir));
    assert.ok(data.length>4096,id+' recording is empty or truncated');
    const hash=createHash('sha256').update(data).digest('hex');
    assert.ok(!hashes.has(hash),id+' duplicates another recording');
    hashes.add(hash);
  }
});

test('guide notes can play separately, switch and finish without unmuting the tour',async t=>{
  const ctx=new Context(),ended=[];
  const originalFetch=globalThis.fetch;
  t.after(()=>{delete globalThis.window;delete globalThis.document;globalThis.fetch=originalFetch;});
  globalThis.document=Object.assign(new EventTarget(),{hidden:false});
  globalThis.window={AudioContext:class{constructor(){return ctx;}}};
  globalThis.fetch=response;
  const audio=tourAudio({setAttribute(){}},false);
  await audio.narrate('lion');
  assert.equal(ctx.sources.length,0);
  await audio.narrate('lion',()=>ended.push('lion'));
  assert.equal(ctx.sources.length,1);
  assert.equal(ctx.state,'running');
  const late=ctx.source('lion').onended;
  await audio.narrate('giraffe',()=>ended.push('giraffe'));
  assert.ok(ctx.source('lion').stopped);
  late();
  assert.deepEqual(ended,['lion']);
  ctx.source('giraffe').onended();
  assert.deepEqual(ended,['lion','giraffe']);
  assert.equal(ctx.state,'suspended');
  audio.set(true);
  await audio.narrate('zebra');
  const background=ctx.source('first-light').output.output;
  assert.equal(background.gain.value,1);
  audio.set(false);
  await audio.narrate('cape-porcupine',()=>ended.push('porcupine'));
  assert.equal(background.gain.value,0);
  assert.equal(ctx.source('cape-porcupine').output,ctx.destination);
  document.hidden=true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(ctx.source('cape-porcupine').stopped);
  assert.equal(ctx.state,'suspended');
  assert.deepEqual(ended,['lion','giraffe','porcupine']);
  document.hidden=false;
  audio.set(true);
  assert.equal(background.gain.value,1);
  assert.equal(ctx.sources.filter(s=>s.loop).length,4);
  audio.set(false);
});

test('preview stays silent, interruptions invalidate pending speech, score and birds duck and recover',async t=>{
  const contexts=[],speech=[];
  class AudioContext extends Context {constructor(){super();contexts.push(this);}}
  const old=recordings.slice();
  const originalFetch=globalThis.fetch;
  t.after(()=>{
    delete globalThis.window;delete globalThis.document;delete globalThis.SpeechSynthesisUtterance;
    globalThis.fetch=originalFetch;recordings.splice(0,recordings.length,...old);
  });
  globalThis.document=Object.assign(new EventTarget(),{hidden:false});
  globalThis.window={AudioContext,speechSynthesis:{
    cancel(){},speak(line){speech.push(line);line.onstart();},
    getVoices(){return [{lang:'en-US'},{lang:'en-ZA'}];}
  }};
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  recordings.splice(0,recordings.length,'zebra');
  globalThis.fetch=response;
  const button={setAttribute(){}};
  const preview=tourAudio(button,true);
  preview.unlock();
  preview.set(true);
  await preview.narrate('zebra');
  assert.equal(contexts.length,0);
  const tour=tourAudio(button,false);
  tour.unlock();
  const [ctx]=contexts;
  assert.equal(ctx.sources.length,0);
  tour.set(true);
  const stale=tour.narrate('zebra');
  await tour.narrate('lion');await stale;
  assert.equal(speech[0].voice.lang,'en-ZA');
  assert.equal(ctx.sources.length,4);
  assert.ok(ctx.sources.every(o=>o.loop));
  const music=ctx.source('first-light').output.gain;
  const nature=ctx.source('bushveld').output.output.gain;
  assert.equal(music.value,.052);
  assert.equal(nature.value,.215);
  speech[0].onend();
  assert.equal(music.value,.16);
  assert.equal(nature.value,.64);
  await tour.narrate('zebra');
  assert.match(ctx.sources.at(-1).buffer.path,/voice\/zebra\.mp3$/);
  assert.equal(music.value,.052);
  assert.equal(nature.value,.215);
  tour.stop();
  assert.ok(ctx.source('zebra').stopped);
  assert.equal(nature.value,.64);
  await tour.narrate('lion');
  speech.at(-1).onerror();
  assert.equal(music.value,.16);
  assert.equal(nature.value,.64);

  // Transition to and from a headset without layering two sets of loops.
  const headset=Object.assign(new EventTarget(),{visibilityState:'visible'});
  tour.setSession(headset);
  document.hidden=true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(ctx.state,'running');
  headset.visibilityState='visible-blurred';
  headset.dispatchEvent(new Event('visibilitychange'));
  assert.equal(ctx.state,'suspended');
  headset.visibilityState='visible';
  headset.dispatchEvent(new Event('visibilitychange'));
  assert.equal(ctx.state,'running');
  tour.setSession(null);
  assert.equal(ctx.state,'suspended');
  document.hidden=false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(ctx.state,'running');
  tour.set(false);
  assert.equal(ctx.state,'suspended');
  tour.set(true);
  assert.equal(ctx.state,'running');
  assert.equal(contexts.length,1);
  assert.equal(ctx.sources.filter(s=>s.loop).length,4);
});

test('water follows the Jeep and viewing direction, and disappears in close-up',async t=>{
  const originalFetch=globalThis.fetch;
  t.after(()=>{globalThis.fetch=originalFetch;});
  globalThis.fetch=response;
  const ctx=new Context(),nature=safariNature(ctx);
  assert.deepEqual(await nature.ready,['bushveld','replies','waterhole']);
  const shore=ctx.source('waterhole').output.output;
  const pan=shore.output.pan;
  nature.position(0,0);
  assert.equal(shore.gain.value,0);
  nature.position(pool.x-21,pool.z);
  assert.equal(shore.gain.value,.5);
  nature.position(pool.x-11,pool.z);
  assert.equal(shore.gain.value,1);
  assert.ok(pan.value>.6);
  nature.position(pool.x-11,pool.z,Math.PI/2);
  assert.ok(Math.abs(pan.value)<.01);
  nature.position(pool.x-11,pool.z,Math.PI);
  assert.ok(pan.value<-.6);
  assert.deepEqual(shore.gain.targets,[.5,1]);
  nature.position(undefined,undefined);
  assert.equal(shore.gain.value,0);
  nature.dispose();
  assert.ok(ctx.sources.every(s=>s.stopped&&!s.output));
});

test('a missing file or unsupported stereo panning does not silence the habitat',async t=>{
  const originalFetch=globalThis.fetch;
  t.after(()=>{globalThis.fetch=originalFetch;});
  globalThis.fetch=url=>url.pathname.endsWith('replies.mp3')?{ok:false,status:404}:response(url);
  const warn=t.mock.method(console,'warn',()=>{});
  const ctx=new Context();
  ctx.createStereoPanner=undefined;
  const nature=safariNature(ctx);
  assert.deepEqual(await nature.ready,['bushveld',undefined,'waterhole']);
  assert.equal(warn.mock.callCount(),1);
  assert.equal(ctx.sources.length,2);
  nature.position(pool.x+11,pool.z);
  assert.equal(ctx.source('waterhole').output.output.gain.value,1);
  nature.dispose();
});
