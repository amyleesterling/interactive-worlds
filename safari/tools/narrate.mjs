// Generate fixed field notes offline. Never pass an API key to the browser.
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {roster} from '../roster.js';
import {species} from '../species.js';

const voice='rBeEpLOCDPLxCqg4F1AU';
const key=process.env.ELEVENLABS_API_KEY;
if(!key)throw Error('ELEVENLABS_API_KEY is missing');
const dir=new URL('../assets/voice/',import.meta.url);
await mkdir(dir,{recursive:true});
for(const id of roster){
  const file=new URL(id+'.mp3',dir);
  if((await stat(file).catch(()=>null))?.size>4096)continue;
  const {name,note}=species[id];
  const res=await fetch('https://api.elevenlabs.io/v1/text-to-speech/'+voice+'?output_format=mp3_44100_128',{
    method:'POST',signal:AbortSignal.timeout(60000),
    headers:{'content-type':'application/json','xi-api-key':key},
    body:JSON.stringify({text:name+'. '+note,model_id:'eleven_multilingual_v2',
      voice_settings:{stability:.52,similarity_boost:.8,speed:.94}})
  });
  if(!res.ok){
    const details=(await res.json().catch(()=>null))?.detail;
    const reason=String(details?.status||details?.code||'unknown').replace(/[^a-z_]/gi,'');
    throw Error(id+' generation failed: HTTP '+res.status+' '+reason);
  }
  const data=Buffer.from(await res.arrayBuffer());
  if(!res.headers.get('content-type')?.startsWith('audio/')||data.length<4096)throw Error('Invalid recording for '+id);
  await writeFile(file,data);
  console.log(id,data.length,'bytes');
}
