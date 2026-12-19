// Run from the Interactive Worlds checkout after publishing safari/assets.
// node safari/tools/export-soph.mjs ../first-grade-reading-game
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const source=fileURLToPath(new URL('../',import.meta.url));
const media='https://soph-coco-safari-media.vercel.app';
if(!process.argv[2])throw Error('Pass a Soph & Coco checkout.');
const dest=resolve(process.argv[2]);
if((await readFile(join(dest,'CNAME'),'utf8')).trim()!=='sophandcoco.com')throw Error('Unexpected destination');
const readModule=async path=>(await readFile(path,'utf8')).replaceAll('\r\n','\n');
if(await readModule(join(source,'../vendor/three.module.min.js'))!==await readModule(join(dest,'vendor/three.module.min.js'))){
  throw Error('The two sites need the same version of Three.js.');
}

// Only these files go into the Pages site. The film, 3D models, music,
// wildlife recordings and guide audio stream from the static media project.
const files=(
  'index.html credits.html hide.html drive.vtt safari.vtt style.css driver.css journal.css titles.css '+
  'assets/cover.jpg assets/dawn.webp assets/elephant-twig.jpg assets/elephant.svg assets/guide.webp assets/plain.webp assets/safari.svg assets/soil.webp assets/touch.png '+
  'vendor/BufferGeometryUtils.js vendor/GLTFLoader.js wing-input.js '+
  'behaviors.js cats.js closeup.js closing.js controls.js daylight.js detail.js drive.js encounter-parts.js encounters.js eyes.js '+
  'field-life.js footholds.js groom.js ground.js guide.js habitat.js hide-land.js hide.js horizon.js jeep.js journal.js lines.js '+
  'main.js map.js media.js motion.js navigation.js opening.js photography.js play.js porcupine.js recordings.js roster.js '+
  'safari-nature.js savanna-audio.js sound-cues.js species.js tour-audio.js trees.js trunk.js wildlife.js xr.js'
).split(' ').sort();
const policy=[
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: "+media, "media-src 'self' "+media,
  "connect-src 'self' data: blob: "+media, "font-src 'self'",
  "base-uri 'none'", "form-action 'none'", "upgrade-insecure-requests"
].join('; ');
function replace(text,token,value,expected=1){
  if(text.split(token).length!==expected+1)throw Error('Unexpected number of occurrences of '+token);
  return text.replaceAll(token,value);
}
for(const file of files){
  const input=join(source,file==='wing-input.js'?'../wing-input.js':file);
  let bytes=file.startsWith('assets/')?await readFile(input):await readModule(input);
  if(file.endsWith('.html')){
    const charset='<meta charset="utf-8">';
    bytes=replace(bytes,charset,charset+'\n  <meta http-equiv="Content-Security-Policy" content="'+policy+'">');
  }
  if(file==='index.html')bytes=replace(bytes,'assets/drive.mp4',media+'/drive.mp4',2);
  if(file==='credits.html')bytes=replace(bytes,'../vendor/three.LICENSE','../vendor/LICENSE-three.txt');
  if(file==='xr.js')bytes=replace(bytes,'../wing-input.js','./wing-input.js');
  if(file==='media.js'){
    bytes=replace(bytes,"new URL('./assets/',import.meta.url)","new URL('"+media+"/')");
  }
  const target=join(dest,'safari',file);
  await mkdir(dirname(target),{recursive:true});
  await writeFile(target,bytes);
}
const paths=files.map(name=>"  'safari/"+name+"',").join('\n');
await writeFile(join(dest,'tools/safari-files.js'),
  "// Public Safari files from interactive-worlds/safari/tools/export-soph.mjs.\n"+
  "// Keep source tools and large media out of the Pages artifact.\n"+
  "'use strict';\nmodule.exports = new Set([\n"+paths+"\n]);\n");
console.log('Exported '+files.length+' Safari files to '+dest);
